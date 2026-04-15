---
status: partial
phase: 22-operational-foundation
source: [22-VERIFICATION.md]
started: 2026-04-16
updated: 2026-04-16
---

## Current Test

Awaiting deploy of phase 22 code to prod (commits on main through `9542269`…HEAD containing reaper + sentinel fix). After deploy, record the deploy timestamp, then run tests below.

## Tests

### 1. Apply migration 0005 to prod
expected: `execution_history.failure_reason` column exists in prod (text, nullable)
result: **resolved** — applied 2026-04-16 via `vercel env pull --environment=production` + `npx drizzle-kit migrate`. Verified live: column_name=`failure_reason`, data_type=`text`, is_nullable=`YES`.

### 2. Post-deploy sentinel userId check
expected: `SELECT count(*) FROM execution_history WHERE "user_id"='00000000-0000-0000-0000-000000000000' AND "created_at" > '<DEPLOY_TS>'` returns **0**
baseline: As of 2026-04-16 pre-deploy, total all-time rows with sentinel userId = **46**. Any post-deploy growth indicates the OPS-03 fix did not land on prod (or an insert path was missed).
result: pending — run after first prod deploy containing the OPS-03 fix. Paste query output + `<DEPLOY_TS>` into `22-03-SUMMARY.md` § Post-Deploy Verification.

### 3. Configure Vercel Cron + CRON_SECRET
expected: `CRON_SECRET` is set in the Vercel project's production env. First scheduled cron fire at `*/5 * * * *` returns 200 with `{ reaped: <count> }`; subsequent calls without the secret return 401.
result: pending — set env var via `vercel env add CRON_SECRET production`, redeploy. Check first cron invocation in Vercel Logs (filter path=/api/cron/reap-stale). If it fires with 503, the env wasn't picked up; if 401, the secret mismatched between Vercel Cron and the route.

Optional: set `REAPER_STALE_MINUTES` env var if you want to override the 15-min default.

## Summary

total: 3
passed: 1
issues: 0
pending: 2
skipped: 0
blocked: 0

## Gaps

None code-side. Remaining items are operator actions on the live Vercel environment. No blockers for milestone v1.4 Phase 23 to start in parallel (Phase 23 is autonomous code work; Phase 24 is gated on these two tests passing).
