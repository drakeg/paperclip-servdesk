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

## Human-reviewed close/reopen suggestions

After manually linking a **synthetic** ticket to a Paperclip company issue,
enter the rationale and choose **Suggest close** or **Suggest reopen**.
This sends a proposal, not a ticket status change. The ServDesk integration
credential additionally requires the `can_propose` flag and Django
`issues.add_integrationproposal` permission; it must **not** have ticket
edit permissions. A reviewable draft appears in ServDesk's
`/issues/reviews/` queue. An authorized human reviewer there chooses
Approve or Reject and ServDesk enforces audit/stale protections. Return to
the plugin and press **Refresh review status** to see the result.

Retries with the same ticket, linked issue, action, rationale and draft
version produce the same idempotency reference. Increment the visible
draft version only when deliberately creating a new proposal. This is
manual and opt-in; no automatic agent processing, sync or customer rollout.

## Synthetic Docker Compose smoke test

Run `docker compose run --rm plugin-integration-tests` on a development
machine with Docker Compose. It installs open-source Node24 tooling and
runs typecheck, tests, and build, including a real loopback HTTP round trip
against a **synthetic** ServDesk fixture. This one-shot job exposes no
network port, writes no customer data, and makes no request to either
running installation. A passing synthetic test does not prove actual
Paperclip SDK installation, production TLS, or LAN accessibility.

## Actual host configuration form

On the Paperclip plugin's **Settings** screen, use the built-in configuration
form to set the ServDesk base URL and the protected credential field.
The credential must use Paperclip's `format: "secret-ref"` picker, which
produces an object `{type:"secret_ref",secretId:"..."}` behind the scenes.
Never put a raw `sd1_` bearer token in a normal string setting or URL.
The dashboard widget provides read-only connection verification and manual
actions; it does **not** replace Paperclip's configuration form.

An isolated Paperclip host installation confirmed that the earlier plugin
manifest installed but failed this usability gate (credential was declared
as a plain string, and the display-only settings slot suppressed the form).
The fix is covered by a manifest regression test and must be retested against
the isolated host before calling the configuration workflow verified.

### API validation hardening

An isolated Paperclip 0.3.1-compatible host confirmed that a raw string can
otherwise be stored in the `secret-ref` config field when operators bypass
Paperclip's UI and call the plugin config API directly. This plugin now
requires the field to match the UUID format of a protected secret ID at the
schema validation boundary, and its worker separately requires an actual
`{type:"secret_ref",secretId:"..."}` binding. A raw `sd1_` bearer token
therefore fails validation and must never be put in config JSON. Operators
should use Paperclip's native secret picker and a company-scoped secret.
