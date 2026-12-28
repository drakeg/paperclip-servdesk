import { describe, expect, it, vi } from "vitest";
import { submitProposal, getProposalStatus, proposalExternalRef, type ProposalDependencies } from "../src/proposals.js";
import { ticketOriginId, ORIGIN_KIND } from "../src/import.js";
import { servdeskUrl, type HttpClient } from "../src/connector.js";

const base = servdeskUrl("https://servdesk.example.com");
const token = "sd1_" + "A".repeat(43);
const company = "company-1";
const ticketId = 37, issueId = "paperclip-1";
const rationale = "Service restored and checked by operator";
const originId = ticketOriginId(company, base, ticketId);
const deps: ProposalDependencies = {
  getIssue: vi.fn(async () => ({id:issueId,originKind:ORIGIN_KIND,originId}))
};
const ref = proposalExternalRef(company,base,ticketId,issueId,"close",rationale,1);
const body = {contract:"integration.v1",proposal:{
  id:21, ticket_id:ticketId, external_ref:ref, status:"pending"
}};

describe("human-approved ServDesk proposal bridge", () => {
  it("submits a suggestion but never changes ticket status directly", async () => {
    const calls: Array<{url:string;init:RequestInit}> = [];
    const http: HttpClient = vi.fn(async (url, init) => {
      calls.push({url,init});
      return {ok:true,status:201,text:async () => JSON.stringify(body)};
    });
    const result = await submitProposal(
      deps,http,base,token,company,issueId,ticketId,"close",rationale,1
    );
    expect(result).toEqual({id:21,ticketId:37,externalRef:ref,status:"pending"});
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe("https://servdesk.example.com/api/integrations/v1/proposals/");
    expect(calls[0]?.init.method).toBe("POST");
    expect(calls[0]?.init.redirect).toBe("manual");
    const post = JSON.parse(String(calls[0]?.init.body));
    expect(post).toEqual({
      ticket_id:ticketId,external_ref:ref,action:"close",rationale
    });
    expect(JSON.stringify(result)).not.toContain(token);
    expect(JSON.stringify(post)).not.toContain(token);
  });
  it("stable ref deduplicates retry; changed revision generates a new draft", () => {
    expect(proposalExternalRef(company,base,ticketId,issueId,"close",rationale,1)).toBe(ref);
    expect(proposalExternalRef(company,base,ticketId,issueId,"close",rationale,2)).not.toBe(ref);
    expect(proposalExternalRef(company,base,ticketId,issueId,"reopen",rationale,1)).not.toBe(ref);
    expect(ref).toMatch(/^pc:[0-9a-f]{64}$/);
    expect(() => proposalExternalRef(company,base,ticketId,issueId,"close",rationale,0)).toThrow();
  });
  it("fails closed if linked Paperclip issue identity or company mismatches", async () => {
    const badDeps: ProposalDependencies = {getIssue:async () => ({
      id:issueId,originKind:ORIGIN_KIND,originId:ticketOriginId("other",base,ticketId)
    })};
    const http = vi.fn(async () => ({ok:true,status:201,text:async()=>JSON.stringify(body)}));
    await expect(submitProposal(badDeps,http,base,token,company,issueId,ticketId,"close",rationale,1))
      .rejects.toThrow("does not match");
    expect(http).not.toHaveBeenCalled();
  });
  it("refuses invalid action, rationale, token and mismatched receipt", async () => {
    const http: HttpClient = async () => ({ok:true,status:201,text:async()=>JSON.stringify(body)});
    await expect(submitProposal(deps,http,base,token,company,issueId,ticketId,"close","",1))
      .rejects.toThrow("rationale");
    await expect(submitProposal(deps,http,base,token,company,issueId,ticketId,"close",rationale,2))
      .rejects.toThrow("does not match");
    await expect(submitProposal(deps,http,base,"wrong",company,issueId,ticketId,"close",rationale,1))
      .rejects.toThrow("credential");
  });
  it("surfaces lack of write-proposal scope without disclosing any token", async () => {
    const http: HttpClient = async () => ({ok:false,status:403,text:async()=>""});
    await expect(submitProposal(deps,http,base,token,company,issueId,ticketId,"close",rationale,1))
      .rejects.toThrow("lacks proposal permission");
  });
  it("status lookup uses GET, validates receipt and never performs approval", async () => {
    const calls: Array<{url:string;init:RequestInit}> = [];
    const http: HttpClient = async (url,init) => {
      calls.push({url,init});
      return {ok:true,status:200,text:async()=>JSON.stringify({
        ...body,proposal:{...body.proposal,status:"approved"}
      })};
    };
    const response = await getProposalStatus(http,base,token,21);
    expect(response.status).toBe("approved");
    expect(calls[0]?.url).toBe("https://servdesk.example.com/api/integrations/v1/proposals/21/");
    expect(calls[0]?.init.method).toBe("GET");
    expect(calls[0]?.init.redirect).toBe("manual");
    await expect(getProposalStatus(http,base,token,0)).rejects.toThrow("Invalid proposal");
  });
});
