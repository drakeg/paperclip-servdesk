# Paperclip plugin install and rollback (prerelease)

**Do not install into your running Paperclip yet.** This document will
become actionable once the isolated compatibility and runtime tests pass.

- Requires a self-hosted Paperclip build exposing plugin SDK API version 1
  and Node.js >=24.11 for the plugin build.
- Use Paperclip's `paperclipai plugin init` scaffold for ongoing development
  and `paperclipai plugin install /absolute/path/to/plugin` for a local
  development install. Operators must verify the target with
  `paperclipai plugin target` first.
- Configure the ServDesk origin and select a protected Paperclip secret
  reference to a scoped `sd1_` credential. Read-only is recommended initially.
- Never copy the token into an unencrypted setting, logs, issue comments or
  repository. In production use HTTPS/TLS.
- A local test may explicitly enable private HTTP when the ServDesk instance
  is on the same trusted LAN. Do not expose the development Django server to
  the public internet.
- Validate the dashboard **Test connection** action before approving any
  periodic import. The worker performs no background job by default.
- Roll back by disabling/uninstalling this plugin through the Paperclip
  plugin management UI or CLI, then revoke its ServDesk credential.

**Remaining validation:** matching SDK version, real isolated installation,
permissioned ticket round trip and durable sync. Until those tests pass,
the package is not production-ready.


## Read-only preview in the plugin

After configuring and confirming a healthy protected credential, select
**Preview recent tickets** in the dashboard or connector settings page.
This makes one bounded, authenticated GET request and shows at most ten ticket
IDs, titles and statuses. The plugin does not import those tickets into
Paperclip, create issues, submit proposals, or start background polling.
Results are not automatically refreshed and never include requester names or
ticket descriptions. Host compatibility still needs verification in an
isolated install before enabling this on the real Paperclip instance.

## Manual linking — pre-release pilot

After a protected credential and URL are configured, select **Preview recent
tickets**, then **Import to Paperclip** beside a synthetic test ticket.
The action creates one Paperclip company issue with a stable opaque origin
based on company, installation and ticket ID. It persists an issue mapping
and recovers missing mappings by querying Paperclip origin fields on
a later explicit retry. The issue contains a ticket reference and status,
not the requestor or description. Repeated clicks in a single worker are
coalesced; existing origin matches are reused. A mismatch or multiple origin
records produces an error requiring manual review.

**Do not use concurrent multi-worker imports:** the current host SDK does
not document a cross-worker atomic issue creation idempotency key. Automated
sync stays disabled until this is addressed and verified. This is a manual,
synthetic-ticket pilot capability, not permission for live customer writes.
