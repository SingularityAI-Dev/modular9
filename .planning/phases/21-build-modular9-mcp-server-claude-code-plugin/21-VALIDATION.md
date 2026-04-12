---
phase: 21
slug: build-modular9-mcp-server-claude-code-plugin
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-04-12
---

# Phase 21 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | node --test (built-in, same as packages/mcp/) |
| **Config file** | packages/modular9-mcp/tests/ |
| **Quick run command** | `cd packages/modular9-mcp && node --test tests/` |
| **Full suite command** | `cd packages/modular9-mcp && npm test` |
| **Estimated runtime** | ~5 seconds |

---

## Sampling Rate

- **After every task commit:** Run `cd packages/modular9-mcp && node --test tests/`
- **After every plan wave:** Run `cd packages/modular9-mcp && npm test`
- **Before `/gsd-verify-work`:** Full suite must be green
- **Max feedback latency:** 10 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 21-01-01 | 01 | 1 | — | — | N/A | unit | `node -e "require('./packages/modular9-mcp/dist/index.js')"` | ❌ W0 | ⬜ pending |
| 21-02-01 | 02 | 1 | — | T-21-01 | API key hashed with sha256, never stored plain | integration | `cd packages/modular9-mcp && npm test` | ❌ W0 | ⬜ pending |
| 21-03-01 | 03 | 2 | — | — | N/A | manual | Verify slash commands appear in Claude Code | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `packages/modular9-mcp/tests/server.test.mjs` — MCP server creation and tool listing
- [ ] `packages/modular9-mcp/tests/` directory created
- [ ] Build script produces dist/index.js

*Existing infrastructure covers test runner (node --test).*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Slash commands visible in Claude Code | — | Requires running Claude Code session | Run `/mcp`, verify "modular9" shows with 8 tools |
| API key generation UI | — | Requires browser interaction | Navigate to /settings/api-keys, generate key, verify shown once |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 10s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
