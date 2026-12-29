# Prioritized backlog

| ID | Priority | Outcome | State |
|---|---|---|---|
| PCL-001 | P1 | Confirm SDK and installed Paperclip compatibility | Current |
| PCL-003 | P1 | Secure native Paperclip manifest, worker, settings and connection test | Merged (#1); isolated install pending |
| PCL-004 | P1 | Read-only ticket preview, durable linking and idempotent replay | Manual preview (#3) and manual company-scoped linking (#12) merged; distributed exactly-once/replay safety still outstanding |
| PCL-005 | P1 | Human-reviewed suggestions and writeback status | Manual supervised proposal submit/status merged (#13); isolated real-host test pending |
| PCL-006 | P1 | Isolated round-trip validation, release and install/rollback handoff | Synthetic HTTP and Docker smoke merged (#14); official SDK harness (#16), actual isolated host install and secret schema fixes (#20, #22) verified; authenticated Django round trip/browser/rollback and release still pending (#21) |

Commercial hypothesis: SMB IT teams and MSPs gain value from AI-assisted,
human-supervised service desk routing. A community plugin remains free.
Managed/support pricing and customer demand are not validated.
