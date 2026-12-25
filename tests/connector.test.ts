import { describe, expect, it, vi } from "vitest";
import { servdeskUrl, serviceEndpoint, testConnection, previewTickets } from "../src/connector.js";

const token = "sd1_" + "A".repeat(43);
function reply(body: unknown, status=200) {
  return {ok: status === 200, status, text: async () => JSON.stringify(body)};
}
const health = {service:"servdesk", contract:"integration.v1", capabilities:["tickets.read","tickets.propose"]};
const tickets = {contract:"integration.v1", items:[{id:37,external_id:"servdesk:ticket:37",summary:"Test",status:"open",web_path:"/issues/issues/37/"}],next_cursor:null,has_more:false};

describe("ServDesk connector", () => {
  it("rejects insecure public, credentialed or invalid URL", () => {
    expect(() => servdeskUrl("http://public.example.com")).toThrow();
    expect(() => servdeskUrl("http://public.example.com", true)).toThrow();
    expect(() => servdeskUrl("http://192.168.1.40")).toThrow();
    expect(servdeskUrl("http://192.168.1.40",true).origin).toBe("http://192.168.1.40");
    expect(() => servdeskUrl("https://user:pass@example.org")).toThrow();
    expect(() => servdeskUrl("file:///etc/passwd")).toThrow();
  });
  it("builds relative API endpoints without forwarding tokens", () => {
    expect(serviceEndpoint(servdeskUrl("https://example.com/servdesk/"),"health/"))
      .toBe("https://example.com/servdesk/api/integrations/v1/health/");
    expect(() => serviceEndpoint(servdeskUrl("https://example.com/"),"//evil")).toThrow();
  });
  it("verifies a read-only real HTTP contract without returning customer content", async () => {
    const request = vi.fn(async (_url: string, _init: RequestInit) =>
      request.mock.calls.length === 1 ? reply(health) : reply(tickets));
    const result = await testConnection(request, servdeskUrl("https://desk.example.com"), token);
    expect(result).toEqual({
      connected:true,sampleTicketId:37,capabilities:["tickets.read","tickets.propose"]
    });
    expect(request).toHaveBeenCalledTimes(2);
    for(const [,init] of request.mock.calls){
      expect(init.method).toBe("GET");
      expect(init.redirect).toBe("manual");
    }
    expect(request.mock.calls[0][1].headers).not.toHaveProperty("Authorization");
    expect((request.mock.calls[1][1].headers as Record<string,string>).Authorization).toBe("Bearer "+token);
    expect(JSON.stringify(result)).not.toContain("Test");
  });
  it("refuses wrong contract, redirect or invalid token", async () => {
    const base = servdeskUrl("https://desk.example.com");
    await expect(testConnection(async () => reply({service:"other",contract:"integration.v1"}),base,token)).rejects.toThrow();
    await expect(testConnection(async () => reply({},302),base,token)).rejects.toThrow(/redirected/);
    await expect(testConnection(async () => reply(health),base,"incorrect")).rejects.toThrow(/credential/);
  });
});

describe("Read-only ticket preview", () => {
  const base = servdeskUrl("https://desk.example.com/");
  it("returns only safe non-sensitive fields from the authorized list", async () => {
    const raw = {
      contract: "integration.v1",
      items: [{
        id: 9,
        external_id: "servdesk:ticket:9",
        summary: "Example ticket",
        description: "Private description should not escape",
        requestor: "Private requester",
        status: "open",
        web_path: "/issues/issues/9/"
      }],
      has_more: true
    };
    const calls: Array<{url:string;init:RequestInit}> = [];
    const http = async (url: string, init: RequestInit) => {
      calls.push({url, init});
      return reply(raw);
    };
    const result = await previewTickets(http, base, token, 3);
    expect(result.hasMore).toBe(true);
    expect(result.tickets).toEqual([{
      id: 9, external_id: "servdesk:ticket:9",
      summary: "Example ticket", status: "open", web_path: "/issues/issues/9/"
    }]);
    expect(JSON.stringify(result)).not.toContain("Private");
    expect(calls[0]?.url).toContain("tickets/?limit=3");
    expect(calls[0]?.init.method).toBe("GET");
    expect(calls[0]?.init.redirect).toBe("manual");
    expect((calls[0]?.init.headers as Record<string,string>).Authorization).toBe("Bearer " + token);
  });
  it("rejects oversize, non-issue paths, invalid IDs and bad limits", async () => {
    await expect(previewTickets(async () => reply(tickets),base,token,21)).rejects.toThrow();
    await expect(previewTickets(async () => reply({
      contract: "integration.v1", items:[{...tickets.items[0],id:4,web_path:"https://evil.example/"}]
    }),base,token)).rejects.toThrow("Invalid ServDesk ticket projection");
    await expect(previewTickets(async () => reply({
      contract: "integration.v1", items:[{...tickets.items[0],id:"4"}]
    }),base,token)).rejects.toThrow("Invalid ServDesk ticket projection");
    await expect(previewTickets(async () => reply({
      contract: "integration.v1", items: Array.from({length: 11}, () => tickets.items[0])
    }),base,token,10)).rejects.toThrow("excessive");
  });
  it("refuses a redirected bearer request", async () => {
    await expect(previewTickets(async () => reply({},302),base,token)).rejects.toThrow(/redirected/);
  });
});
