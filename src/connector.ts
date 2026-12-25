/** Contract validation independent of Paperclip's runtime, suitable for tests. */
export type ServDeskTicket = {
  id: number;
  external_id: string;
  summary: string;
  status: "open" | "closed";
  web_path: string;
};
export type ServDeskPage = {
  contract: "integration.v1";
  items: ServDeskTicket[];
  next_cursor: string | null;
  has_more: boolean;
};
export type HttpResult = {
  ok: boolean;
  status: number;
  text(): Promise<string>;
};
export type HttpClient = (url: string, init: RequestInit) => Promise<HttpResult>;

function privateHostname(host: string): boolean {
  const h = host.toLowerCase();
  if (h === "localhost" || h === "127.0.0.1" || h === "[::1]" || h.endsWith(".local")) return true;
  const octets = h.split(".").map(Number);
  if (octets.length !== 4 || octets.some(x => !Number.isInteger(x) || x < 0 || x > 255)) return false;
  return octets[0] === 10 ||
    (octets[0] === 192 && octets[1] === 168) ||
    (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31);
}

export function servdeskUrl(input: string, allowPrivateHttp = false): URL {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new Error("Configure an absolute ServDesk URL");
  }
  if (!["http:", "https:"].includes(url.protocol) || !url.hostname ||
      url.username || url.password || url.search || url.hash) {
    throw new Error("Invalid ServDesk URL");
  }
  if (url.protocol === "http:" && !(allowPrivateHttp && privateHostname(url.hostname))) {
    throw new Error("HTTP is permitted only on an explicitly enabled private LAN");
  }
  return new URL(url.toString().replace(/\/?$/, "/"));
}

export function serviceEndpoint(base: URL, path: string): string {
  if (!/^[a-z0-9/?=_&-]+$/.test(path) || path.startsWith("/")) {
    throw new Error("Invalid endpoint");
  }
  return new URL("api/integrations/v1/" + path, base).toString();
}

async function getJson(http: HttpClient, url: string, bearer?: string): Promise<unknown> {
  const headers: Record<string, string> = {Accept: "application/json"};
  if (bearer) headers.Authorization = "Bearer " + bearer;
  let response: HttpResult;
  try {
    response = await http(url, {method: "GET", headers, redirect: "manual"});
  } catch {
    throw new Error("ServDesk request could not be completed");
  }
  if (!response.ok || response.status !== 200) {
    throw new Error(response.status >= 300 && response.status < 400
      ? "ServDesk redirected the request"
      : "ServDesk API rejected the request (HTTP " + response.status + ")");
  }
  const body = await response.text();
  if (body.length > 1048576) throw new Error("ServDesk response too large");
  try {
    return JSON.parse(body) as unknown;
  } catch {
    throw new Error("ServDesk did not return JSON");
  }
}

export async function testConnection(
  http: HttpClient,
  base: URL,
  bearer: string
): Promise<{connected: true; sampleTicketId: number | null; capabilities: string[]}> {
  if (!/^sd1_[A-Za-z0-9_-]{43}$/.test(bearer)) {
    throw new Error("Invalid ServDesk credential format");
  }
  const health = await getJson(http, serviceEndpoint(base, "health/"));
  if (!health || typeof health !== "object" ||
      (health as Record<string, unknown>).contract !== "integration.v1" ||
      (health as Record<string, unknown>).service !== "servdesk") {
    throw new Error("Incompatible ServDesk contract");
  }
  const capabilities = (health as {capabilities?: unknown}).capabilities;
  if (!Array.isArray(capabilities) || !capabilities.includes("tickets.read")) {
    throw new Error("Ticket read capability unavailable");
  }
  const response = await getJson(
    http, serviceEndpoint(base, "tickets/?limit=1"), bearer
  );
  if (!response || typeof response !== "object" ||
      (response as {contract?: unknown}).contract !== "integration.v1" ||
      !Array.isArray((response as {items?: unknown}).items)) {
    throw new Error("Invalid ServDesk ticket response");
  }
  const page = response as {items: unknown[]};
  const first = page.items[0] as {id?: unknown} | undefined;
  if (first && (typeof first.id !== "number" || !Number.isSafeInteger(first.id) || first.id < 1)) {
    throw new Error("Invalid ServDesk ticket ID");
  }
  return {
    connected: true,
    sampleTicketId: first ? first.id as number : null,
    capabilities: capabilities.filter((v): v is string => typeof v === "string")
  };
}
