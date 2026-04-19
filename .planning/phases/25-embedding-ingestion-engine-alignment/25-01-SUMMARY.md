---
phase: 25-embedding-ingestion-engine-alignment
plan: 25-01
status: completed
subsystem: database
tags: [drizzle, postgres, pgvector, nvidia-nim, schema-migration]

# Dependency graph
requires:
  - phase: 24-earlier
    provides: "knowledge_chunks (vector(1536)) + knowledge_bases table from pre-v1.5 knowledge base work"
provides:
  - "knowledge_chunks.embedding as vector(1024) matching NVIDIA NIM nv-embedqa-e5-v5 output"
  - "knowledge_bases.document_count + knowledge_bases.last_ingested_at counter columns"
  - "Drizzle custom vector type in schema.ts returning vector(1024) — schema-as-code matches DB"
  - "Migration 0007_kb_dim_1024 applied to Neon prod (ep-still-queen-a4uwcwdx) and Neon dev branch (ep-twilight-night-a4rhi0cd)"
affects:
  - "25-02 embed() API (depends on 1024-dim column)"
  - "25-03 extractor module (unblocked by schema, no direct dep)"
  - "25-04 ingestDocument() transaction (writes to vector(1024) + updates counter columns)"
  - "25-05 ingest integration test (asserts vector(1024) + documentCount updates)"
  - "26-kb-ingest-worker (Phase 26 runtime writes vector(1024))"
  - "27-kb-api-route (Phase 27 reads documentCount + lastIngestedAt)"

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "DELETE + DROP COLUMN + ADD COLUMN pattern for pgvector cross-dimension migration (D-08)"
    - "Destructive schema migration before any real ingests — intentional, bounded data loss"

key-files:
  created:
    - drizzle/migrations/0007_kb_dim_1024.sql
    - drizzle/migrations/meta/0007_snapshot.json
  modified:
    - src/lib/db/schema.ts
    - drizzle/migrations/meta/_journal.json

key-decisions:
  - "D-06 honored: migration slot 0007 (next free slot after 0006_tan_thunderbolts), no gap-insert"
  - "D-08 honored: DELETE + DROP COLUMN + ADD COLUMN pattern — pgvector rejects cross-dim ALTER COLUMN TYPE"
  - "D-09 honored: counter columns (document_count, last_ingested_at) bundled in the same migration as the vector dim flip"
  - "D-10 honored: Drizzle custom vector type hardcoded to vector(1024); no parameterization (deferred to v1.6)"
  - "D-11 honored: column order shift from DROP+ADD accepted — no code relies on physical column order"

patterns-established:
  - "pgvector dim migrations: DELETE data first, then DROP COLUMN, then ADD COLUMN with new dim — avoid cascading index rebuild on doomed rows"
  - "Schema-as-code sync: whenever Drizzle custom type changes, run pnpm db:generate and verify idempotency (second run emits nothing)"

requirements-completed:
  - KB-INGEST-01
  - KB-INGEST-02

# Metrics
duration: multi-session (authoring + human apply gate)
started: 2026-04-19
completed: 2026-04-19
tasks_completed: 3
autonomous: false
---

# Phase 25 Plan 01: Schema dim flip + KB counter columns — migration 0007 applied

**vector(1536) → vector(1024) flip with DELETE+DROP+ADD migration + knowledge_bases counter columns, shipped to Neon prod and dev branch — matches NVIDIA NIM nv-embedqa-e5-v5 1024-dim output and unblocks Phase 25 downstream plans.**

## Objective

Migrate `knowledge_chunks.embedding` from `vector(1536)` to `vector(1024)` to match NVIDIA NIM `nv-embedqa-e5-v5` output, add `document_count` + `last_ingested_at` columns to `knowledge_bases`, and update the Drizzle custom `vector` type so schema-as-code stays in sync with the DB. The migration is intentionally destructive (`DELETE FROM knowledge_chunks;`) — acceptable because no real ingests have happened yet. Purpose: resolve the 1536→1024 schema mismatch blocking the rest of Phase 25.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | Update schema.ts — vector(1024) + knowledgeBases counter columns | `e82f943` | `src/lib/db/schema.ts` |
| 2 | Generate + rewrite migration 0007_kb_dim_1024.sql to DELETE+DROP+ADD | `83e01d4` | `drizzle/migrations/0007_kb_dim_1024.sql`, `drizzle/migrations/meta/_journal.json`, `drizzle/migrations/meta/0007_snapshot.json` |
| 3 | [BLOCKING] Apply migration 0007 to target DB — destructive | (no code commit — ops step) | Neon prod `ep-still-queen-a4uwcwdx` + Neon dev branch `v1-5-kb-migration` on `ep-twilight-night-a4rhi0cd` |

