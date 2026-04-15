---
phase: 22-operational-foundation
verified: 2026-04-15T00:45:00Z
status: human_needed
score: 17/18 must-haves verified
overrides_applied: 0
human_verification:
  - test: "Run post-deploy SQL check against production to confirm zero new sentinel rows"
    expected: "SELECT count(*) FROM execution_history WHERE \"user_id\" = '00000000-0000-0000-0000-000000000000' AND \"created_at\" > '<DEPLOY_TS_UTC>' returns 0"
    why_human: "Requires production DB access after deploy; cannot be verified programmatically in the repo. Operator must run SQL and paste result into 22-03-SUMMARY.md."
  - test: "Confirm Vercel Cron fires /api/cron/reap-stale every 5 minutes in production and CRON_SECRET is set"
    expected: "Vercel dashboard shows cron executions succeeding (200) after deploy; CRON_SECRET env var present in production environment"
    why_human: "Requires Vercel dashboard access and a production deploy that has occurred after vercel.json lands. Route returns 503 (safe fail-closed) if CRON_SECRET is unset — operator must set it."
  - test: "Confirm migration 0005 (failure_reason column) is applied to production Postgres"
    expected: "psql prod -c '\\d execution_history' shows failure_reason text column"
    why_human: "Plan 22-01 applied only 0004 to prod. Plan 22-02 summary + deferred-items note that 0005 is merged on main + applied to dev but awaits next prod migrate. The reaper UPDATE will throw in prod until 0005 lands — must be applied before the next cron fire or the cron will start failing."
---

# Phase 22: Operational Foundation Verification Report

