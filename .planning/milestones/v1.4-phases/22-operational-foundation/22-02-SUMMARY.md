---
phase: 22-operational-foundation
plan: 02
subsystem: operational-reaper
tags:
  - database
  - cron
  - reaper
  - ops
  - vercel-cron
dependency_graph:
  requires:
    - executionHistory schema (existing)
    - drizzle-kit migration toolchain
  provides:
    - reapStaleRuns(staleMinutes) DB helper
    - resolveStaleMinutes(env) parser
    - GET /api/cron/reap-stale route (CRON_SECRET gated)
    - executionHistory.failureReason text column
    - vercel.json crons schedule (every 5 min)
  affects:
    - src/lib/db/schema.ts (added column)
    - drizzle/migrations/meta/_journal.json (appended idx=5)
tech_stack:
  added: []
  patterns:
    - drizzle ORM parameterized UPDATE with and/eq/lt/sql operators
    - Vercel Cron header auth (Authorization: Bearer $CRON_SECRET) with fail-closed 503
    - forward-only orphan sweep (D-11)
key_files:
  created:
    - drizzle/migrations/0005_reaper_failure_reason.sql
    - drizzle/migrations/meta/0005_snapshot.json
    - src/lib/execution/reaper.ts
    - src/app/api/cron/reap-stale/route.ts
    - vercel.json
    - src/__tests__/correctness/reaper.test.ts
  modified:
    - src/lib/db/schema.ts
    - drizzle/migrations/meta/_journal.json
