# Phase 22: Operational Foundation - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-04-15
**Phase:** 22-operational-foundation
**Areas discussed:** Migration apply mechanism (OPS-01), Reaper design (OPS-02), Sentinel userId policy (OPS-03), Orphan backfill scope

---

## Migration apply mechanism (OPS-01)

### Q1: How should the migration actually get applied to prod Postgres?

| Option | Description | Selected |
|--------|-------------|----------|
| Inline psql in PLAN.md | Plan 01 is autonomous:false and contains the exact psql/drizzle command. No new code. | ✓ |
| Drizzle push script + human runs | Add `npm run db:migrate:prod` wrapping drizzle-kit. Reusable for future migrations. | |
| One-shot /api/admin/migrate diagnostic route | Deploy a gated route that applies pending migrations on first auth'd hit. | |

**User's choice:** Inline psql in PLAN.md.
**Notes:** Matches HANDOFF.json guidance — Plan 01 is the human-action gate.

### Q2: How do we verify the migration landed in prod?

| Option | Description | Selected |
|--------|-------------|----------|
| psql \d api_keys check in plan | Human pastes `\d api_keys` output showing table + api_keys_hashed_key_idx into plan summary. | ✓ |
| Diagnostic GET /api/health/migration | Endpoint queries information_schema for api_keys + index existence. | |
| Both — route + manual paste | Belt and suspenders: programmatic + manual. | |

**User's choice:** psql `\d api_keys` check in plan.

---

## Reaper design (OPS-02)

### Q1: What triggers the reaper?

| Option | Description | Selected |
|--------|-------------|----------|
| Vercel Cron via /api/cron/reap-stale | New route + vercel.json cron, secured by CRON_SECRET header. | ✓ |
| Opportunistic on new execution start | Every POST /api/executions reaps stale rows first. No new infra. | |
| Standalone script (npm run reap) | Ops runs manually. No automation. | |

**User's choice:** Vercel Cron via /api/cron/reap-stale.

### Q2: Default staleness threshold + config surface?

| Option | Description | Selected |
|--------|-------------|----------|
| 15 min, env-configurable | REAPER_STALE_MINUTES env var, defaults to 15. Covers long specialist runs. | ✓ |
| 5 min default | Tighter. Risks reaping legitimate long runs. | |
| 60 min default | Very conservative. Zombie rows visible for an hour. | |

**User's choice:** 15 min, env-configurable.

### Q3: What does the reaper touch?

| Option | Description | Selected |
|--------|-------------|----------|
| status='running' past threshold only | Narrow scope. Matches OPS-02 literal wording. | ✓ |
| status IN ('running','pending') past threshold | Also reaps never-picked-up jobs. Risks racing with worker pickup. | |

**User's choice:** status='running' past threshold only.

### Q4: Where does `reason: stale` get recorded?

| Option | Description | Selected |
|--------|-------------|----------|
| New `failureReason` column on execution_history | Migration 0005 adds nullable text column. Reusable for CONN-02. | ✓ |
| Append to existing `error` text field | No schema change. Overloads error semantics. | |
| Embed in JSON meta column | If execution_history has a JSON blob — need to check schema. | |

**User's choice:** New `failureReason` column on execution_history.

---

## Sentinel userId policy (OPS-03)

### Q1: Root-cause direction for sentinel userId?

| Option | Description | Selected |
|--------|-------------|----------|
| Fail closed in prod, allow in dev | getSessionUserId() throws 401 when NODE_ENV=production and no session. Dev fallback preserved. | ✓ |
| Kill GUEST_USER_ID entirely | Remove fallback everywhere. Breaks lingering demo flows. | |
| Keep fallback, add DB-level guard | Drop fallback use-sites from insert paths; helper remains. | |

**User's choice:** Fail closed in prod, allow in dev.

### Q2: How do we capture the sentinel diagnosis for the audit writeup?

| Option | Description | Selected |
|--------|-------------|----------|
| Short SUMMARY writeup + grep of call sites | Produces 22-OPS-03-DIAGNOSIS.md enumerating call sites + fix. Matches success criterion #4. | ✓ |
| Inline comment in auth.ts + SUMMARY pointer | Minimal. Easy to miss in review. | |

**User's choice:** Short SUMMARY writeup + grep of call sites.

### Q3: How do we prove no new rows carry sentinel after the fix?

| Option | Description | Selected |
|--------|-------------|----------|
| Runtime assertion + test | Insert-path asserts userId != GUEST_USER_ID in prod. Unit test + post-deploy SQL. | ✓ |
| Post-deploy SQL check only | No runtime guard — query after 24h. | |
| DB CHECK constraint | `CHECK (user_id != sentinel)`. Could 500 in dev. | |

**User's choice:** Runtime assertion + test.

---

## Orphan backfill scope

### Q1: What do we do with existing bad rows?

| Option | Description | Selected |
|--------|-------------|----------|
| Forward-only — leave historical rows alone | Fix insert path. Reaper first-run sweeps running orphans. Historical sentinel rows stay. | ✓ |
| Reap orphans + rewrite sentinel rows | Reassign sentinel-userId rows to a real user. Unclear target user. | |
| Reap orphans + delete sentinel rows | Destructive. Loses audit trail. | |
| Do nothing to historical data | Reaper only touches rows from first run forward. Existing orphans stuck running. | |

**User's choice:** Forward-only — leave historical rows alone.

---

## Claude's Discretion

- Exact schema type for `failureReason` column (text vs enum).
- Exact error shape returned from `getSessionUserId()` in fail-closed path.
- Whether reaper is one route + shared helper or split into route + service module.
- Exact cron cadence within 1–5 minute range.
- `vercel.ts` vs `vercel.json` for cron config.

## Deferred Ideas

- Rewriting / deleting historical sentinel-userId rows.
- Generic `/api/health/migration` diagnostic route.
- DB-level CHECK constraint blocking sentinel userId.
- Reaping `pending` rows without worker ack.