**Phase Goal:** Production database and execution_history are in a known-good state — the deferred migration is applied, stuck runs get reaped, and sentinel userIds stop leaking into new rows.
**Verified:** 2026-04-15T00:45:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| #   | Truth                                                                                                          | Status        | Evidence                                                                                                                                                                                                       |
| --- | -------------------------------------------------------------------------------------------------------------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Migration 0004 applied to production Postgres (api_keys + api_keys_hashed_key_idx exist)                        | VERIFIED      | `22-01-MIGRATION-EVIDENCE.md` contains pasted prod output: columns id/user_id/name/hashed_key/created_at/last_used_at, indexes `api_keys_pkey` + `api_keys_hashed_key_idx`, FK `api_keys_user_id_users_id_fk`.  |
| 2   | Evidence file has `## Verified` section with all 5 required assertion strings present                            | VERIFIED      | Required strings present: `api_keys_hashed_key_idx` (3×), `api_keys_user_id_users_id_fk` (2×), `hashed_key` (5×), `last_used_at` (2×), `gen_random_uuid` (1×).                                                  |
| 3   | Reaper helper `reapStaleRuns(staleMinutes)` transitions `status='running'` rows older than cutoff to `failed` with `failureReason='stale'` | VERIFIED      | `src/lib/execution/reaper.ts` lines 17-35: WHERE `and(eq(status,'running'), lt(startedAt, cutoff))`; SET `status:'failed', failureReason:'stale', completedAt:new Date()`. Test `reaper.test.ts` asserts SET shape. |
| 4   | `/api/cron/reap-stale` returns 401 when Authorization header missing/invalid                                    | VERIFIED      | `src/app/api/cron/reap-stale/route.ts` line 21: `if (provided !== ``Bearer ${expected}``) return 401`.                                                                                                        |
| 5   | `/api/cron/reap-stale` returns 503 when CRON_SECRET env unset (fail-closed)                                      | VERIFIED      | Route lines 15-19: 503 "Reaper not configured" when `!expected`.                                                                                                                                               |
| 6   | Staleness threshold configurable via REAPER_STALE_MINUTES env, defaults to 15                                    | VERIFIED      | `resolveStaleMinutes()` in reaper.ts; 6 unit-test cases cover undefined/empty/non-numeric/0/-5/30.                                                                                                               |
| 7   | Rows with status != 'running' are never touched                                                                 | VERIFIED      | WHERE clause uses `eq(executionHistory.status, "running")` — no other status matches.                                                                                                                          |
| 8   | Rows with status='running' but startedAt within threshold are never touched                                     | VERIFIED      | WHERE clause uses `lt(startedAt, cutoff)` where cutoff = now - staleMinutes*60_000; within-threshold rows fail the `lt` predicate.                                                                              |
| 9   | Vercel Cron configured to hit /api/cron/reap-stale on 1-5 minute cadence                                        | VERIFIED      | `vercel.json` schedule `*/5 * * * *` at path `/api/cron/reap-stale`.                                                                                                                                           |
| 10  | Migration 0005 adds nullable text `failure_reason` column to execution_history and is applied on dev             | PARTIAL       | Migration file + snapshot + journal entry all present (idx=5, tag=`0005_reaper_failure_reason`). Schema has `failureReason: text("failure_reason")` on line 151. 22-02-SUMMARY confirms applied to dev. NOT YET APPLIED TO PROD — flagged for human action. |
| 11  | Vitest unit test exercises reaper against mocked DB and asserts update shape                                    | VERIFIED      | `reaper.test.ts` — 9 tests passing (verified via `npx vitest run reaper.test.ts` → 9/9 passed).                                                                                                               |
| 12  | `getSessionUserId()` throws UnauthenticatedError in production when no session                                    | VERIFIED      | `src/lib/auth.ts` lines 57-63: `if (process.env.NODE_ENV === "production") throw new UnauthenticatedError()`. Unit test covers all branches.                                                                    |
| 13  | `getSessionUserId()` returns GUEST_USER_ID in dev/test when no session                                            | VERIFIED      | `src/lib/auth.ts` lines 65-78: dev/test fallback preserved with guestEnsured pattern. Tests `returns GUEST_USER_ID in development/test when no session` pass.                                                    |
| 14  | `/api/executions` returns 401 on UnauthenticatedError instead of writing sentinel                               | VERIFIED      | Route lines 68-87: try/catch on `resolveApiKeyUserId() ?? getSessionUserId()` returns 401; explicit `assertNonSentinelUserId(userId)` before insert at line 81.                                                  |
| 15  | `/api/chat` returns 401 on UnauthenticatedError instead of writing sentinel                                     | VERIFIED      | Route lines 49-67: try/catch around `getSessionUserId()` → 401; `assertNonSentinelUserId(userId)` guard before insert.                                                                                          |
| 16  | `/api/triggers/webhook/[webhookId]` returns 403 when trigger.userId === GUEST_USER_ID in prod                     | VERIFIED      | Route lines 102-113: `assertNonSentinelUserId(trigger.userId)` with catch returning 403 runs before `db.insert(executionHistory)` at line 116.                                                                  |
| 17  | Runtime `assertNonSentinelUserId` blocks sentinel inserts when NODE_ENV=production                                | VERIFIED      | `src/lib/auth.ts` lines 39-45: gated on `process.env.NODE_ENV === "production" && userId === GUEST_USER_ID`. Test covers all 4 NODE_ENV/userId permutations.                                                   |
| 18  | 22-OPS-03-DIAGNOSIS.md enumerates call sites, prod access pattern, fix                                          | VERIFIED      | File exists with Summary, Call sites table (3 leak paths), Production access pattern, Fix applied (5 items), Forward-only policy (D-11) sections. References `GUEST_USER_ID` 8 times.                           |

**Score:** 17/18 truths fully VERIFIED; 1 PARTIAL (migration 0005 applied to dev but not prod — flagged for human action).

### Required Artifacts

