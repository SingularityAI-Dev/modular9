---
phase: 27-rest-api-mcp-slash-command
plan: "02"
subsystem: schema
tags: [drizzle, postgres, neon, fk, cascade, knowledge-chunks, migration-0010]
dependency_graph:
  requires: []
  provides:
    - knowledge_chunks.document_id-fk
    - ingestDocument-documentId-param
  affects:
    - 27-03-worker-documentId-thread-through
    - 27-06-cascade-delete-doc
tech_stack:
  added: []
  patterns: [versioned-drizzle-migration, additive-nullable-column]
key_files:
  created:
    - drizzle/migrations/0010_chunks_document_fk.sql
    - drizzle/migrations/meta/0010_snapshot.json
  modified:
    - drizzle/migrations/meta/_journal.json
    - src/lib/db/schema.ts
    - src/lib/knowledge-base/ingest.ts
decisions:
  - "Migration applied via `pnpm db:migrate` (not `drizzle-kit push`) — matches Phase 26 versioned-migration convention. Plan wording corrected during execution."
  - "documentId column is nullable for backward compatibility with chunks inserted before this migration — existing rows get NULL, no backfill required (CONTEXT D-04)"
  - "ingestDocument() accepts optional documentId via IngestParams — caller (worker) supplies it from BullMQ job.data; standalone callers may omit"
  - "ON DELETE CASCADE means deleting a kb_documents row cascades to its chunks — eliminates the metadata->>'source' string-match cleanup pattern"
metrics:
  duration_seconds: 193
  completed_date: "2026-05-08T07:30:00Z"
  tasks_completed: 3
verification:
  command: "pnpm db:migrate"
  applied_to: "Neon prod (DATABASE_URL)"
  evidence: |
    User ran `pnpm db:migrate` against live Neon prod. `psql "$DATABASE_URL" -c "\\d knowledge_chunks"` confirmed:
      - column: `document_id | uuid |` (nullable)
      - index: `knowledge_chunks_document_id_idx btree (document_id)`
      - constraint: `knowledge_chunks_document_id_kb_documents_id_fk FOREIGN KEY (document_id) REFERENCES kb_documents(id) ON DELETE CASCADE`
checkpoint:
  type: human-verify
  reason: "Destructive gate — schema migration to live Neon prod DB"
  resolved_by: "operator approval + post-migration psql verification"
---

# Plan 27-02 Summary

## Goal

Add `knowledge_chunks.document_id` FK to `kb_documents(id)` ON DELETE CASCADE so per-document delete (KB-API-08) cleanly cascades chunk rows. Extend `ingestDocument()` to accept an optional `documentId` so the worker can persist it on chunks.

## What Was Built

### 1. Schema change (`src/lib/db/schema.ts`)

Added `documentId` column on `knowledgeChunks` table with FK to `kbDocuments.id` ON DELETE CASCADE, plus a btree index `knowledge_chunks_document_id_idx`:

```ts
documentId: uuid("document_id")
  .references(() => kbDocuments.id, { onDelete: "cascade" }),
```

### 2. Versioned migration

`drizzle/migrations/0010_chunks_document_fk.sql`:

```sql
ALTER TABLE "knowledge_chunks" ADD COLUMN "document_id" uuid;
ALTER TABLE "knowledge_chunks" ADD CONSTRAINT "knowledge_chunks_document_id_kb_documents_id_fk"
  FOREIGN KEY ("document_id") REFERENCES "public"."kb_documents"("id") ON DELETE cascade;
CREATE INDEX "knowledge_chunks_document_id_idx" ON "knowledge_chunks" USING btree ("document_id");
```

Snapshot + journal idx 10 entry generated via `pnpm db:generate`.

### 3. `ingestDocument()` extension (`src/lib/knowledge-base/ingest.ts`)

```ts
export interface IngestParams {
  // ...
  documentId?: string  // optional for backwards compatibility
}
```

Destructured from params and passed into the `knowledgeChunks` insert as `documentId ?? null`. Plan 27-03 wires the worker to supply this from BullMQ `job.data`.

## Commits

- `0f107b3` — feat(27-02): add documentId FK column to knowledgeChunks schema and extend ingestDocument
- `aa0b7a9` — feat(27-02): generate migration 0010_chunks_document_fk for knowledge_chunks.document_id FK
- `9a757f2` — chore: merge 27-02 worktree (schema + migration 0010)

## Verification

Migration applied to deployed Neon prod via `pnpm db:migrate` (operator-run, post-merge to main). `psql "$DATABASE_URL" -c "\d knowledge_chunks"` confirmed the column, index, and FK constraint are live.

## Deviations from Plan

- **Command:** Plan 27-02 task 3 specified `pnpm drizzle-kit push`. Project convention (Phase 26) and `package.json`'s `db:migrate` script use the versioned-migration runner (`tsx scripts/migrate.ts`) — this is the correct command for tracked migrations. Caught at the destructive-gate checkpoint; the operator ran `pnpm db:migrate` instead. PLAN.md should be updated to reflect this for future reference.

## Anti-Patterns Captured

- **Worktree commits don't reach main automatically** — same root cause as Phase 26's initial migration miss. The migration files lived only in the worktree until the orchestrator merged the worktree branch back. Without that merge step, `pnpm db:migrate` runs as a no-op (clean exit) because the migration files aren't in the working tree it scans.
