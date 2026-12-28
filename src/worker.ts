import { definePlugin, runWorker, type EnvSecretRefBinding } from "@paperclipai/plugin-sdk";
import { servdeskUrl, testConnection, previewTickets, type HttpClient } from "./connector.js";
import { importTicket, ORIGIN_KIND } from "./import.js";
import { submitProposal, getProposalStatus } from "./proposals.js";

type Settings = {
  servdeskBaseUrl?: string;
  credentialSecretRef?: string | EnvSecretRefBinding;
  allowPrivateHttp?: boolean;
};

function isSecretRef(value: unknown): value is EnvSecretRefBinding {
  return Boolean(value && typeof value === "object" &&
    (value as {type?: unknown}).type === "secret_ref" &&
    typeof (value as {secretId?: unknown}).secretId === "string");
}
function companyIdFrom(params: Record<string, unknown>): string {
  const companyId = params.companyId;
  if (typeof companyId !== "string" || !companyId.trim()) {
    throw new Error("Paperclip company context is required");
  }
  return companyId;
}

const plugin = definePlugin({
  async setup(ctx) {
    ctx.data.register("connection-status", async (params) => {
      const companyId = companyIdFrom(params);
      const settings = await ctx.config.get(companyId) as Settings;
      return {
        configured: Boolean(settings.servdeskBaseUrl) && isSecretRef(settings.credentialSecretRef),
        baseUrlConfigured: Boolean(settings.servdeskBaseUrl),
        secretConfigured: isSecretRef(settings.credentialSecretRef),
        connected: false,
        note: "Run Test connection to verify a real ServDesk service."
      };
    });

    ctx.actions.register("test-connection", async (params) => {
      const companyId = companyIdFrom(params);
      const settings = await ctx.config.get(companyId) as Settings;
      if (!settings.servdeskBaseUrl || !isSecretRef(settings.credentialSecretRef)) {
        throw new Error("Configure the ServDesk URL and a protected secret reference.");
      }
      const base = servdeskUrl(settings.servdeskBaseUrl, settings.allowPrivateHttp === true);
      const bearer = await ctx.secrets.resolve(settings.credentialSecretRef, {
        companyId,
        configPath: "credentialSecretRef"
      });
      // Host-owned outbound HTTP API enforces the plugin's http.outbound permission.
      // Never return, log or persist the bearer value.
      const http: HttpClient = (url, init) => ctx.http.fetch(url, init);
      return await testConnection(http, base, bearer);
    });
    ctx.actions.register("preview-tickets", async (params) => {
      const companyId = companyIdFrom(params);
      const settings = await ctx.config.get(companyId) as Settings;
      if (!settings.servdeskBaseUrl || !isSecretRef(settings.credentialSecretRef)) {
        throw new Error("Configure ServDesk URL and a protected secret reference.");
      }
      const base = servdeskUrl(settings.servdeskBaseUrl, settings.allowPrivateHttp === true);
      const bearer = await ctx.secrets.resolve(settings.credentialSecretRef, {
        companyId,
        configPath: "credentialSecretRef"
      });
      const http: HttpClient = (url, init) => ctx.http.fetch(url, init);
      return await previewTickets(http, base, bearer, 10);
    });
    ctx.actions.register("import-ticket", async (params) => {
      const companyId = companyIdFrom(params);
      const ticketId = params.ticketId;
      if (typeof ticketId !== "number" || !Number.isSafeInteger(ticketId) || ticketId < 1) {
        throw new Error("Select a valid ServDesk ticket");
      }
      const settings = await ctx.config.get(companyId) as Settings;
      if (!settings.servdeskBaseUrl || !isSecretRef(settings.credentialSecretRef)) {
        throw new Error("Configure ServDesk URL and a protected secret reference");
      }
      const base = servdeskUrl(settings.servdeskBaseUrl, settings.allowPrivateHttp === true);
      const bearer = await ctx.secrets.resolve(settings.credentialSecretRef, {
        companyId,
        configPath: "credentialSecretRef"
      });
      const http: HttpClient = (url, init) => ctx.http.fetch(url, init);
      return await importTicket({
        listExisting: (company, originId) => ctx.issues.list({
          companyId: company, originKind: ORIGIN_KIND, originId, limit: 2
        }),
        getIssue: (company, issueId) => ctx.issues.get(issueId, company),
        createIssue: (company, input) => ctx.issues.create({
          companyId: company,
          ...input
        }),
        getMapping: async (company, key) => {
          const value = await ctx.state.get({scopeKind: "company", scopeId: company, stateKey: key});
          return typeof value === "string" && value.length > 0 ? value : null;
        },
        saveMapping: (company, key, issueId) =>
          ctx.state.set({scopeKind: "company", scopeId: company, stateKey: key}, issueId)
      }, http, base, bearer, companyId, ticketId);
    });
    ctx.actions.register("submit-proposal", async (params) => {
      const companyId = companyIdFrom(params);
      const ticketId = params.ticketId;
      const issueId = params.issueId;
      const action = params.action;
      const rationale = params.rationale;
      const revision = params.revision;
      if (typeof ticketId !== "number" || typeof issueId !== "string" ||
          (action !== "close" && action !== "reopen") ||
          typeof rationale !== "string" || typeof revision !== "number") {
        throw new Error("Invalid proposal request");
      }
      const settings = await ctx.config.get(companyId) as Settings;
      if (!settings.servdeskBaseUrl || !isSecretRef(settings.credentialSecretRef)) {
        throw new Error("Configure ServDesk URL and a protected credential");
      }
      const base = servdeskUrl(settings.servdeskBaseUrl, settings.allowPrivateHttp === true);
      const bearer = await ctx.secrets.resolve(settings.credentialSecretRef, {
        companyId, configPath: "credentialSecretRef"
      });
      const http: HttpClient = (url, init) => ctx.http.fetch(url, init);
      return await submitProposal({
        getIssue: (company, id) => ctx.issues.get(id, company)
      }, http, base, bearer, companyId, issueId, ticketId, action, rationale, revision);
    });
    ctx.actions.register("proposal-status", async (params) => {
      const companyId = companyIdFrom(params);
      const proposalId = params.proposalId;
      if (typeof proposalId !== "number") throw new Error("Invalid proposal ID");
      const settings = await ctx.config.get(companyId) as Settings;
      if (!settings.servdeskBaseUrl || !isSecretRef(settings.credentialSecretRef)) {
        throw new Error("Configure ServDesk connection");
      }
      const base = servdeskUrl(settings.servdeskBaseUrl, settings.allowPrivateHttp === true);
      const bearer = await ctx.secrets.resolve(settings.credentialSecretRef, {
        companyId, configPath: "credentialSecretRef"
      });
      const http: HttpClient = (url, init) => ctx.http.fetch(url, init);
      return await getProposalStatus(http, base, bearer, proposalId);
    });
    ctx.logger.info("ServDesk connector initialized; no background sync or writes enabled");
  },

  async onHealth() {
    return {status: "ok", message: "ServDesk connector worker ready"};
  }
});

export default plugin;
runWorker(plugin, import.meta.url);