| Artifact                                                                          | Expected                                                      | Status   | Details                                                                                     |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------- |
| `.planning/phases/22-operational-foundation/22-01-MIGRATION-EVIDENCE.md`         | Prod `\d api_keys` paste + Verified section                   | VERIFIED | Contains index, FK, gen_random_uuid, Verified table with all 5 required strings checked     |
| `src/lib/db/schema.ts`                                                            | executionHistory has `failureReason` text column              | VERIFIED | Line 151: `failureReason: text("failure_reason")` with OPS-02 comment                       |
| `drizzle/migrations/0005_reaper_failure_reason.sql`                               | Single ADD COLUMN statement                                   | VERIFIED | Single-line `ALTER TABLE "execution_history" ADD COLUMN "failure_reason" text;`             |
| `drizzle/migrations/meta/0005_snapshot.json`                                      | Snapshot exists                                               | VERIFIED | Present                                                                                     |
| `drizzle/migrations/meta/_journal.json`                                           | idx=5 entry with tag=0005_reaper_failure_reason                | VERIFIED | Entry idx=5, tag=`0005_reaper_failure_reason`                                                |
| `src/lib/execution/reaper.ts`                                                     | Exports reapStaleRuns + resolveStaleMinutes                    | VERIFIED | Both exported; correct UPDATE shape; returns ReaperResult                                    |
| `src/app/api/cron/reap-stale/route.ts`                                            | GET handler, nodejs runtime, CRON_SECRET bearer auth            | VERIFIED | `runtime="nodejs"`, 503 when secret unset, 401 on bad auth, 200 on success                   |
| `vercel.json`                                                                     | Crons entry pointing at /api/cron/reap-stale                   | VERIFIED | Schedule `*/5 * * * *` in 1-5 min band per D-04                                              |
| `src/__tests__/correctness/reaper.test.ts`                                        | Unit test ≥6 assertions on resolve, ≥3 on reap                 | VERIFIED | 9 tests, all passing                                                                         |
| `src/lib/auth.ts`                                                                 | Exports UnauthenticatedError + assertNonSentinelUserId; prod throw | VERIFIED | All three exported; prod branch throws; dev/test preserve guest fallback                     |
| `src/app/api/executions/route.ts`                                                 | Try/catch UnauthenticatedError → 401; assertNonSentinelUserId before insert | VERIFIED | Both guards present; insert at line 128 is unreachable from unauth path                      |
| `src/app/api/chat/route.ts`                                                       | Same pattern                                                  | VERIFIED | Both guards present; insert at line 123 is unreachable from unauth path                      |
| `src/app/api/triggers/webhook/[webhookId]/route.ts`                                | assertNonSentinelUserId(trigger.userId) → 403 on fail          | VERIFIED | Guard at lines 106-113 runs before insert at line 117                                        |
| `src/__tests__/security/session-fail-closed.test.ts`                              | 7+ it() blocks; prod-throw, dev-fallback, assertion            | VERIFIED | 9 tests, all passing (exceeds 7 minimum)                                                     |
| `.planning/phases/22-operational-foundation/22-OPS-03-DIAGNOSIS.md`               | Call-site audit + access pattern + fix writeup                 | VERIFIED | Complete; 5763 bytes; enumerates all three leak paths and forward-only SQL check              |

### Key Link Verification

