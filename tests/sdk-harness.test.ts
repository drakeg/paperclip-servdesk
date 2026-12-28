/** SDK contract test: invoke actual registered worker actions via Paperclip's official test harness. */
import { describe, expect, it } from "vitest";
import { createTestHarness } from "@paperclipai/plugin-sdk";
import manifest from "../src/manifest.js";
import plugin from "../src/worker.js";
import { ORIGIN_KIND } from "../src/import.js";

const COMPANY = "paperclip-company-a";
const TOKEN = "sd1_" + "H".repeat(43);
const SECRET = {type:"secret_ref",secretId:"synthetic-credential"};
const TICKET = {
  id:37,external_id:"servdesk:ticket:37",summary:"Synthetic support request",
  status:"open",web_path:"/issues/issues/37/"
};

describe("Paperclip official SDK host contract", () => {
  it("registers protected connection, manual import and supervised proposal actions", async () => {
    const harness = createTestHarness({
      manifest,
      config:{
        servdeskBaseUrl:"https://desk.example.test/",
        credentialSecretRef:SECRET,
        allowPrivateHttp:false
      }
    });
    const requests:Array<{url:string;method:string;authorization:string | undefined;body?:string}> = [];
    let nextProposal = 1;
    const proposals = new Map<number,{id:number;ticket_id:number;external_ref:string;status:string}>();
    harness.ctx.secrets.resolve = async () => TOKEN;
    harness.ctx.http.fetch = async (url,init) => {
      const path = new URL(String(url)).pathname;
      const method = init?.method ?? "GET";
      const headers = new Headers(init?.headers);
      const auth = headers.get("Authorization") ?? undefined;
      requests.push({url:String(url),method,authorization:auth,body:typeof init?.body==="string"?init.body:undefined});
      let payload:unknown, status=200;
      if (path.endsWith("/health/")) {
        payload={service:"servdesk",contract:"integration.v1",capabilities:["tickets.read","tickets.propose"]};
      } else if (path.endsWith("/tickets/")) {
        if (auth !== "Bearer " + TOKEN) { status=401;payload={error:{code:"unauthorized"}}; }
        else payload={contract:"integration.v1",items:[TICKET],next_cursor:null,has_more:false};
      } else if (path.endsWith("/proposals/") && method==="POST") {
        if (auth !== "Bearer " + TOKEN) {status=401;payload={error:{code:"unauthorized"}};}
        else {
          const body=JSON.parse(String(init?.body)) as {ticket_id:number;external_ref:string};
          let proposal=[...proposals.values()].find(p=>p.external_ref===body.external_ref);
          if(!proposal){proposal={id:nextProposal++,ticket_id:body.ticket_id,external_ref:body.external_ref,status:"pending"};proposals.set(proposal.id,proposal);status=201;}
          payload={contract:"integration.v1",proposal};
        }
      } else if (/\/proposals\/\d+\/$/.test(path)) {
        const id=Number(path.split("/").filter(Boolean).at(-1));
        payload={contract:"integration.v1",proposal:proposals.get(id)};
      } else { status=404;payload={error:{code:"not_found"}}; }
      return new Response(JSON.stringify(payload),{status,headers:{"Content-Type":"application/json"}});
    };
    await plugin.definition.setup(harness.ctx);

    const config=await harness.getData<{configured:boolean;secretConfigured:boolean}>(
      "connection-status",{companyId:COMPANY}
    );
    expect(config.configured).toBe(true);
    expect(config.secretConfigured).toBe(true);
    const ok=await harness.performAction<{connected:boolean}>(
      "test-connection",{companyId:COMPANY},{companyId:COMPANY}
    );
    expect(ok.connected).toBe(true);
    const preview=await harness.performAction<{tickets:Array<{id:number}>}>(
      "preview-tickets",{companyId:COMPANY},{companyId:COMPANY}
    );
    expect(preview.tickets[0]?.id).toBe(37);
    const imported=await harness.performAction<{issueId:string;created:boolean}>(
      "import-ticket",{companyId:COMPANY,ticketId:37},{companyId:COMPANY}
    );
    expect(imported.created).toBe(true);
    const repeat=await harness.performAction<{issueId:string;created:boolean}>(
      "import-ticket",{companyId:COMPANY,ticketId:37},{companyId:COMPANY}
    );
    expect(repeat.created).toBe(false);
    expect(repeat.issueId).toBe(imported.issueId);
    const issue=await harness.ctx.issues.get(imported.issueId,COMPANY);
    expect(issue?.originKind).toBe(ORIGIN_KIND);
    expect(issue?.description).not.toContain("Private customer");
    const draft=await harness.performAction<{id:number;status:string}>(
      "submit-proposal",{
        companyId:COMPANY,ticketId:37,issueId:imported.issueId,
        action:"close",rationale:"Verified issue resolution",revision:1
      },{companyId:COMPANY}
    );
    expect(draft.status).toBe("pending");
    const refreshed=await harness.performAction<{status:string}>(
      "proposal-status",{companyId:COMPANY,proposalId:draft.id},{companyId:COMPANY}
    );
    expect(refreshed.status).toBe("pending");
    expect(requests.filter(r=>r.method==="POST")).toHaveLength(1);
    expect(requests.filter(r=>r.method==="POST")[0]?.url).toContain("/proposals/");
    expect(requests.every(r=>!r.body?.includes(TOKEN))).toBe(true);
    expect(harness.logs.map(l=>l.message).join(" ")).not.toContain(TOKEN);
    expect(requests.filter(r=>r.authorization).every(r=>r.authorization==="Bearer "+TOKEN)).toBe(true);
  });

  it("fails closed when no protected secret reference is configured", async () => {
    const harness=createTestHarness({manifest,config:{servdeskBaseUrl:"https://desk.example.test/"}});
    await plugin.definition.setup(harness.ctx);
    const data=await harness.getData<{configured:boolean}>("connection-status",{companyId:COMPANY});
    expect(data.configured).toBe(false);
    await expect(harness.performAction("test-connection",{companyId:COMPANY},{companyId:COMPANY}))
      .rejects.toThrow("protected secret");
    await expect(harness.performAction("import-ticket",{companyId:COMPANY,ticketId:37},{companyId:COMPANY}))
      .rejects.toThrow("protected secret");
  });
});
