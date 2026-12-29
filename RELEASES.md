# Releases

No tagged production release. Sprints 1–5B passed SDK build, unit,
real-loopback HTTP, official SDK harness and Node 24/26 Docker smoke checks.
A separately installed Paperclip host and genuine ServDesk end-to-end
browser workflow are still unverified.

Sprint 3 introduces explicit manual issue imports, but no production release; a concurrent-worker idempotency guarantee and isolated installation are pending.

Sprint 4 adds opt-in supervised status proposals and manual status queries. No isolated Paperclip–ServDesk installation or production release has been verified.

Sprint 5A adds real loopback HTTP integration tests and a disposable Docker Compose test job. Full isolated Paperclip host installation, release compatibility and LAN verification remain release blockers.

Sprint 5B adds official SDK test-harness coverage for worker lifecycle and action routing. This still does not validate live host installation or authorizes a tagged production release.

Isolated Mac Docker QA verified **native Paperclip host installation** and secret-schema rejection with a separate Django ServDesk health endpoint, plus host LAN HTTP 200. Authenticated protected-secret end-to-end, browser interaction and multi-worker uniqueness remain unverified. No release tag created (details in docs/ISOLATED_QA.md; #21).
