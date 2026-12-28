/** Human-reviewed proposal bridge. This plugin can suggest, never approve. */
import { createHash } from "node:crypto";
import { type HttpClient, serviceEndpoint } from "./connector.js";
import { ORIGIN_KIND, ticketOriginId, type IssueRecord } from "./import.js";

export type ProposalAction = "close" | "reopen";
export type ProposalStatus = "pending" | "approved" | "rejected" | "stale";
export type Proposal = {
  id: number;
  ticketId: number;
  externalRef: string;
  status: ProposalStatus;
};

export type ProposalDependencies = {
  getIssue(companyId: string, issueId: string): Promise<IssueRecord | null>;
};

function parseReply(body: unknown): Proposal {
  if (!body || typeof body !== "object") throw new Error("Invalid proposal response");
  const envelope = body as Record<string, unknown>;
  if (envelope.contract !== "integration.v1" ||
      !envelope.proposal || typeof envelope.proposal !== "object") {
    throw new Error("Incompatible proposal response");
  }
  const proposal = envelope.proposal as Record<string, unknown>;
  if (!Number.isSafeInteger(proposal.id) || (proposal.id as number) < 1 ||
      !Number.isSafeInteger(proposal.ticket_id) || (proposal.ticket_id as number) < 1 ||
      typeof proposal.external_ref !== "string" ||
      !["pending", "approved", "rejected", "stale"].includes(String(proposal.status))) {
    throw new Error("Invalid proposal receipt");
  }
  return {
    id: proposal.id as number,
    ticketId: proposal.ticket_id as number,
    externalRef: proposal.external_ref,
    status: proposal.status as ProposalStatus
  };
}

/**
 * Stable request key makes retrying the *same* draft safe. A new draft
 * requires a changed revision number; caller must deliberately select it.
 */
export function proposalExternalRef(
  companyId: string,
  base: URL,
  ticketId: number,
  issueId: string,
  action: ProposalAction,
  rationale: string,
  revision: number
): string {
  if (!Number.isSafeInteger(revision) || revision < 1 || revision > 999_999) {
    throw new Error("Proposal revision must be 1–999999");
  }
  const identity = JSON.stringify([
    ticketOriginId(companyId, base, ticketId), issueId, action, rationale, revision
  ]);
  return "pc:" + createHash("sha256").update(identity).digest("hex");
}

async function requestJson(
  http: HttpClient,
  url: string,
  bearer: string,
  method: "GET" | "POST",
  payload?: Record<string, unknown>
): Promise<unknown> {
  if (!/^sd1_[A-Za-z0-9_-]{43}$/.test(bearer)) throw new Error("Invalid ServDesk credential");
  let response;
  try {
    response = await http(url, {
      method, redirect: "manual",
      headers: {
        Accept: "application/json",
        Authorization: "Bearer " + bearer,
        ...(payload ? {"Content-Type":"application/json"} : {})
      },
      ...(payload ? { body: JSON.stringify(payload) } : {})
    });
  } catch {
    throw new Error("ServDesk proposal request unavailable");
  }
  if (!response.ok || ![200, 201].includes(response.status)) {
    if (response.status >= 300 && response.status < 400) throw new Error("ServDesk redirected the request");
    if (response.status === 403) throw new Error("ServDesk credential lacks proposal permission");
    if (response.status === 409) throw new Error("ServDesk idempotency conflict; review the existing draft");
    throw new Error("ServDesk proposal API returned HTTP " + response.status);
  }
  const body = await response.text();
  if (body.length > 16_384) throw new Error("ServDesk proposal response too large");
  try { return JSON.parse(body) as unknown; }
  catch { throw new Error("Invalid ServDesk proposal JSON"); }
}

export async function submitProposal(
  deps: ProposalDependencies,
  http: HttpClient,
  base: URL,
  bearer: string,
  companyId: string,
  issueId: string,
  ticketId: number,
  action: ProposalAction,
  rationale: string,
  revision: number
): Promise<Proposal> {
  if (typeof issueId !== "string" || !issueId ||
      (action !== "close" && action !== "reopen") ||
      typeof rationale !== "string" || rationale.trim().length < 3 || rationale.length > 2000) {
    throw new Error("Provide a linked issue, valid action and a rationale (3–2000 characters)");
  }
  const expectedOrigin = ticketOriginId(companyId, base, ticketId);
  const issue = await deps.getIssue(companyId, issueId);
  if (!issue || issue.originKind !== ORIGIN_KIND || issue.originId !== expectedOrigin) {
    throw new Error("Paperclip issue does not match this ServDesk ticket and company");
  }
  const externalRef = proposalExternalRef(
    companyId, base, ticketId, issueId, action, rationale, revision
  );
  const result = parseReply(await requestJson(
    http, serviceEndpoint(base, "proposals/"), bearer, "POST",
    {ticket_id:ticketId, external_ref:externalRef, action, rationale}
  ));
  if (result.ticketId !== ticketId || result.externalRef !== externalRef) {
    throw new Error("ServDesk proposal receipt does not match the submitted draft");
  }
  return result;
}

export async function getProposalStatus(
  http: HttpClient,
  base: URL,
  bearer: string,
  proposalId: number
): Promise<Proposal> {
  if (!Number.isSafeInteger(proposalId) || proposalId < 1) {
    throw new Error("Invalid proposal identifier");
  }
  return parseReply(await requestJson(
    http, serviceEndpoint(base, "proposals/" + proposalId + "/"), bearer, "GET"
  ));
}
