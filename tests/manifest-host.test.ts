import { describe, expect, it } from "vitest";
import manifest from "../src/manifest.js";

describe("real Paperclip host configuration compatibility", () => {
  const schema = manifest.instanceConfigSchema as {
    properties: Record<string, {type?: string; format?: string}>;
  };
  it("exposes the host-managed form instead of shadowing it with a display-only custom page", () => {
    expect(manifest.ui?.slots?.some(slot => slot.type === "settingsPage")).toBe(false);
    expect(manifest.ui?.slots?.some(slot => slot.type === "dashboardWidget")).toBe(true);
    expect(manifest.capabilities).toContain("instance.settings.register");
  });
  it("uses a protected secret-ref picker, not a plaintext string token", () => {
    expect(schema.properties.credentialSecretRef).toMatchObject({
      type: "string",
      format: "secret-ref"
    });
    const credential = schema.properties.credentialSecretRef as {pattern?: string;default?: unknown};
    const pattern = new RegExp(credential.pattern!);
    expect(pattern.test("sd1_" + "A".repeat(43))).toBe(false);
    expect(pattern.test("plaintext_token")).toBe(false);
    expect(pattern.test("9a2ef739-7b52-4147-a29b-9646fced1bb5")).toBe(true);
    expect(credential).not.toHaveProperty("default");
    expect(schema.properties.servdeskBaseUrl).toMatchObject({type: "string"});
    expect(schema.properties.allowPrivateHttp).toMatchObject({type: "boolean"});
  });
});
