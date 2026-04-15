# Requirements: Modular9 v1.4 Connector Hardening

**Defined:** 2026-04-14
**Core Value:** Users can build sophisticated multi-agent AI workflows by wiring together specialist nodes on a visual canvas — each node is a complete AI agent with domain skills, commands, and tool connections — without touching code.

**Milestone intent:** Clear the production bug backlog before shipping new surface area. No new features. All requirements are bleeding issues or deferred verification from v1.3.

## v1.4 Requirements

### OPS — Operational Debt

- [ ] **OPS-01**: Migration `0004_elite_xorn.sql` is applied to production Postgres and the `api_keys` table with `api_keys_hashed_key_idx` exists in prod
- [ ] **OPS-02**: Orphan `running` rows in `execution_history` are reapable — a reaper transitions rows stuck in `running` past a configurable threshold into a terminal state (`failed` with reason `stale`)
- [ ] **OPS-03**: Sentinel userId `00000000-0000-0000-0000-000000000000` no longer appears in new `execution_history` or `workflows` rows; root cause is diagnosed and fixed at the insert site

### CONN — Connector & Error Attribution

- [ ] **CONN-01**: StoryForge connector outbound call returns 2xx for a valid request — the API key is read from the correct credential source and sent in the correct request header
- [ ] **CONN-02**: When a connector node fails (any reason: auth, network, 5xx), the execution error names the connector node, not the specialist node that fed into it — the `failedNodeId` / error attribution field in `execution_history` points at the connector

### UAT — Phase 21 Verification Debt

- [ ] **UAT-01**: `/modular9:list` end-to-end from a fresh Claude Code session returns a real workflow list from the deployed `MODULAR9_BASE_URL`, authenticated by a real API key
- [ ] **UAT-02**: `/settings/api-keys` UI flow verified — sign in, create key, confirm one-time plaintext display, copy, refresh (key not re-shown), revoke
- [ ] **UAT-03**: Dual-auth regression verified on `/api/workflows`, `/api/executions`, `/api/plugins` — session cookie works, Bearer token works, neither breaks the other, invalid Bearer fails closed on strict routes
- [ ] **UAT-04**: `packages/modular9-mcp/` builds cleanly in a fresh clone via `npm install && npm run build`, producing `dist/index.js` with shebang and 8 `modular9_*` tool registrations

### UI — Carryover Verification

- [ ] **UI-01**: Orphaned `selectedModel` auto-clear is verified — a node whose `selectedModel` is absent from `VALID_MODEL_VALUES` falls back to the user default on mount without manual intervention, in current codebase state
- [ ] **UI-02**: Composer bar z-index fix is verified — when a node settings panel is open, the composer bar is hidden; when deselected, it returns; no regression

## v1.5 (Deferred)

### PUB — @logic-md/mcp npm Publish (carryover from v1.3)

- **PUB-01**: Package published as `@logic-md/mcp` on npm with bin entry for npx execution
- **PUB-02**: README includes Claude Desktop mcpServers config example
- **PUB-03**: README includes Cursor and Windsurf config examples
- **PUB-04**: Templates copied from `packages/cli/templates/` via prepack script

## Out of Scope

| Feature | Reason |
|---------|--------|
| New MCP tools (Modular9 or logic-md) | v1.4 is a stability milestone — no new surface area |
| New plugins or plugin packs | Same — no new surface area |
| Workflow settings UI (`timeoutMinutes` per workflow) | Deferred, not blocking |
| Look-ahead filter model selection UI | Deferred, auto-picks cheapest BYOK works |
| Per-node timeout / global wall-clock timeout | Deferred |
| Content Editor example coverage expansion | Deferred, not blocking |
| Formal M9-* requirement definitions in REQUIREMENTS.md | Doc hygiene, deferred |
| npm publish of @modular9/mcp | Validate dogfooding in Claude Code first |
| Remote StreamableHTTP deployment of @modular9/mcp | stdio is sufficient |

## Traceability

Which phases cover which requirements.

| Requirement | Phase | Status |
|-------------|-------|--------|
| OPS-01 | Phase 22 | Pending |
| OPS-02 | Phase 22 | Pending |
| OPS-03 | Phase 22 | Pending |
| CONN-01 | Phase 23 | Pending |
| CONN-02 | Phase 23 | Pending |
| UAT-04 | Phase 23 | Pending |
| UI-01 | Phase 23 | Pending |
| UI-02 | Phase 23 | Pending |
| UAT-01 | Phase 24 | Pending |
| UAT-02 | Phase 24 | Pending |
| UAT-03 | Phase 24 | Pending |

**Coverage:**
- v1.4 requirements: 11 total
- Mapped to phases: 11 ✓
- Unmapped: 0

**Phase grouping rationale:**
- **Phase 22 (OPS)** sequences first because OPS-01 (migration apply) unblocks UAT-01/02/03 which need the `api_keys` table live in prod. OPS-02 (reaper) and OPS-03 (sentinel diagnosis) are grouped in the same operational-debt bucket.
- **Phase 23 (CONN + UI + UAT-04)** bundles autonomous code-level fixes and developer-machine verifications. CONN-02 (error attribution) sequenced here because it makes UAT debugging easier in Phase 24 and because it is adjacent to CONN-01 (connector work). UAT-04 (clean-room build) is grouped here since it is a developer-machine verification, not a live-env one.
- **Phase 24 (UAT-01/02/03)** isolates the three HUMAN-UAT items that require the live deployed app + a real API key + a real Claude Code session. Cannot start until Phase 22 OPS-01 is applied to prod.

---
*Requirements defined: 2026-04-14*
*Last updated: 2026-04-14 after v1.4 roadmap defined — traceability populated*
