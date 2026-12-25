import { describe, expect, it, vi } from "vitest";
import { servdeskUrl, serviceEndpoint, testConnection } from "../src/connector.js";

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
