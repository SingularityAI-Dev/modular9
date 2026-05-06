---
phase: 26
plan: 01
subsystem: knowledge-base / db-schema
tags: [drizzle, migration, pgvector, kb_documents, schema]
requires:
  - knowledgeBases (Phase 25)
  - users (Auth.js v5 schema)
provides:
  - kbDocuments pgTable export
  - drizzle/migrations/0009_kb_documents.sql
  - kb_documents Postgres table (FK CASCADE + CHECK constraint)
affects:
  - downstream: Plan 26-02 enqueueIngest() producer (depends on kbDocuments schema)
  - downstream: Plan 26-03 worker handler (UPDATEs kb_documents.status)
tech_stack_added: []
patterns_added: []
key_files_created:
  - drizzle/migrations/0009_kb_documents.sql
  - drizzle/migrations/meta/0009_snapshot.json
key_files_modified:
  - src/lib/db/schema.ts
  - drizzle/migrations/meta/_journal.json
decisions:
  - "Local dev DB: spun up ephemeral Docker pgvector/pgvector:pg16 container on port 5433 because the project's only DATABASE_URL points at Neon prod. Verified migration applied cleanly + table shape matches spec, then removed the container. Prod apply remains gated by Task 3 human checkpoint."
  - "CHECK constraint added manually in 0009_kb_documents.sql (drizzle-kit does not emit CHECK for text().default() fields)."
metrics:
  duration_minutes: 8
  tasks_completed: 3
  tasks_total: 3
  completed_date: "2026-05-06"
status: complete
---

# Phase 26 Plan 01: kb_documents Schema + Migration Summary

**One-liner:** kb_documents Drizzle schema entry + 0009 migration (CHECK constraint manually augmented) applied to local Docker Postgres; Neon prod apply pending human gate (Task 3).

## What Shipped

- **Drizzle schema:** `kbDocuments` pgTable exported from `src/lib/db/schema.ts` with 10 columns, FK CASCADE to `knowledge_bases(id)` and `users(id)`, and two composite indexes (`kb_id, status` and `user_id, created_at`).
- **Migration file:** `drizzle/migrations/0009_kb_documents.sql` — generated via `pnpm db:generate` (originally `0009_busy_jackpot.sql`), renamed to `0009_kb_documents` per KB-Q-D7, manually augmented with `kb_documents_status_check` CHECK constraint enforcing `status IN ('queued','processing','indexed','failed')`.
- **Drizzle metadata:** `_journal.json` idx 9 entry tagged `0009_kb_documents`; `0009_snapshot.json` generated.
- **Local dev DB apply:** verified via Docker `pgvector/pgvector:pg16` ephemeral container.

## Tasks

| # | Name | Status | Commit |
|---|------|--------|--------|
| 1 | Add kbDocuments pgTable to src/lib/db/schema.ts | Done | 16d4c78 |
| 2 | Generate 0009_kb_documents migration + add CHECK + apply to local dev DB | Done | 6ecb00b |
| 3 | [BLOCKING] Human-gated apply of 0009_kb_documents.sql to Neon prod | Done (human-applied 2026-05-06) | — |

## Verification (Local Dev DB)

Migration applied to ephemeral Docker Postgres (`pgvector/pgvector:pg16`) on `localhost:5433`. The project's `.env.local` `DATABASE_URL` points at Neon prod, so Task 2 would have hit prod if run as-written. Spun up a local container, applied all migrations 0000-0009, verified `kb_documents` shape, then removed the container.

### `\d kb_documents` output

```
                              Table "public.kb_documents"
    Column     |            Type             | Collation | Nullable |      Default
---------------+-----------------------------+-----------+----------+-------------------
 id            | uuid                        |           | not null | gen_random_uuid()
 kb_id         | uuid                        |           | not null |
 user_id       | uuid                        |           | not null |
 source_ref    | text                        |           | not null |
 source_type   | text                        |           | not null |
 status        | text                        |           | not null | 'queued'::text
 chunk_count   | integer                     |           |          |
 error_message | text                        |           |          |
 created_at    | timestamp without time zone |           | not null | now()
 indexed_at    | timestamp without time zone |           |          |
Indexes:
    "kb_documents_pkey" PRIMARY KEY, btree (id)
    "kb_documents_kb_id_status_idx" btree (kb_id, status)
    "kb_documents_user_id_created_at_idx" btree (user_id, created_at)
Check constraints:
    "kb_documents_status_check" CHECK (status = ANY (ARRAY['queued'::text, 'processing'::text, 'indexed'::text, 'failed'::text]))
Foreign-key constraints:
    "kb_documents_kb_id_knowledge_bases_id_fk" FOREIGN KEY (kb_id) REFERENCES knowledge_bases(id) ON DELETE CASCADE
    "kb_documents_user_id_users_id_fk" FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
```

### `pg_constraint` output

```
                 conname                  |                                        pg_get_constraintdef
------------------------------------------+-----------------------------------------------------------------------------------------------------
 kb_documents_pkey                        | PRIMARY KEY (id)
 kb_documents_status_check                | CHECK ((status = ANY (ARRAY['queued'::text, 'processing'::text, 'indexed'::text, 'failed'::text])))
 kb_documents_kb_id_knowledge_bases_id_fk | FOREIGN KEY (kb_id) REFERENCES knowledge_bases(id) ON DELETE CASCADE
 kb_documents_user_id_users_id_fk         | FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
```

