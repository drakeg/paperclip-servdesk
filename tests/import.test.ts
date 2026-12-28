import { describe, expect, it, vi } from "vitest";
import { importTicket, ticketOriginId, ORIGIN_KIND, type ImportDependencies, type IssueRecord } from "../src/import.js";
import { servdeskUrl, type HttpClient } from "../src/connector.js";

const base = servdeskUrl("https://servdesk.example.com");
const token = "sd1_" + "A".repeat(43);
const company = "company-123";
const ticketId = 42;
const ticket = {
  id: 42, external_id: "servdesk:ticket:42", summary: "Synthetic service incident",
  status: "open", web_path: "/issues/issues/42/",
  description: "PRIVATE", requestor: "PRIVATE CUSTOMER"
};
function mockEnv() {
  const issues = new Map<string, IssueRecord>();
  const mappings = new Map<string, string>();
  let createCount = 0;
  const deps: ImportDependencies = {
    listExisting: vi.fn(async (_company, origin) =>
      [...issues.values()].filter(i => i.originKind === ORIGIN_KIND && i.originId === origin)),
    getIssue: vi.fn(async (_company, id) => issues.get(id) ?? null),
    createIssue: vi.fn(async (_company, input) => {
      createCount++;
      const issue = { id: "paperclip-" + createCount, originKind: input.originKind, originId: input.originId };
      issues.set(issue.id, issue);
      return issue;
    }),
    getMapping: vi.fn(async (_company, key) => mappings.get(key) ?? null),
    saveMapping: vi.fn(async (_company, key, id) => { mappings.set(key, id); })
  };
  const http: HttpClient = vi.fn(async (url, init) => {
    if (!url.includes("after_id=41&limit=1&status=all") || init.method !== "GET" ||
        init.redirect !== "manual") throw new Error("unexpected request");
    return {ok:true,status:200,text:async () => JSON.stringify({
      contract:"integration.v1", items:[ticket]
    })};
  });
  return { issues, mappings, deps, http, get created() { return createCount; } };
}

describe("operator-triggered ServDesk to Paperclip linking", () => {
  it("creates once, stores a durable mapping and reuses it on repeat", async () => {
    const h = mockEnv();
    const first = await importTicket(h.deps, h.http, base, token, company, ticketId);
    expect(first).toEqual({ticketId,issueId:"paperclip-1",created:true});
    expect(h.mappings.size).toBe(1);
    const second = await importTicket(h.deps, h.http, base, token, company, ticketId);
    expect(second).toEqual({ticketId,issueId:"paperclip-1",created:false});
    expect(h.created).toBe(1);
    expect(h.http).toHaveBeenCalledTimes(1);
    const createdInput = vi.mocked(h.deps.createIssue).mock.calls[0]![1];
    expect(createdInput.originKind).toBe(ORIGIN_KIND);
    expect(createdInput.originId).toMatch(/^sd:[0-9a-f]{64}$/);
    expect(JSON.stringify(createdInput)).not.toContain("PRIVATE");
  });
  it("recovers a crash after issue creation but before saving mapping", async () => {
    const h = mockEnv();
    const origin = ticketOriginId(company, base, ticketId);
    h.issues.set("already-created", { id: "already-created", originKind: ORIGIN_KIND, originId: origin });
    const result = await importTicket(h.deps, h.http, base, token, company, ticketId);
    expect(result).toEqual({ticketId,issueId:"already-created",created:false});
    expect(h.created).toBe(0);
    expect(h.mappings.get(origin)).toBe("already-created");
  });
  it("scopes identity by company and ServDesk installation", () => {
    const a = ticketOriginId(company, base, ticketId);
    expect(a).not.toBe(ticketOriginId("another-company", base, ticketId));
    expect(a).not.toBe(ticketOriginId(company, servdeskUrl("https://other.example.com/"), ticketId));
    expect(a).not.toBe(ticketOriginId(company, base, ticketId + 1));
  });
  it("deduplicates simultaneous same-worker imports", async () => {
    const h = mockEnv();
    const [a, b] = await Promise.all([
      importTicket(h.deps, h.http, base, token, company, ticketId),
      importTicket(h.deps, h.http, base, token, company, ticketId)
    ]);
    expect(a.issueId).toBe(b.issueId);
    expect(h.created).toBe(1);
  });
  it("fails closed on duplicate Paperclip origin records", async () => {
    const h = mockEnv();
    const origin = ticketOriginId(company,base,ticketId);
    h.issues.set("i1", {id:"i1", originKind: ORIGIN_KIND, originId: origin});
    h.issues.set("i2", {id:"i2", originKind: ORIGIN_KIND, originId: origin});
    await expect(importTicket(h.deps,h.http,base,token,company,ticketId))
      .rejects.toThrow("Duplicate Paperclip");
    expect(h.created).toBe(0);
  });
  it("rejects mismatched ticket lookup without creating any issue", async () => {
    const h = mockEnv();
    const http: HttpClient = async () => ({ok:true,status:200,text:async () =>
      JSON.stringify({contract:"integration.v1",items:[{...ticket,id:43}]})});
    await expect(importTicket(h.deps,http,base,token,company,ticketId))
      .rejects.toThrow("mismatched");
    expect(h.created).toBe(0);
  });
  it("rejects invalid IDs and credentials before fetching", async () => {
    const h = mockEnv();
    await expect(importTicket(h.deps,h.http,base,token,company,0)).rejects.toThrow();
    await expect(importTicket(h.deps,h.http,base,"bad",company,ticketId)).rejects.toThrow();
    expect(h.created).toBe(0);
  });
});