## Key Files

- **Created:**
  - `drizzle/migrations/0007_kb_dim_1024.sql` — DELETE + DROP COLUMN + ADD COLUMN body (5 statements, see §Migration Body)
  - `drizzle/migrations/meta/0007_snapshot.json` — Drizzle schema snapshot (generator-managed)
- **Modified:**
  - `src/lib/db/schema.ts` — custom `vector` type now returns `"vector(1024)"` (line 18); `knowledgeBases` table gains `documentCount` + `lastIngestedAt` (lines 169-170)
  - `drizzle/migrations/meta/_journal.json` — appended idx 7 entry with `tag: "0007_kb_dim_1024"`

## Migration Body

Final SQL body of `drizzle/migrations/0007_kb_dim_1024.sql`:

```sql
DELETE FROM "knowledge_chunks";
--> statement-breakpoint
ALTER TABLE "knowledge_chunks" DROP COLUMN "embedding";
--> statement-breakpoint
ALTER TABLE "knowledge_chunks" ADD COLUMN "embedding" vector(1024) NOT NULL;
--> statement-breakpoint
ALTER TABLE "knowledge_bases" ADD COLUMN "document_count" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "knowledge_bases" ADD COLUMN "last_ingested_at" timestamp;
```

## Decisions Honored

| Decision | Status | Evidence |
|----------|--------|----------|
| **D-06** — migration slot `0007` (next free after `0006_tan_thunderbolts`), no gap-insert | ✓ | `_journal.json` idx 7 appended; no idx 8 yet |
| **D-08** — DELETE + DROP COLUMN + ADD COLUMN pattern (no `ALTER COLUMN TYPE`) | ✓ | Self-Check 1 & 2 confirm (`ALTER COLUMN ... SET DATA TYPE` absent, `DELETE FROM` first statement) |
| **D-09** — counter columns bundled in same migration as dim flip | ✓ | `document_count` + `last_ingested_at` ADDs present in 0007 body |
| **D-10** — Drizzle custom vector hardcoded to `vector(1024)`; no parameterization | ✓ | `schema.ts:18` returns literal `"vector(1024)"` — no `dim` parameter |
| **D-11** — column order shift from DROP+ADD accepted | ✓ | No downstream code depends on physical column order (Drizzle SELECTs use explicit field lists) |

## Must-Haves Verified

From PLAN.md `must_haves.truths`:

- ✓ **`knowledge_chunks.embedding` is vector(1024) in the target DB** — confirmed in Apply Evidence (§Post-apply verification on both Neon prod and Neon dev branch)
- ✓ **`knowledge_bases` has `document_count` (int default 0 not null) and `last_ingested_at` (timestamp) columns** — confirmed in Apply Evidence
- ✓ **`knowledge_chunks` row count is 0 after migration apply** — confirmed in Apply Evidence (doomed_rows was 0 pre-apply; 0 post-apply)
- ✓ **Drizzle custom vector type in `schema.ts` emits `vector(1024)`** — Self-Check 6 confirms; `schema.ts:18` literal `"vector(1024)"`
- ✓ **Migration file named `0007_kb_dim_1024.sql` (next free slot) and journal idx 7 is appended** — `_journal.json` entry idx 7 `tag: "0007_kb_dim_1024"`, appended after idx 6

From PLAN.md `must_haves.artifacts`:

- ✓ **`src/lib/db/schema.ts` contains `vector(1024)` + `documentCount` + `lastIngestedAt`** — Grep matches lines 18, 169, 170
- ✓ **`drizzle/migrations/0007_kb_dim_1024.sql` contains DELETE + DROP + ADD statements + counter column ADDs** — §Migration Body above
- ✓ **`drizzle/migrations/meta/_journal.json` idx 7 entry with `tag: "0007_kb_dim_1024"`** — confirmed

## Apply Evidence

**Operator approval response:** `approved: applied to Neon prod`
**Timestamp:** 2026-04-19

**Dry-run environment:** Neon dev branch `v1-5-kb-migration` (endpoint `ep-twilight-night-a4rhi0cd`)
- Applied first as dry-run before touching prod. Identical results to prod.

**Target environment:** Neon prod (endpoint `ep-still-queen-a4uwcwdx`)

**Pre-flight pgvector check:** pgvector 0.8.0 present ✓