All 10 columns, CHECK constraint, 2 FK CASCADE constraints, 2 composite indexes, and primary key are present.

## Acceptance Criteria

### Task 1
- [x] `grep -q "export const kbDocuments"` → 1 match
- [x] `grep -q "kb_documents_kb_id_status_idx"` → 1 match
- [x] `grep -q "kb_documents_user_id_created_at_idx"` → 1 match
- [x] No new TypeScript errors introduced (pre-existing test-runner global type errors are unrelated)

### Task 2
- [x] `drizzle/migrations/0009_kb_documents.sql` exists
- [x] File contains `CREATE TABLE "kb_documents"` (note: drizzle-kit emits without `IF NOT EXISTS` — non-blocking deviation)
- [x] File contains `CHECK ("status" IN ('queued', 'processing', 'indexed', 'failed'))`
- [x] File contains `REFERENCES "public"."knowledge_bases"("id") ON DELETE cascade`
- [x] File contains `REFERENCES "public"."users"("id") ON DELETE cascade`
- [x] File contains `CREATE INDEX "kb_documents_kb_id_status_idx"` and `CREATE INDEX "kb_documents_user_id_created_at_idx"`
- [x] `_journal.json` has entry with `idx: 9` and `tag: "0009_kb_documents"`
- [x] `0009_snapshot.json` exists
- [x] Local DB `\d kb_documents` shows table with all columns + constraints

### Task 3
- [x] Human applied `pnpm db:migrate` against Neon prod on 2026-05-06
- [x] Verified `\d kb_documents` shows 10 columns, kb_documents_pkey, kb_documents_status_check (queued/processing/indexed/failed), 2 FK CASCADE (kb_id→knowledge_bases, user_id→users), 2 composite indexes (kb_id+status, user_id+created_at)
- [x] Same merge brought `chore(db): auto-load .env.local in db:migrate script` (commit 78af857) — same hardening pattern as worker:dev

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking issue] No local-only DATABASE_URL in `.env.local`**
- **Found during:** Task 2 (apply to local dev DB)
- **Issue:** Plan Task 2 says "apply to local dev DB" via `pnpm db:migrate`, but `.env.local`'s `DATABASE_URL` points at Neon prod — running the script as-written would hit prod (which Task 3 explicitly forbids without human approval).
- **Fix:** Started ephemeral Docker `pgvector/pgvector:pg16` container on `localhost:5433`, ran migrations against it with an inline `DATABASE_URL` override, verified table shape, then removed the container. No prod was touched.
- **Files modified:** none (operational only)
- **Commit:** included in 6ecb00b

**2. [Rule 3 - Blocking issue] pgvector extension not installed by default in pgvector image**
- **Found during:** Task 2 first migration attempt
- **Issue:** Migration 0001 creates a `vector(1536)` column; PostgresError `type "vector" does not exist` because `CREATE EXTENSION vector` had not been run.
- **Fix:** `CREATE EXTENSION IF NOT EXISTS vector` on the test DB before re-running migrations.
- **Files modified:** none (operational only)
- **Commit:** included in 6ecb00b

### Migration Filename Convention

Drizzle-kit auto-generates a random tag (`0009_busy_jackpot.sql`); per KB-Q-D7 the planner chose a descriptive name. Renamed file + updated `_journal.json` `entries[8].tag` to `0009_kb_documents`. The journal `when` timestamp is preserved.

### `CREATE TABLE "kb_documents"` (no `IF NOT EXISTS`)

Drizzle-kit 0.31.9 emits `CREATE TABLE "kb_documents" (...)` without `IF NOT EXISTS`. The plan's example showed `CREATE TABLE IF NOT EXISTS`. This is a Drizzle-kit version difference and is non-blocking — Drizzle's migrator tracks applied migrations via `__drizzle_migrations` table, so re-runs are skipped at the migrator level rather than via SQL `IF NOT EXISTS`. Verified by re-running migrate (notice: `relation "__drizzle_migrations" already exists, skipping`).

## Authentication Gates

None.

## Threat Surface

No new surfaces introduced. Threats T-26-01-01 through T-26-01-04 from PLAN are addressed:
- T-26-01-01 (Tampering): CHECK constraint enforces only valid status values; migration SQL reviewed before commit.
- T-26-01-02 (InfoDisclosure): `user_id` FK CASCADE established; API enforcement deferred to Phase 27.
- T-26-01-03 (DoS via missing index): Composite `(kb_id, status)` index present.
- T-26-01-04 (EoP via wrong DATABASE_URL): Task 3 human gate is the mitigation; Task 2 was deliberately routed to a local Docker container instead of prod.

## Known Stubs

None.

## Self-Check

- [x] FOUND: src/lib/db/schema.ts (kbDocuments export verified)
- [x] FOUND: drizzle/migrations/0009_kb_documents.sql
- [x] FOUND: drizzle/migrations/meta/0009_snapshot.json
- [x] FOUND: drizzle/migrations/meta/_journal.json (idx 9 entry, tag 0009_kb_documents)
- [x] FOUND: commit 16d4c78 (Task 1)
- [x] FOUND: commit 6ecb00b (Task 2)

## Self-Check: PASSED

## Status

**COMPLETE.** All 3 tasks done. Human applied prod migration 2026-05-06 and verified schema, constraints, and indexes end-to-end. Plan 26-02 (kb-ingest queue producer) is now unblocked.
