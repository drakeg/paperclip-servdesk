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

## Sprint 2 — Read-only Ticket Preview (complete, PR #3)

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

## Sprint 3 — Explicit ticket-to-issue linking (merged, PR #12)

Implement an **operator-triggered** action in the ticket preview to import a
selected ServDesk ticket into the active Paperclip company using the SDK
issues API. Every issue has a stable source originKind/originId based on
(company, normalized ServDesk installation URL, ticket ID). Store the
issue ID in company-scoped Paperclip state; reconcile a lost cache from
the issue origin query, including after a worker restart or failed state write.
Reject multiple matching origins for manual intervention; reject unexpected
ServDesk JSON, mismatched ticket IDs and malformed credentials. Do not
write back to ServDesk, start background polling, auto-assign agents or
execute ticket text.

Acceptance: typecheck, tests for retry, company/instance isolation,
duplicate clicks, crash recovery, bad remote payload, no private field
leakage, and SDK worker/bundle build. Important concurrency limitation:
the SDK offers a non-atomic check-then-create issue API. The action
serializes within one worker but **does not promise exactly-once behavior
across multiple worker processes**; multi-worker automation remains blocked
until atomic host idempotency is available and tested. This Sprint is a
manual pilot-only link, not production sync.

## Sprint 4 — Human-reviewed ticket proposals (in review)

Add a manual proposal form alongside tickets already imported to Paperclip.
Workers verify the Paperclip issue's company-scoped ServDesk origin before
posting a close/reopen suggestion to ServDesk's `integration.v1` proposals
API. A ServDesk credential must separately hold `can_propose` and
`issues.add_integrationproposal`. The plugin cannot approve proposals or
alter ticket status. The request ID is deterministic from company, instance,
linked issue, ticket, action, reason and an explicit draft revision. Repeating
the same draft reuses the ServDesk proposal; incrementing the revision starts
a fresh human-review proposal. Display pending/approved/rejected/stale status
from a scoped read-only GET.

Acceptance: tests cover schema validation, idempotency, revisions, wrong
company/issue origin, invalid and absent permissions, and GET-only status
queries; CI typecheck/Vitest/build pass on Node 24 and 26. No automatic
proposal, background sync, or AI writeback. The ServDesk reviewer continues
to have the only authority to change the ticket. Isolated multi-app test and
release remain planned.

## Sprint 5 — Release, install and pilot handoff (planned)

Real isolated Paperclip-to-ServDesk end-to-end test, UI/permissions checks,
install/upgrade/rollback guide and known compatibility constraints. Tag
release only after verified plugin install; live rollout in Paperclip chat.
