# Phase 22: Operational Foundation - Context

**Gathered:** 2026-04-15
**Status:** Ready for planning

<domain>
## Phase Boundary

Production Postgres and `execution_history` are in a known-good state: migration `0004_elite_xorn.sql` is applied to prod, a reaper transitions stuck `running` rows into `failed` with a traceable reason, and the `GUEST_USER_ID` sentinel (`00000000-0000-0000-0000-000000000000`) no longer leaks into new `execution_history` / `workflows` rows written from production.

Covers OPS-01, OPS-02, OPS-03. No new product surface area. Connector bug fixes, error attribution, and live UAT belong to Phases 23 and 24.

</domain>

<decisions>
## Implementation Decisions

### OPS-01 — Migration apply mechanism
- **D-01:** Plan 01 is `autonomous: false`. It contains the exact psql / drizzle command the human runs against prod `DATABASE_URL`. No new code ships to apply the migration.
- **D-02:** Verification is a human paste of `\d api_keys` output showing the table and `api_keys_hashed_key_idx` into the plan summary. No diagnostic route.

### OPS-02 — Reaper design
- **D-03:** Trigger: Vercel Cron hitting a new `/api/cron/reap-stale` route. Secured by `CRON_SECRET` header check. Configured via `vercel.json` (or `vercel.ts`) crons entry.
- **D-04:** Default staleness threshold is 15 minutes, overridable by `REAPER_STALE_MINUTES` env var. Rationale: Claude agent loops can legitimately take 5–10 minutes; 15 gives headroom without letting zombies linger.
- **D-05:** Scope is narrow — only rows where `status = 'running'` AND `startedAt` (or equivalent) is older than the threshold. Pending rows are out of scope for this phase.
- **D-06:** Reaper writes `status = 'failed'` and records the reason in a new nullable `failureReason` text column on `execution_history`. Requires new migration `0005_*` adding the column. Reaper sets `failureReason = 'stale'`.

### OPS-03 — Sentinel userId policy
- **D-07:** Root-cause fix: `getSessionUserId()` in `src/lib/auth.ts` throws / returns a 401 signal when `NODE_ENV === 'production'` and no session exists. Demo/guest fallback is preserved for local dev only.
- **D-08:** Call sites that currently use `getSessionUserId()` to write into `execution_history` / `workflows` (`src/app/api/executions/route.ts`, `src/app/api/chat/route.ts`, `src/app/api/triggers/webhook/[webhookId]/route.ts` via trigger.userId) must surface the unauthenticated signal as a 401 HTTP response, not insert a row with the sentinel.
- **D-09:** Phase produces `.planning/phases/22-operational-foundation/22-OPS-03-DIAGNOSIS.md` — a short audit writeup enumerating every call site that could reach the fallback, the prod access pattern that triggered the leak, and the fix applied. Satisfies ROADMAP success criterion #4.
- **D-10:** Proof of fix: an insert-path runtime assertion rejects `userId === GUEST_USER_ID` in production, a unit test exercises the assertion, and a one-shot SQL check (`SELECT count(*) FROM execution_history WHERE "userId" = '00000000-...' AND "createdAt" > $deploy_ts`) is run post-deploy and pasted into the plan summary.

### Orphan backfill scope
- **D-11:** Forward-only policy. The reaper's first production run will sweep currently-`running` orphans older than the threshold (natural side effect of D-03/D-04/D-05). Historical sentinel-userId rows are left untouched — retrospective data, not worth surgery; audit trail preserved.