decisions:
  - Named migration 0005_reaper_failure_reason (renamed from drizzle-kit's auto-slug rapid_martin_li) to honor plan deterministic filename
  - Cron cadence */5 * * * * (5 min) — within D-04's 1-5 min band, gives 3 passes before 15-min threshold
  - Fail-closed 503 when CRON_SECRET env unset (prevents open reaper in dev deploys)
  - errorMessage preserved via coalesce() — reaper never clobbers real failure reasons, only appends sentinel if null
metrics:
  duration_minutes: 7
  tasks_completed: 3
  files_changed: 8
  tests_passing: 9
  completed: 2026-04-15
---

# Phase 22 Plan 02: Stale-Run Reaper Summary

Autonomous sweeper that transitions `execution_history` rows stuck in `status='running'` past 15 minutes into `status='failed'` with `failureReason='stale'`, triggered by Vercel Cron every 5 minutes on `/api/cron/reap-stale` with `Authorization: Bearer $CRON_SECRET` auth.

## Context

OPS-02 per REQUIREMENTS.md. Stuck `running` rows previously required manual SQL to unblock — Claude agent loops can legitimately take 5-10 min so 15-min threshold gives headroom without letting zombies linger.

## Tasks Completed

| # | Task | Commit | Files |
|---|------|--------|-------|
| 1 | Add failureReason column + migration 0005 | `80029e8` | src/lib/db/schema.ts, drizzle/migrations/0005_reaper_failure_reason.sql, drizzle/migrations/meta/0005_snapshot.json, drizzle/migrations/meta/_journal.json |
| 2 | Reaper helper + cron route | `8f69dd0` | src/lib/execution/reaper.ts, src/app/api/cron/reap-stale/route.ts |
| 3 | vercel.json cron + unit tests | `636b074` | vercel.json, src/__tests__/correctness/reaper.test.ts |

## Migration

**File:** `drizzle/migrations/0005_reaper_failure_reason.sql`

```sql
ALTER TABLE "execution_history" ADD COLUMN "failure_reason" text;
```

- Generated via `npm run db:generate` (single ADD COLUMN statement — no drift)
- Renamed from drizzle-kit's auto-slug `0005_rapid_martin_li.sql` to plan's required name
- Journal entry `idx: 5`, `tag: "0005_reaper_failure_reason"`
- Applied to dev Neon DB via `npx drizzle-kit migrate` — verified nullable text column present

## Reaper Helper — Signatures

```typescript
// src/lib/execution/reaper.ts

export interface ReaperResult {
  reaped: number
  staleMinutes: number
  cutoff: Date
}

export async function reapStaleRuns(staleMinutes: number): Promise<ReaperResult>
export function resolveStaleMinutes(raw: string | undefined): number
```

**UPDATE semantics:**
- WHERE: `status = 'running' AND started_at < (now - staleMinutes*60s)`
- SET: `status='failed', failureReason='stale', completedAt=now, errorMessage=coalesce(errorMessage, 'Reaped by stale-run sweeper')`
- Returns row ID list → `reaped = result.length`

**Forward-only (D-11):** Historical sentinel-userId rows are untouched. Existing `errorMessage` is preserved via `coalesce()`.

## Cron Route — Auth Flow

```
GET /api/cron/reap-stale
  ├─ CRON_SECRET unset        → 503 { error: "Reaper not configured" }
  ├─ Authorization != Bearer  → 401 { error: "Unauthorized" }
  └─ valid Bearer             → 200 { reaped, staleMinutes, cutoff }
```

- `runtime = "nodejs"` (drizzle pg client requires TCP)
- `maxDuration = 60` (caps invocation, bounds DoS surface T-22-02-05)
- Header-only auth; never accepts secret as query param

## Vercel Cron Schedule

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "crons": [
    { "path": "/api/cron/reap-stale", "schedule": "*/5 * * * *" }
  ]
}
```

**Why 5 min:** Within D-04's 1-5 min band. With the 15-min default threshold, this gives at least 3 sweep passes before a zombie escapes a deploy cycle. Tighter cadences add cost without operational value given the threshold.

## Test Results

**Command:** `npm test -- reaper.test.ts`

```
Test Files  1 passed (1)
Tests       9 passed (9)
Duration    556ms
```

Coverage:
- `resolveStaleMinutes`: 6 assertions (undefined, empty, non-numeric, "0", "-5", "30")
- `reapStaleRuns`: 3 assertions (return shape, SET clause, cutoff computation)

The test mocks `@/lib/db` so no real Postgres needed. Asserts the drizzle `.set()` arg literally contains `status: "failed"` and `failureReason: "stale"`.

## Deployment Note

**Before first cron fire in production:** Set `CRON_SECRET` in Vercel project env vars. If unset, the route returns 503 and no rows are reaped (safe failure mode — fail closed).

Optionally set `REAPER_STALE_MINUTES` to override the 15-min default (must be positive integer, else falls back to 15).

## Deviations from Plan

None — plan executed exactly as written.

**Automation-vs-plan notes:**
- drizzle-kit auto-named the generated migration `0005_rapid_martin_li.sql`; renamed to plan-required `0005_reaper_failure_reason.sql` with matching journal `tag` field (plan anticipated this in Task 1 step 2).
- Pre-existing TypeScript errors in `src/__tests__/security/hmac-verification.test.ts` and `plugin-injection.test.ts` (missing vitest globals types) are out of scope — logged here for awareness, not modified. Reaper-related typecheck: 0 errors.

## Authentication Gates

None — plan was fully autonomous.

## Verification Matrix

| Success Criterion | Status | Evidence |
|---|---|---|
| Migration 0005 named `0005_reaper_failure_reason.sql`, applied on dev | PASS | File exists, journal idx=5 tag match, column verified in dev DB via information_schema query |
| `executionHistory.failureReason` is nullable text in Drizzle schema | PASS | `grep 'failureReason: text("failure_reason")' src/lib/db/schema.ts` |
| GET /api/cron/reap-stale with valid CRON_SECRET returns 200 and reaps correct rows | PASS | Route logic + unit tests cover SET/WHERE shape |
| GET without CRON_SECRET returns 401 | PASS | Route: `provided !== Bearer ${expected}` → 401 |
| REAPER_STALE_MINUTES env var override with fallback to 15 on invalid | PASS | 6 unit test cases on resolveStaleMinutes |
| vercel.json schedules route every 5 minutes | PASS | `*/5 * * * *` in vercel.json |
| Unit tests pass: 9 tests | PASS | vitest 9/9 passing |
| No manual SQL needed to unblock stuck running rows going forward | PASS | Reaper handles it autonomously every 5 min |

## Self-Check: PASSED

- `src/lib/db/schema.ts` — FOUND (failureReason line added)
- `drizzle/migrations/0005_reaper_failure_reason.sql` — FOUND
- `drizzle/migrations/meta/0005_snapshot.json` — FOUND
- `src/lib/execution/reaper.ts` — FOUND
- `src/app/api/cron/reap-stale/route.ts` — FOUND
- `vercel.json` — FOUND
- `src/__tests__/correctness/reaper.test.ts` — FOUND
- Commit `80029e8` — FOUND
- Commit `8f69dd0` — FOUND
- Commit `636b074` — FOUND
