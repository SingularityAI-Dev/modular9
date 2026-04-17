# Roadmap: Modular9

## Milestones

- ✅ **v1.0 Core Platform** — Phases 1-6 (shipped 2026-03-01)
- ✅ **M2 AI Orchestration & UI** — Phase 7 + ad-hoc (shipped 2026-03-31)
- ✅ **v1.1 Logic-MD Reasoning Middleware** — Phases 8-11 (shipped 2026-04-03)
- ✅ **v1.2 CLI Extension — Developer Experience** — Phases 12-16 (shipped 2026-04-04)
- ✅ **v1.3 MCP Server** — Phases 17, 18, 19, 21 (shipped 2026-04-14; Phase 20 deferred to v1.5)
- 🚧 **v1.4 Connector Hardening** — Phases 22-24 (in progress)

## Phases

<details>
<summary>✅ v1.0 Core Platform (Phases 1-6) — SHIPPED 2026-03-01</summary>

- [x] **Phase 1: Foundation** — Auth, encrypted BYOK storage, data layer
- [x] **Phase 2: Canvas, Plugin System, Workflow Manager**
- [x] **Phase 3: Execution Engine, LLM Gateway, Triggers**
- [x] **Phase 4: AI Look-Ahead System**
- [x] **Phase 5: Docker Self-Host Packaging**
- [x] **Phase 6: Launch Hardening and Validation**

</details>

<details>
<summary>✅ M2 AI Orchestration & UI (Phase 7 + ad-hoc) — SHIPPED 2026-03-31</summary>

- [x] **Phase 7: AI Orchestration** — AI chat workflow building, NIM routing, visual trigger nodes
- [x] Post-M1 ad-hoc: 120+ plugins across 11 packs, Knowledge Base RAG, Composer, 20 connectors, 17 templates

</details>

<details>
<summary>✅ v1.1 Logic-MD Reasoning Middleware (Phases 8-11) — SHIPPED 2026-04-03</summary>

- [x] **Phase 8: Plugin SDK + Middleware Engine Core**
- [x] **Phase 9: Contract Validation + Quality Gates + Circuit Breaker**
- [x] **Phase 10: Visual LOGIC.md Editor**
- [x] **Phase 11: Execution Trace (SSE)**

</details>

<details>
<summary>✅ v1.2 CLI Extension (Phases 12-16) — SHIPPED 2026-04-04</summary>

- [x] **Phase 12: Package Scaffold + Validate/Lint Commands**
- [x] **Phase 13: Compile, Format, Init + 12 Templates**
- [x] **Phase 14: Test Command (DAG Simulation)**
- [x] **Phase 15: Watch Mode + Semantic Diff**
- [x] **Phase 16: Shell Completion + Packaging**

</details>

<details>
<summary>✅ v1.3 MCP Server (Phases 17-19, 21) — SHIPPED 2026-04-14</summary>

- [x] **Phase 17: @logic-md/mcp Scaffold + Server Skeleton** (2026-04-04)
- [x] **Phase 18: Path Security + Read-Only Tools + Resources** (2026-04-04)
- [x] **Phase 19: Compile Pipeline + Init Tool** (2026-04-05)
- [ ] **Phase 20: @logic-md/mcp npm publish** — DEFERRED to v1.5 (PUB-01..04)
- [x] **Phase 21: Modular9 MCP + Claude Code Plugin** (2026-04-14)

**Known gap:** Phase 20 npm publish pending. `@logic-md/mcp` works locally but is not on npm.

</details>

### v1.4 Connector Hardening (Phases 22-24)

**Milestone Goal:** Clear the production bug backlog before shipping new surface area — apply the deferred migration, fix known connector/attribution/data-integrity bugs, close Phase 21 UAT debt, verify carryover UI fixes still hold. No new features.

- [x] **Phase 22: Operational Foundation** — Apply migration 0004 to prod, reap orphan `running` rows, eliminate sentinel userId (completed 2026-04-15)
- [x] **Phase 23: Connector Fixes + Carryover Verification** — StoryForge auth, error attribution, clean-room MCP build, UI regression re-verification (completed 2026-04-16)
- [x] **Phase 24: Live Verification (Human UAT)** — Close Phase 21 HUMAN-UAT items against live prod (completed 2026-04-17)

## Phase Details

