/** Synthetic real-network contract smoke; does not depend on a production install. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { importTicket, ORIGIN_KIND, type ImportDependencies, type IssueRecord } from "../src/import.js";
import { previewTickets, servdeskUrl, testConnection, type HttpClient } from "../src/connector.js";
import { getProposalStatus, submitProposal } from "../src/proposals.js";

const COMPANY = "synthetic-paperclip-company";
const KEY = "sd1_" + "T".repeat(43);
const TICKET = {id:37,external_id:"servdesk:ticket:37",summary:"Synthetic RV service incident",
  status:"open",web_path:"/issues/issues/37/"};
const proposals = new Map<number, {id:number;ticket_id:number;external_ref:string;status:string}>();
const issues = new Map<string,IssueRecord>();
const mappings = new Map<string,string>();
let nextProposal = 1, nextIssue = 1;
let server: Server, base: URL;
let ticketOpen = true;

function json(res: import("node:http").ServerResponse, status:number, data:unknown) {
  res.writeHead(status, {"Content-Type":"application/json","Cache-Control":"no-store"});
  res.end(JSON.stringify(data));
}

const http: HttpClient = (url, init) => fetch(url, init);

const deps: ImportDependencies = {
  listExisting:async (_company, origin) => [...issues.values()].filter(
    issue => issue.originKind === ORIGIN_KIND && issue.originId === origin
  ),
  getIssue:async (_company, id) => issues.get(id) ?? null,
  createIssue:async (_company, input) => {
    const issue = {id:"paperclip-" + nextIssue++,originKind:input.originKind,originId:input.originId};
    issues.set(issue.id,issue);
    return issue;
  },
  getMapping:async (_company, key) => mappings.get(key) ?? null,
  saveMapping:async (_company, key, value) => { mappings.set(key,value); }
};

beforeAll(async () => {
  server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    if (url.pathname === "/api/integrations/v1/health/" && req.method === "GET") {
      return json(res, 200, {service:"servdesk",contract:"integration.v1",
        capabilities:["tickets.read","tickets.propose"]});
    }
    if (req.headers.authorization !== "Bearer " + KEY) {
      return json(res,401,{error:{code:"unauthorized"}});
    }
    if (url.pathname === "/api/integrations/v1/tickets/" && req.method === "GET") {
      const after = Number(url.searchParams.get("after_id") ?? "0");
      const available = after < TICKET.id ? [{...TICKET,status:ticketOpen?"open":"closed"}] : [];
      return json(res,200,{contract:"integration.v1",items:available,next_cursor:null,has_more:false});
    }
    if (url.pathname === "/api/integrations/v1/proposals/" && req.method === "POST") {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(Buffer.from(chunk as Uint8Array));
      const data = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {
        ticket_id:number;external_ref:string;action:string;rationale:string
      };
      if (data.ticket_id !== TICKET.id || !["close","reopen"].includes(data.action) ||
          !data.rationale || !/^pc:[a-f0-9]{64}$/.test(data.external_ref)) {
        return json(res,400,{error:{code:"invalid_payload"}});
      }
      let proposal = [...proposals.values()].find(p => p.external_ref === data.external_ref);
      const existed = Boolean(proposal);
      if (!proposal) {
        proposal = {id:nextProposal++,ticket_id:data.ticket_id,
          external_ref:data.external_ref,status:"pending"};
        proposals.set(proposal.id,proposal);
      }
      return json(res,existed?200:201,{contract:"integration.v1",proposal});
    }
    const match = /^\/api\/integrations\/v1\/proposals\/(\d+)\/$/.exec(url.pathname);
    if (match && req.method === "GET") {
      const proposal = proposals.get(Number(match[1]));
      return proposal
        ? json(res,200,{contract:"integration.v1",proposal})
        : json(res,404,{error:{code:"not_found"}});
    }
    return json(res,404,{error:{code:"not_found"}});
  });
  await new Promise<void>(resolve => server.listen(0,"127.0.0.1",resolve));
  const port = (server.address() as AddressInfo).port;
  base = servdeskUrl("http://127.0.0.1:" + port + "/", true);
});

afterAll(async () => {
  if (server) await new Promise<void>((resolve,reject) =>
    server.close(err => err ? reject(err) : resolve()));
});

describe("real HTTP synthetic ServDesk to Paperclip workflow", () => {
  it("connects, imports once, submits draft and awaits human approval", async () => {
    const health = await testConnection(http,base,KEY);
    expect(health.connected).toBe(true);
    expect(health.sampleTicketId).toBe(TICKET.id);
    const preview = await previewTickets(http,base,KEY);
    expect(preview.tickets).toHaveLength(1);
    expect(preview.tickets[0]?.summary).toBe(TICKET.summary);
    const link = await importTicket(deps,http,base,KEY,COMPANY,TICKET.id);
    expect(link.created).toBe(true);
    expect(issues.size).toBe(1);
    const retry = await importTicket(deps,http,base,KEY,COMPANY,TICKET.id);
    expect(retry.created).toBe(false);
    expect(retry.issueId).toBe(link.issueId);

    const draft = await submitProposal({getIssue:deps.getIssue},http,base,KEY,
      COMPANY,link.issueId,TICKET.id,"close","Synthetic checks succeeded",1);
    expect(draft.status).toBe("pending");
    expect(ticketOpen).toBe(true);
    const same = await submitProposal({getIssue:deps.getIssue},http,base,KEY,
      COMPANY,link.issueId,TICKET.id,"close","Synthetic checks succeeded",1);
    expect(same.id).toBe(draft.id);
    expect(proposals.size).toBe(1);
    expect((await getProposalStatus(http,base,KEY,draft.id)).status).toBe("pending");

    // This happens *outside* the plugin: represents ServDesk human review.
    proposals.get(draft.id)!.status = "approved";
    ticketOpen = false;
    expect((await getProposalStatus(http,base,KEY,draft.id)).status).toBe("approved");
    const final = await previewTickets(http,base,KEY);
    expect(final.tickets[0]?.status).toBe("closed");
  });
  it("denies invalid credentials and doesn't mutate any tickets", async () => {
    await expect(previewTickets(http,base,"sd1_" + "U".repeat(43))).rejects.toThrow();
    const previouslyClosed = ticketOpen;
    await expect(submitProposal({getIssue:deps.getIssue},http,base,KEY,
      "other-company","paperclip-1",TICKET.id,"reopen","Unrelated agent",1))
      .rejects.toThrow();
    expect(ticketOpen).toBe(previouslyClosed);
  });
});