| From                                   | To                                           | Via                                                     | Status  | Details                                                                              |
| -------------------------------------- | -------------------------------------------- | ------------------------------------------------------- | ------- | ------------------------------------------------------------------------------------ |
| `reap-stale/route.ts`                  | `reaper.ts`                                   | `import { reapStaleRuns }`                              | WIRED   | Line 9 imports both helpers; line 26 invokes `reapStaleRuns(staleMinutes)`.          |
| `vercel.json` crons entry              | `/api/cron/reap-stale`                        | `path` field                                             | WIRED   | `"path": "/api/cron/reap-stale"` matches route path exactly.                         |
| `reaper.ts`                            | `executionHistory.failureReason` column       | drizzle update set() object                              | WIRED   | SET clause contains `failureReason: "stale"`; column exists in schema.ts line 151.   |
| `executions/route.ts`                  | `auth.ts getSessionUserId/UnauthenticatedError` | `try { getSessionUserId } catch (err instanceof ...)`  | WIRED   | Import + try/catch + `status: 401` return all present.                               |
| `chat/route.ts`                        | `auth.ts getSessionUserId/UnauthenticatedError` | Same pattern                                            | WIRED   | Import + try/catch + 401 return all present.                                         |
| `webhook/[webhookId]/route.ts`         | `auth.ts assertNonSentinelUserId`             | `assertNonSentinelUserId(trigger.userId)` pre-insert    | WIRED   | Guard at line 107 runs before `db.insert(executionHistory)` at line 117.             |
| `auth.ts getSessionUserId prod branch` | `UnauthenticatedError`                       | `throw new UnauthenticatedError()`                      | WIRED   | Line 62: `throw new UnauthenticatedError()` gated on `NODE_ENV === "production"`.    |

### Data-Flow Trace (Level 4)

| Artifact                                      | Data Variable                | Source                                                           | Produces Real Data | Status    |
| --------------------------------------------- | ---------------------------- | ---------------------------------------------------------------- | ------------------ | --------- |
| `reap-stale/route.ts` response                | ReaperResult                 | `reapStaleRuns(staleMinutes)` → real `db.update().returning()`   | Yes (live UPDATE)   | FLOWING  |
| `executions/route.ts` executionHistory insert | userId                       | `resolveApiKeyUserId() ?? getSessionUserId()` (real session/key) | Yes                 | FLOWING  |
| `chat/route.ts` executionHistory insert       | userId                       | `getSessionUserId()` (real session)                              | Yes                 | FLOWING  |
| `webhook/[id]/route.ts` executionHistory insert | trigger.userId              | DB lookup on `workflowTriggers` table                            | Yes                 | FLOWING  |

All wired artifacts pull real data from live DB queries. No static/hardcoded fallbacks.

### Behavioral Spot-Checks

| Behavior                                 | Command                                               | Result                                | Status |
| ---------------------------------------- | ----------------------------------------------------- | ------------------------------------- | ------ |
| reaper test suite                         | `npx vitest run reaper.test.ts`                      | 9/9 passed, 4ms                       | PASS   |
| session-fail-closed test suite            | `npx vitest run session-fail-closed.test.ts`         | 9/9 passed, 4ms                       | PASS   |
| Migration 0005 file single-statement check | `wc -l drizzle/migrations/0005_reaper_failure_reason.sql` | 1 line, matches ADD COLUMN pattern    | PASS   |
| Journal references 0005                  | `grep -c 0005_reaper_failure_reason meta/_journal.json` | 1                                     | PASS   |

### Requirements Coverage

| Requirement | Source Plan | Description                                                                                                                        | Status     | Evidence                                                                                                                     |
| ----------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------- |
| OPS-01      | 22-01-PLAN  | Migration `0004_elite_xorn.sql` applied to prod; `api_keys` with `api_keys_hashed_key_idx` exists                                   | SATISFIED  | 22-01-MIGRATION-EVIDENCE.md pasted prod `api_keys_pkey, api_keys_hashed_key_idx` indexes; FK `api_keys_user_id_users_id_fk`. |
| OPS-02      | 22-02-PLAN  | Orphan `running` rows are reapable — reaper transitions stuck rows into `failed` with reason `stale`                                | SATISFIED  | Reaper helper + route + cron + migration 0005 + 9 passing tests. (Prod apply of 0005 is a downstream deploy task.)             |
| OPS-03      | 22-03-PLAN  | Sentinel userId no longer appears in new `execution_history`/`workflows` rows; root cause fixed at insert sites                     | SATISFIED  | getSessionUserId fails closed in prod; 3 insert sites return 401/403; assertNonSentinelUserId defense-in-depth; diagnosis writeup; 9 passing tests. Live post-deploy SQL check pending (operator action). |