### Phase 22: Operational Foundation
**Goal**: Production database and execution_history are in a known-good state — the deferred migration is applied, stuck runs get reaped, and sentinel userIds stop leaking into new rows.
**Depends on**: Phase 21 (v1.3 shipped the migration file but never applied it)
**Requirements**: OPS-01, OPS-02, OPS-03
**Success Criteria** (what must be TRUE):
  1. `api_keys` table with `api_keys_hashed_key_idx` exists in production Postgres (OPS-01) — verifiable via `\d api_keys` in prod psql or a one-shot diagnostic route
  2. A reaper job transitions `execution_history` rows stuck in `running` past a configurable staleness threshold into `failed` with `reason: stale` — no manual SQL required to unblock (OPS-02)
  3. New `execution_history` and `workflows` rows written after this phase never contain `userId = 00000000-0000-0000-0000-000000000000` — root cause is patched at the insert site, not masked downstream (OPS-03)
  4. The sentinel-userId diagnosis is captured as a short writeup in the phase summary so the fix is auditable
**Plans**: 3 plans
- [x] 22-01-PLAN.md — Apply migration 0004 to production Postgres (OPS-01, autonomous:false)
- [x] 22-02-PLAN.md — Stale-run reaper: migration 0005 + /api/cron/reap-stale + vercel cron (OPS-02)
- [x] 22-03-PLAN.md — Harden getSessionUserId + fix three insert sites + diagnosis writeup (OPS-03)
**Autonomous**: Partial — OPS-01 (applying migration to prod) requires human execution against production Postgres. OPS-02 and OPS-03 are autonomous code/diagnostic work.

### Phase 23: Connector Fixes + Carryover Verification
**Goal**: The known connector bugs are fixed, error attribution points at the right node, and the carryover UI/build verifications from v1.3 pass against the current codebase.
**Depends on**: Phase 22 (error-attribution work is easier to verify once reaper and sentinel userId are clean; UAT-04 clean-room build does not strictly depend on Phase 22 but is grouped for milestone coherence)
**Requirements**: CONN-01, CONN-02, UAT-04, UI-01, UI-02
**Success Criteria** (what must be TRUE):
  1. A test StoryForge connector invocation with a valid API key returns 2xx — the credential is read from the correct source and sent in the correct header (CONN-01)
  2. When a connector node fails (auth, network, 5xx), `execution_history.failedNodeId` (or equivalent attribution field) points at the connector node, not the specialist that fed into it — verified with a deliberately broken connector run (CONN-02)
  3. A fresh clone of `packages/modular9-mcp/` runs `npm install && npm run build` cleanly and produces `dist/index.js` with a shebang and 8 `modular9_*` tool registrations (UAT-04)
  4. A node whose `selectedModel` is absent from `VALID_MODEL_VALUES` falls back to the user default on mount without manual intervention — verified in current codebase state (UI-01)
  5. Opening a node settings panel hides the composer bar; deselecting restores it — no regression (UI-02)
**Plans**: 3 plans
- [x] 23-01-PLAN.md — StoryForge connector auth diagnosis + fix (CONN-01)
- [x] 23-02-PLAN.md — Error attribution: migration 0006 + failed_node_id in both executors (CONN-02)
- [x] 23-03-PLAN.md — Clean-room MCP build + orphan model auto-clear + composer bar verification (UAT-04, UI-01, UI-02)
**Autonomous**: Yes — all items are code-level fixes or developer-machine verifications; no prod access required.
**UI hint**: yes

### Phase 24: Live Verification (Human UAT)
**Goal**: The three Phase 21 HUMAN-UAT items that require live prod and a real API key are closed end-to-end — the MCP-to-prod round trip, the settings UI flow, and dual-auth regression all pass against the deployed environment.
**Depends on**: Phase 22 (OPS-01 must be applied — UAT-01/02/03 all require the `api_keys` table to exist in prod) and Phase 23 (if Phase 23 shifts auth-related code, UAT-03 validates it still works)
**Requirements**: UAT-01, UAT-02, UAT-03
**Success Criteria** (what must be TRUE):
  1. From a fresh Claude Code session, `/modular9:list` returns a real workflow list from the deployed `MODULAR9_BASE_URL` authenticated by a real API key — no mocks, no local overrides (UAT-01)
  2. `/settings/api-keys` UI flow is verified end-to-end on the deployed app: sign in → create key → one-time plaintext display → copy → refresh (key no longer shown plaintext) → revoke (UAT-02)
  3. Dual-auth regression is verified on `/api/workflows`, `/api/executions`, `/api/plugins` — session cookie works, Bearer token works, they do not break each other, invalid Bearer fails closed on strict routes (UAT-03)
  4. Each verification is recorded with a timestamp and the verifier's observations in `.planning/phases/24-.../24-HUMAN-UAT.md` (or equivalent) so the evidence outlives the session
