# Progress

> Last updated: 2026-04-20

## Current Status

v1.5 Knowledge Base milestone in progress. Phase 25 (Embedding + Ingestion Engine Alignment) just finished — all 7 KB-INGEST requirements met, 31/31 KB tests green, migration 0007 applied to Neon dev + prod. Awaiting close-out on 2 deferred UAT items (live NIM smoke + live-DB ingest E2E — both scoped to Phase 26/27 by design).

## Recently Completed

- **Phase 25: Embedding + Ingestion Engine Alignment** — 6 plans, 5 waves, 31/31 tests green
  - Migration 0007: `knowledge_chunks.embedding` → `vector(1024)`, adds `documentCount`/`lastIngestedAt` to `knowledge_bases` (applied to Neon dev + prod)
  - `embed(texts, userId)` / `embedQuery(text, userId)` rewrite — internal credential resolution, throws `MissingCredentialError`, 429 retry 1s/2s/4s × 3
  - 4 Buffer→string extractors (`pdf-parse@^2`, `mammoth@^1.12`) with typed `DocumentExtractionError`; 10 real fixtures (64KB) covering plain/unicode/empty/corrupt
  - `ingestDocument()` — first `db.transaction` call site in codebase, narrow tx with IDOR guard, network I/O outside tx
  - Code review: 0 critical, 3 warning (defense-in-depth), 6 info
- **v1.5 milestone initialized** — PROJECT.md, 45 REQ-IDs in REQUIREMENTS.md, 6-phase roadmap (25→29 linear + 30 parallel)

## In Progress

- **Phase 25 close-out** — awaiting human sign-off on 2 deferred UAT items (`25-HUMAN-UAT.md`)

## Up Next

- **Phase 26: Worker** — BullMQ `kb-ingest` queue, wiring `ingestDocument()` behind worker job
- **Phase 27: HTTP route** — rewrite `/api/knowledge-base/ingest/route.ts` to call `ingestDocument()` directly; delete `embedTexts`/`extractTextFromFile` shims
- **Phase 28 → 29** — continue linear v1.5 track
- **Phase 30: `@logic-md/mcp` npm publish** — parallel track, non-blocking
