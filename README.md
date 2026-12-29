# ServDesk Connector for Paperclip

[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white)](package.json) [![Node.js](https://img.shields.io/badge/Node.js-%3E%3D24.11-339933?logo=nodedotjs&logoColor=white)](package.json) [![Paperclip SDK](https://img.shields.io/badge/Paperclip_SDK-2026.1221.0-555555)](package.json) [![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)](package.json)

[![Plugin CI](https://github.com/drakeg/paperclip-servdesk/actions/workflows/ci.yml/badge.svg)](https://github.com/drakeg/paperclip-servdesk/actions/workflows/ci.yml) [![License](https://img.shields.io/github/license/drakeg/paperclip-servdesk)](LICENSE) [![Issues](https://img.shields.io/github/issues/drakeg/paperclip-servdesk)](https://github.com/drakeg/paperclip-servdesk/issues) [![Pull requests](https://img.shields.io/github/issues-pr/drakeg/paperclip-servdesk)](https://github.com/drakeg/paperclip-servdesk/pulls)

Independent, self-hostable Paperclip plugin integrating [ServDesk](https://github.com/drakeg/tickets) support tickets with AI-agent workflows and human review.

**Development status:** Manual connection diagnostics, ticket preview and manual ticket-to-issue linking are implemented as opt-in actions; automatic sync and direct writeback remain unimplemented; manually submitted close/reopen suggestions require ServDesk human approval. Early integration MVP. No production release, live installation, or customer pilot is claimed. The user will install the verified release into the existing Paperclip instance from the dedicated Paperclip chat.

## Test the connector locally

```bash
pnpm install --no-frozen-lockfile
pnpm check
docker compose run --rm plugin-integration-tests
```

CI runs TypeScript, Vitest, SDK build and the isolated Docker Compose synthetic
HTTP test on **both Node 24 and Node 26**. The official SDK test harness
also verifies the actual worker action registrations. These tests never
connect to your running Paperclip or ServDesk installations.

**Release gate:** full plugin installation and browser workflows against
an isolated real Paperclip host plus ServDesk, atomic multi-worker import
idempotency or a verified single-worker pilot restriction, rollback testing,
and private-LAN connectivity verification are still outstanding.

Read [SPRINTS.md](SPRINTS.md), [BACKLOG.md](BACKLOG.md), [AGENTS.md](AGENTS.md), and the [isolated host QA runbook](docs/ISOLATED_QA.md) for compatibility, current verified tests, release blockers and local installation safety.

This plugin is an independent package. It does not bundle or modify Paperclip, Workstead, Tickets or Hindsight. Maintained by Mad Mallard Solutions.
