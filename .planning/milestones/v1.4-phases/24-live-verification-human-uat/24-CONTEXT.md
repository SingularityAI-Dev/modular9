# Phase 24: Live Verification (Human UAT) - Context

**Gathered:** 2026-04-16
**Status:** Ready for planning

<domain>
## Phase Boundary

The three Phase 21 HUMAN-UAT items that require live prod and a real API key are closed end-to-end — the MCP-to-prod round trip (UAT-01), the settings UI flow (UAT-02), and dual-auth regression (UAT-03) all pass against the deployed environment at `https://vulpin-modular-nine.vercel.app`. Each verification is recorded with timestamp and observations in `24-HUMAN-UAT.md`.

This phase produces a HUMAN-UAT document, not executor-runnable plans. No code changes unless a regression is discovered.

</domain>

<decisions>
## Implementation Decisions

### Evidence format
- **D-01:** Structured checklist per UAT item — table with columns: Step | Expected | Actual | Pass/Fail | Timestamp. Human fills in "Actual" and "Pass/Fail" as they execute.
- **D-02:** Full runbook with pre-filled exact commands — curl commands, URLs to visit, Claude Code commands to run. Human executes and records results. Minimizes guesswork.

### Failure handling
- **D-03:** Log and triage policy. Record failure with evidence in HUMAN-UAT.md. Classify as "regression" (Phase 22/23 broke it) or "pre-existing" (was never working). Regressions block milestone; pre-existing gets a backlog entry.
- **D-04:** UAT items verified independently — can run across different sessions/days. Results accumulate in the same HUMAN-UAT.md file. No requirement for single-session consistency.

### UAT-03 dual-auth test coverage
- **D-05:** Core matrix: 3 routes (`/api/workflows`, `/api/executions`, `/api/plugins`) × 3 auth states (session cookie, valid Bearer, invalid Bearer) = 9 checks. Each check records expected vs actual HTTP status.
- **D-06:** All three API routes are "strict" — invalid Bearer must return 401, not fall through to session auth. This is the conservative reading of UAT-03.

### Pre-verification gate
- **D-07:** Explicit pre-flight gate at top of HUMAN-UAT.md with checkboxes that must all pass before proceeding: migration 0004 applied (`\d api_keys` confirms), Phase 22+23 deployed to prod, `CRON_SECRET` env var set, real API key created via `/settings/api-keys`.
- **D-08:** Verifier is the project owner (you). Runbook references your local setup and Claude Code session — not written for an unfamiliar team member.

### Claude's Discretion
- Exact curl command syntax and headers for each auth-state test in UAT-03
- Whether to use a table or sequential checklist layout within each UAT item section
- How to structure the pre-flight gate verification steps (single curl health check vs manual confirmation)
- Order of UAT items in the document (can optimize for dependency or complexity)

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Requirements
- `.planning/REQUIREMENTS.md` — UAT-01, UAT-02, UAT-03 full definitions
- `.planning/ROADMAP.md` §Phase 24 — Success criteria (4 items), autonomous: No, plans: TBD

### Prior phase context
- `.planning/phases/22-operational-foundation/22-CONTEXT.md` — D-01/D-02: OPS-01 migration gate pattern; D-06: `failureReason` column; evidence-paste approach
- `.planning/phases/23-connector-fixes-carryover-verification/23-CONTEXT.md` — D-07/D-08: verification check tasks pattern; inline fix policy for regressions

### Auth implementation
- `src/app/api/workflows/route.ts` — Dual auth (session + Bearer) on workflow CRUD
- `src/app/api/executions/route.ts` — Dual auth on execution endpoints
- `src/app/api/plugins/route.ts` — Dual auth on plugin list endpoint

### MCP + API keys
- `.claude/settings.json` — `MODULAR9_BASE_URL` = `https://vulpin-modular-nine.vercel.app`; MCP server config
- `packages/modular9-mcp/src/` — MCP server source (tools, transport)
- `src/app/settings/api-keys/` — API keys management UI (if exists)

### Migration evidence
- `drizzle/migrations/0004_elite_xorn.sql` — The migration that creates `api_keys` table (must exist in prod for UAT-01/02)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- **`.claude/settings.json` MCP config**: Already has `MODULAR9_BASE_URL` and API key env var configured — UAT-01 runbook can reference this directly.
- **Phase 22 migration evidence pattern**: `22-01-MIGRATION-EVIDENCE.md` shows how structured evidence was captured — can inform HUMAN-UAT.md format.

### Established Patterns
- Phase 22 used human-pasted CLI output as verification evidence (D-02).
- Phase 23 used check tasks with evidence (D-07) — pass/fail with grep or test output.
- All three API routes already have Bearer token auth implemented — UAT-03 validates they work in prod, not that the code exists.

### Integration Points
- **Prod deployment**: `https://vulpin-modular-nine.vercel.app` — all UAT items run against this URL.
- **Claude Code session**: UAT-01 requires `/modular9:list` in a fresh Claude Code session with the MCP server configured.
- **Browser session**: UAT-02 requires sign-in to the deployed app and navigating to `/settings/api-keys`.
- **curl or HTTP client**: UAT-03 requires sending requests with different auth states to three API endpoints.

</code_context>

<specifics>
## Specific Ideas

No specific requirements — open to standard approaches.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 24-live-verification-human-uat*
*Context gathered: 2026-04-16*