**Pre-apply state:**
- `knowledge_chunks.embedding` type: `vector(1536)` (no counter columns)
- `knowledge_chunks` rowcount (doomed_rows): **0** — zero data loss
- `__drizzle_migrations` rowcount: **6** — prod was 2 migrations behind main

**Migrations applied in this run:**
- `0006_tan_thunderbolts` (was unapplied on prod — applied as part of catch-up)
- `0007_kb_dim_1024`

**Post-apply verification:**
- `knowledge_chunks.embedding` type: `vector(1024)` ✓
- `knowledge_chunks` rowcount: 0 ✓
- `knowledge_bases` has `document_count integer` + `last_ingested_at timestamp` ✓
- `__drizzle_migrations` rowcount: 8; idx 8 tag = `0007_kb_dim_1024` ✓ (matches Neon dev branch)

**Result:** Migration 0007 shipped to prod. Schema now matches NVIDIA NIM `nv-embedqa-e5-v5` 1024-dim output. Pre-flight pgvector blocker from STATE.md is resolved.

## Threat Model

From PLAN.md `<threat_model>`:

- **T-25-04 (Information Disclosure, migration apply error/log output)** — *mitigated for this plan.* Evidence section above redacts credentials (endpoint-only, no full connection string). `scripts/migrate.ts` does not echo the connection string on failure.
- **(ops) Denial of Service — `knowledge_chunks` data loss** — *accepted per D-08 / v1.5 non-negotiables.* `doomed_rows = 0` confirms no real ingest data was destroyed. Evidence captured above.
- **(ops) Tampering — pgvector extension absence** — *mitigated.* Pre-flight `SELECT FROM pg_extension WHERE extname='vector'` returned pgvector 0.8.0 present on both environments before apply.

Remaining phase threats carried by later plans:

- **T-25-01** (silent credential failure / `embed()` missing-credential propagation) — not mitigated in 25-01; carried by Plan 25-02 (`embed()` API) and Plan 25-04 (`ingestDocument()` rollback).
- **T-25-04** beyond this plan — continues to apply to Plans 25-04 / 25-05 (ingest error paths must not leak `DATABASE_URL` or NVIDIA keys).

## Deviations from Plan

None — plan executed exactly as written. Tasks 1, 2, 3 followed acceptance criteria verbatim. Task 3's "dry-run → prod" sequencing (Neon dev branch first, then Neon prod) exceeded the minimum bar of "at least one environment" but remained inside the plan's envelope (D-06..D-11 all honored).

## Deferred / Flagged

Pre-existing issues documented in `.planning/phases/25-embedding-ingestion-engine-alignment/deferred-items.md`:

- **Pre-existing lint errors** (96 problems: 3 errors + 93 warnings) — baseline state on commit `4358518`, none introduced by Plan 25-01. Out of scope per GSD scope-boundary rule. Candidate for a standalone lint-sweep task.
- **Pre-existing build type error** at `packages/cli/src/commands/watch.ts:191:9` — baseline state on commit `4358518`. Next.js production compile of `src/**` succeeded (`✓ Compiled successfully in 12.7s`), which is what validates the `schema.ts` edit. Out of scope.

## Self-Check: PASSED

All six self-check commands executed against the worktree tree:

```
== CHECK 1: no ALTER COLUMN TYPE ==
PASS (no cross-dim cast)
== CHECK 2: DELETE present ==
PASS (DELETE present)
== CHECK 3: ADD 1024 column ==
PASS (1024 column added)
== CHECK 4: document_count column ==
PASS (document_count column)
== CHECK 5: last_ingested_at column ==
PASS (last_ingested_at column)
== CHECK 6: schema.ts vector type 1024 ==
PASS (schema.ts vector type 1024)
```

Supporting evidence:

```
$ grep -n "vector(1024)" src/lib/db/schema.ts
15:// pgvector column type — stores float[] as vector(1024)
18:    return "vector(1024)"

$ grep -c "vector(1536)" src/lib/db/schema.ts
0   (absent — no stale references)
```

Additionally:

- `drizzle/migrations/0007_kb_dim_1024.sql` exists with body matching §Migration Body above
- `drizzle/migrations/meta/0007_snapshot.json` exists (Drizzle generator-managed)
- `drizzle/migrations/meta/_journal.json` idx 7 entry present with `tag: "0007_kb_dim_1024"`
- Task commits `e82f943` and `83e01d4` present on worktree branch `worktree-agent-a26204e7`

---

*Phase: 25-embedding-ingestion-engine-alignment*
*Plan: 25-01*
*Completed: 2026-04-19*
