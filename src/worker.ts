import { definePlugin, runWorker, type EnvSecretRefBinding } from "@paperclipai/plugin-sdk";
import { servdeskUrl, testConnection, previewTickets, type HttpClient } from "./connector.js";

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
    ctx.logger.info("ServDesk connector initialized; no background sync or writes enabled");
  },

  async onHealth() {
    return {status: "ok", message: "ServDesk connector worker ready"};
  }
});

export default plugin;
runWorker(plugin, import.meta.url);
