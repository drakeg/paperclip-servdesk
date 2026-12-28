import type { PaperclipPluginManifestV1 } from "@paperclipai/plugin-sdk";

const manifest: PaperclipPluginManifestV1 = {
  id: "madmallard.servdesk",
  apiVersion: 1,
  version: "0.1.0",
  displayName: "ServDesk Connector",
  description: "Secure, supervised ServDesk ticket integration for Paperclip agents.",
  author: "Mad Mallard Solutions",
  categories: ["connector", "ui"],
  capabilities: [
    "http.outbound",
    "issues.read",
    "issues.create",
    "plugin.state.read",
    "plugin.state.write",
    "secrets.read-ref",
    "instance.settings.register",
    "ui.dashboardWidget.register"
  ],
  entrypoints: {
    worker: "./dist/worker.js",
    ui: "./dist/ui"
  },
  instanceConfigSchema: {
    type: "object",
    properties: {
      servdeskBaseUrl: {
        type: "string",
        title: "ServDesk base URL",
        description: "Use HTTPS in production. For local tests, private HTTP must be explicitly enabled.",
        default: ""
      },
      credentialSecretRef: {
        type: "string",
        title: "ServDesk credential secret reference",
        description: "Select a Paperclip protected secret reference, not a plaintext bearer token.",
        default: ""
      },
      allowPrivateHttp: {
        type: "boolean",
        title: "Allow HTTP on trusted local/private LAN",
        description: "Development use only. Never allows cleartext requests to public hosts.",
        default: false
      }
    }
  },
  ui: {
    slots: [
      {
        type: "dashboardWidget",
        id: "servdesk-status",
        displayName: "ServDesk Connection",
        exportName: "DashboardWidget"
      },
      {
        type: "settingsPage",
        id: "servdesk-settings",
        displayName: "ServDesk Connector",
        exportName: "SettingsPage"
      }
    ]
  }
};

export default manifest;
