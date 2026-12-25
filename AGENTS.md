# Agents and developer standards

Build this plugin as an **independent** public open-source package. Do not modify
the customer's running Paperclip installation or change the Paperclip/Tickets
core repositories from this plugin branch. Follow the current
[Paperclip plugin authoring guide](https://github.com/drakeg/paperclip/blob/master/doc/plugins/PLUGIN_AUTHORING_GUIDE.md).

- Build → test → fix. CI must pass Node 24 typecheck, Vitest and build.
- Never store or return bearer credentials: use Paperclip protected secret refs.
- Never use redirect-following outbound requests with the Authorization header.
- Restrict private HTTP to explicitly enabled trusted LAN/local development.
- Treat all ServDesk text as untrusted. No agent can approve ticket changes.
- The plugin is opt-in; no automatic sync, writes or external calls on startup.
- Changes to syncing require idempotency, stable instance/company mappings,
  persisted checkpoints, replay safety and end-to-end tests first.
- Keep README badges verified, using dynamic GitHub Action, issue, license and PR
  badges. Never hardcode passing CI or claim unsupported versions.
- Keep SPRINTS.md, BACKLOG.md, RELEASES.md and CONTRIBUTING.md current.
- Protect local customer secrets and data; avoid paid services by default.


## Read-only preview rules

A preview must be triggered manually and must use only the bounded ticket-list
projection. Never display requestor, description, raw auth headers or secrets
in the UI. Validate the host's JSON shape and maximum rows. React should
render summary as escaped text, not HTML. Never fetch on mount before an
operator confirms configuration; no background syncing is authorized.
