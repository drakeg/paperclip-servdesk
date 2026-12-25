# Sprints

## Sprint 1 — Native Paperclip connector foundation (merged #1; CI verified)

Target: installable, independent, public Paperclip package, official SDK v1,
settings-based URL and protected secret reference, opt-in network connection
test, self-hosted/private-LAN support, sanitized connection result and
CI-quality unit tests. No customer data mutation or automatic background jobs.

Acceptance: SDK manifest/worker/UI build, Node 24 typecheck, Vitest tests
for TLS/URL restrictions and redirect safeguards, GitHub CI green. Independently
verify actual installation against a **matching, isolated Paperclip version**
before declaring release ready. The existing running Paperclip remains unchanged.

## Sprint 2 — Read-only Ticket Preview (in review)

Extend the native plugin with an explicitly requested preview of up to ten
recent ServDesk tickets in the Paperclip dashboard/settings UI. Only safe
list-projection fields (ticket ID, escaped summary, open/closed status) are
shown. The worker uses the configured protected bearer secret, refuses
redirects, validates ticket IDs and known relative paths, bounds both number
and size of results, and discards sensitive requestor/description fields.

Acceptance: no automatic remote reads on UI load, no background sync or
mutations, no token returned to the UI; unit tests prove field minimization,
validation and redirect refusal. CI typecheck, Vitest and SDK bundling pass.
The existing Paperclip installation is not modified.

## Sprint 3 — Durable, idempotent issue linking (planned)

Map (company, ServDesk instance, ticket) to exactly one Paperclip issue.
Use host issues API, retry/replay and durable checkpoints. Require a human
to enable sync; do not expose unchecked agent code execution.

## Sprint 4 — Supervised status suggestions (planned)

Submit close/reopen drafts to ServDesk's review queue with scope-specific
credentials. Preserve idempotency and display final approved/rejected/stale
status. No direct agent approval rights.

## Sprint 5 — Release, install and pilot handoff (planned)

Real isolated Paperclip-to-ServDesk end-to-end test, UI/permissions checks,
install/upgrade/rollback guide and known compatibility constraints. Tag
release only after verified plugin install; live rollout in Paperclip chat.