**Orphaned requirements:** None. REQUIREMENTS.md maps only OPS-01, OPS-02, OPS-03 to Phase 22 — all three are claimed by plans in this phase.

### Anti-Patterns Found

None of severity Blocker or Warning. Info-level notes below.

| File                                                   | Line | Pattern                                                  | Severity | Impact                                                                                                                                                                 |
| ------------------------------------------------------ | ---- | -------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/lib/execution/reaper.ts`                          | 25   | `coalesce(..., 'Reaped by stale-run sweeper')` literal   | Info     | Intentional — preserves real errorMessage per D-06. Not a stub.                                                                                                        |
| Pre-existing TS errors in packages/*, security tests   | —    | Documented in `deferred-items.md` D2/D3                  | Info     | Out-of-scope for phase 22. Confirmed pre-existing on base commit by executor.                                                                                          |
| Pre-existing `access-control.test.ts` failure           | —    | Documented in `deferred-items.md` D1                    | Info     | Three unrelated routes fail static auth-gate grep; pre-existing on base commit. Separate follow-up ticket recommended; does not block phase 22 acceptance.              |

### Human Verification Required

Three items require operator action against live production infrastructure:

#### 1. Post-Deploy Sentinel SQL Check

**Test:**
```sql
SELECT count(*)
FROM execution_history
WHERE "user_id" = '00000000-0000-0000-0000-000000000000'
  AND "created_at" > '<DEPLOY_TIMESTAMP_UTC>';
```
**Expected:** `0`. Paste result into `22-03-SUMMARY.md` under the "Post-Deploy Verification" section.
**Why human:** Requires production DB credentials. If non-zero, reopen OPS-03 — a leak path was missed.

#### 2. Vercel Cron + CRON_SECRET Configuration

**Test:**
- Confirm `CRON_SECRET` env var is set in the Vercel production environment.
- After next prod deploy, check Vercel Cron dashboard for `/api/cron/reap-stale` executions returning 200 every 5 minutes.

**Expected:** Route returns 200 with `{reaped, staleMinutes, cutoff}` body; if CRON_SECRET is unset, route returns 503 (safe fail-closed) and no rows are reaped.
**Why human:** Requires Vercel dashboard access; production env var state cannot be read from the repo.

#### 3. Apply Migration 0005 to Production Postgres

**Test:**
```bash
DATABASE_URL='<PROD>' npx drizzle-kit migrate
DATABASE_URL='<PROD>' psql "$DATABASE_URL" -c '\d execution_history' | grep failure_reason
```
**Expected:** Column `failure_reason | text` present in prod. Without this, the reaper's UPDATE will error in prod when it tries to write to a non-existent column, and the cron will start failing silently (CRON_SECRET guard returns 200 but no rows reaped).

**Why human:** Migration application is explicitly `autonomous: false` per D-01 policy; requires prod DATABASE_URL. Plan 22-01 summary + deferred-items note acknowledge 0005 lags 0004 and awaits the next prod migrate window.

### Gaps Summary

The phase implementation is complete and correct in the repo — all three OPS requirements have shipped code, tests, and documentation. However, the phase goal is **"production database and execution_history are in a known-good state"**, which cannot be fully verified without operator action in production:

- Code is correct and tested (verified programmatically).
- Migration 0004 is applied to prod (verified via pasted evidence).
- Migration 0005 is NOT yet applied to prod — the reaper cron will malfunction in prod until it lands.
- Sentinel-leak zero-row check and cron health check both require post-deploy verification.

These are known-deferred, non-blocking per the executor's summaries, but they DO prevent a `passed` status because the phase goal states the production database end-state, not the repo end-state. Status `human_needed` — no code gaps, operator follow-through required.

---

_Verified: 2026-04-15T00:45:00Z_
_Verifier: Claude (gsd-verifier)_
