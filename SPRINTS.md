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

## Sprint 4 — Human-reviewed ticket proposals (merged, PR #13)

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

## Sprint 5A — Real HTTP synthetic integration and Docker smoke (merged, PR #14)

Use an ephemeral localhost HTTP server implementing the documented ServDesk
integration.v1 health, authenticated ticket list, proposal POST, and proposal
status GET. Exercise the plugin's actual HTTP adapter against the server:
health check, ticket preview, company-scoped issue creation, retry, proposal
submission, ServDesk-side simulated human review, and status reconciliation.
Test invalid credentials and cross-company isolation. No real customer
records or external networking. Add Docker Compose as a disposable one-shot
Node 24 test environment and execute it in GitHub Actions.

Acceptance: Node 24+26 typecheck/Vitest/plugin build and Docker smoke pass.
Keep clear distinction between synthetic HTTP fixture and a full deployed
Paperclip/ServDesk workflow; no production install or release is asserted.

## Sprint 5B — Official SDK action contract tests (merged, PR #16)

Verify the actual plugin worker's registered actions using the official
`@paperclipai/plugin-sdk` `createTestHarness`, not merely a homegrown
issue-store stub. Drive opt-in test connection, ticket preview, issue import,
idempotent retry, scope-specific proposal and read-only status query through
the SDK's action dispatcher. Verify manifest permissions, persisted issue
origin metadata, secret omission from logs and no direct approvals.
Test fail-closed behavior when no protected credential ref is configured.

Acceptance: Node24 + Node26 Vitest/typecheck/plugin build and disposable
Docker Compose CI pass with the new harness test. This proves SDK surface
compatibility with the pinned test package but not a real installed Paperclip
server or browser UI.

## Sprint 5C — Isolated real host installation and secure config (partially verified)

**Verified on a separate Mac Docker test stack:** actual Paperclip
`cc2eb016` host loaded the compiled native plugin and reported `ready`;
actual host manifest and UI contributions reflected fixes #20 and #22.
The isolated host rejected an invalid/plain credential config with HTTP 400.
A separately built Django ServDesk test instance exposed
`integration.v1` health over Docker networking and private LAN. Both QA
URLs responded HTTP 200 from the host LAN address. The original Paperclip
installation remained untouched. Details: [docs/ISOLATED_QA.md](docs/ISOLATED_QA.md).

**Not yet verified:** a real saved Paperclip protected secret resolving into
an authenticated Django ticket read, complete live issue import/proposal/
staff approval readback, browser E2E, cross-device LAN accessibility,
single-worker deployment enforcement, and rollback after an actual
credentialed session. Tracked in #21. Do not claim production readiness.

## Sprint 5D — Authenticated end-to-end workflow and release (planned)

Start a disposable Paperclip host compatible with the pinned SDK and a
disposable ServDesk Django instance. Verify native plugin installation,
settings/secret setup, browser-visible workflow, duplicate recovery,
human approval round trip, rollback and LAN reachability. Then publish an
installable release with compatibility matrix and known limitations. The
user will activate it separately in the existing Paperclip chat after
these gates pass.