### Claude's Discretion
- Exact schema name / type detail for the `failureReason` column (text vs enum), and whether it co-migrates with any related attribution work — planner decides after reading `src/lib/db/schema.ts`.
- Exact error shape returned from `getSessionUserId()` in the fail-closed path (throw custom error vs return a tagged union) — planner decides based on existing call-site ergonomics.
- Whether to structure the reaper as one route + one shared helper, or split into route + service module — planner decides based on testability needs.
- Exact cron cadence within 1–5 minute range (threshold of 15 min means cadence doesn't have to be tight).

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project / milestone
- `.planning/PROJECT.md` — v1.4 stability-only principle, no new surface area
- `.planning/REQUIREMENTS.md` — OPS-01, OPS-02, OPS-03 full definitions
- `.planning/ROADMAP.md` §Phase 22 — Success criteria (4 items) and autonomous split
- `.planning/RETROSPECTIVE.md` — v1.3 lessons: clean working tree, worktree cwd leak, don't install deps in executor worktrees
- `.planning/HANDOFF.json` — Human-action gate guidance for OPS-01

### Migration + schema
- `drizzle/migrations/0004_elite_xorn.sql` — The migration that must be applied to prod (creates `api_keys` + `api_keys_hashed_key_idx`)
- `drizzle/migrations/meta/0004_snapshot.json` — Drizzle meta snapshot for migration 0004
- `src/lib/db/schema.ts` — `execution_history` schema (line ~145 defines `status` enum) — new `failureReason` column lands here

### Sentinel userId source
- `src/lib/auth.ts` §19, §29 — `GUEST_USER_ID` constant and `getSessionUserId()` fallback path
- `src/app/api/executions/route.ts` §102 — `execution_history` insert using `userId` from getSessionUserId
- `src/app/api/chat/route.ts` §98 — `execution_history` insert using `userId` from getSessionUserId
- `src/app/api/triggers/webhook/[webhookId]/route.ts` §103 — `execution_history` insert using `trigger.userId`

### Reaper / cron infra
- `src/lib/triggers/cron.ts` — Existing user-defined trigger cron logic (NOT the reaper — reference for patterns only)
- `src/lib/triggers/cron-presets.ts` — Existing cron preset helpers (reference only)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- **Drizzle + `db` client** (`src/lib/db`): standard insert/update path — reaper reuses this.
- **`getSessionUserId()`** (`src/lib/auth.ts`): the single choke point the OPS-03 fix modifies. All prod callers converge here.
- **Existing cron primitives** (`src/lib/triggers/cron.ts`): user-trigger cron logic — reaper does NOT reuse this, but naming/patterns may inform `/api/cron/reap-stale`.

### Established Patterns
- Execution writes gate on `userId` already (`eq(workflows.userId, userId)` for IDOR protection in executions route) — fail-closed sentinel check fits this idiom.
- Drizzle migrations use sequential numeric prefixes. Next migration will be `0005_*`.
- No `src/app/api/cron/` directory today — creating it is net-new. No `vercel.json` or `vercel.ts` today — creating one is net-new.

### Integration Points
- **New migration 0005** adds `failureReason TEXT NULL` to `execution_history`. Must be applied before the reaper ships (dev + prod).
- **New `/api/cron/reap-stale/route.ts`** — Node runtime, GET handler, `CRON_SECRET` header auth, DB update.
- **New `vercel.json` (or `vercel.ts`)** — adds crons entry pointing at the reap route.
- **`src/lib/auth.ts` edit** — `getSessionUserId()` branches on `NODE_ENV`.
- **Three insert-site edits** — each `execution_history` insert must assert non-sentinel userId (or rely on a shared helper that does).

</code_context>

<specifics>
## Specific Ideas

- "Plan 01 is the human-action gate — mark that plan `autonomous:false` and provide the psql command inline so the user can execute it." (from HANDOFF.json `context_notes`)
- Fail-closed in prod, permissive in dev — do NOT kill the guest fallback everywhere, just block it from landing in `execution_history` / `workflows` in production.
- Audit writeup is a named file (`22-OPS-03-DIAGNOSIS.md`) so it's discoverable, not buried in the summary.

</specifics>

<deferred>
## Deferred Ideas

- Rewriting / deleting historical sentinel-userId rows — forward-only policy (D-11). Not adding to backlog; the rows are retrospective data and the cost of surgery outweighs the value.
- Generic `/api/health/migration` diagnostic route — dropped in favor of human `\d api_keys` paste. Could revisit if future phases add more migrations requiring programmatic verification.
- DB-level CHECK constraint blocking sentinel userId — considered, rejected in favor of runtime assertion (D-10). Revisit if the assertion ever proves insufficient.
- Reaping `pending` rows that never got worker acknowledgment — out of scope for OPS-02 wording. Could be its own follow-up if orphan pending rows become a problem.
- `vercel.ts` vs `vercel.json` for cron config — planner's call based on what's simpler for a single-cron addition.

</deferred>

---

*Phase: 22-operational-foundation*
*Context gathered: 2026-04-15*