**Plans**: 1 plan
Plans:
- [x] 24-01-PLAN.md — Human UAT: MCP round trip (UAT-01), API keys UI flow (UAT-02), dual-auth regression (UAT-03)
**Autonomous**: No — all three require a live browser session, a real deployed app, and a real API key. Planner should structure this as a HUMAN-UAT document, not an executor-runnable plan.
**UI hint**: yes

### Phase 24.1: Fix API Route Auth Enforcement (INSERTED)
**Goal**: All API routes under `src/app/api/` reject unauthenticated and invalid-Bearer requests in production, returning HTTP 401. The `/api/workflows` route's missing `UnauthenticatedError` catch is fixed, all routes are audited for the same gap, and the auth pattern is consolidated into shared helpers.
**Depends on:** Phase 24 (UAT failures discovered the bug)
**Requirements**: D-01 through D-09 (captured in CONTEXT.md — inserted phase, no formal requirement IDs)
**Success Criteria** (what must be TRUE):
  1. Shared `resolveAuthenticatedUserId()` and `resolveSessionUserId()` helpers exist in `src/lib/api-key-auth.ts`
  2. All auth-required routes use the shared helpers — no inline `resolveApiKeyUserId ?? getSessionUserId` without try/catch remains
  3. `/api/workflows` returns 401 for unauthenticated requests on Vercel prod
  4. `/api/plugins` returns 401 for invalid Bearer on Vercel prod, 200 for no-auth (public)
  5. `/api/connectors/test` is auth-gated (was completely unprotected)
  6. Human verifier confirms UAT-03 checks pass on live deployment
**Plans**: 3 plans
Plans:
- [x] 24.1-01-PLAN.md — Diagnose deployment status + create shared auth helpers (D-01..D-07)
- [x] 24.1-02-PLAN.md — Apply shared helpers to all 14 buggy route files (D-04, D-05, D-07, D-08)
- [x] 24.1-03-PLAN.md — Deploy to Vercel prod + human verification checkpoint (D-09)
**Autonomous**: Partial — Plans 01 and 02 are autonomous; Plan 03 has a human-verify checkpoint.

## Progress

**Execution Order:**
Phases execute in numeric order: 22 -> 23 -> 24. Phase 24 is blocked on Phase 22 (OPS-01 must be applied to prod before UAT-01/02/03 can succeed). Phase 24.1 inserted after Phase 24 UAT failures.

| Phase | Milestone | Plans | Status | Completed |
|-------|-----------|-------|--------|-----------|
| 1-6 | v1.0 | 31/31 | Complete | 2026-02-26 -> 2026-03-01 |
| 7 | M2 | 1/1 | Complete | 2026-03-04 |
| 8-11 | v1.1 | 9/9 | Complete | 2026-04-02 -> 2026-04-03 |
| 12-16 | v1.2 | 13/13 | Complete | 2026-04-03 -> 2026-04-04 |
| 17 | v1.3 | 2/2 | Complete | 2026-04-04 |
| 18 | v1.3 | 3/3 | Complete | 2026-04-04 |
| 19 | v1.3 | 3/3 | Complete | 2026-04-05 |
| 20 | v1.3 | 0/0 | Deferred (-> v1.5) | -- |
| 21 | v1.3 | 5/5 | Complete | 2026-04-14 |
| 22 | v1.4 | 3/3 | Complete    | 2026-04-16 |
| 23 | v1.4 | 3/3 | Complete    | 2026-04-16 |
| 24 | v1.4 | 1/1 | Complete    | 2026-04-17 |
| 24.1 | v1.4 | 3/3 | Complete    | 2026-04-17 |

---
*Last updated: 2026-04-17 after Phase 24.1 plans created*
