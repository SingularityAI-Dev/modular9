# Phase 25: Embedding + Ingestion Engine Alignment - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in 25-CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-04-19
**Phase:** 25-embedding-ingestion-engine-alignment
**Areas discussed:** embed() API shape, Migration numbering, Schema migration approach, Extractor fixture strategy

---

## embed() API shape

### Signature

| Option | Description | Selected |
|--------|-------------|----------|
| userId | `embed(texts, userId)` — reads credentials internally. Matches plan. | ✓ |
| apiKey | `embed(texts, apiKey)` — caller resolves credential. Existing pattern. | |
| Both overloaded | Keep `embedTexts(apiKey)` + add `embed(userId)` wrapper. | |

**User's choice:** userId
**Notes:** Caller shielded from credential plumbing; retriever will also migrate.

### Batch-failure handling

| Option | Description | Selected |
|--------|-------------|----------|
| Throw | Any batch failure throws; caller's transaction rolls back. | ✓ |
| Swallow + return empty arrays | Preserve existing behavior, caller detects empty arrays. | |

**User's choice:** Throw
**Notes:** Aligns with "transactional all-or-nothing per doc" non-negotiable.

### 429 retry policy

| Option | Description | Selected |
|--------|-------------|----------|
| 3 attempts, exp backoff 1s/2s/4s | Matches Phase 26 worker retry cadence. | ✓ |
| 5 attempts, up to 30s | More patient; adds latency when upstream broken. | |
| No retry | Caller handles retry at job level. | |

**User's choice:** 3 attempts, exp backoff 1s/2s/4s
**Notes:** Symmetric with Phase 26 worker policy for defense-in-depth.

### embedQuery signature

| Option | Description | Selected |
|--------|-------------|----------|
| Refactor both | `embedQuery(text, userId)`; retriever migrates. | ✓ |
| Leave retriever alone | Only `embed()` moves to userId. | |

**User's choice:** Refactor both
**Notes:** Consistent KB API; retriever's silent-empty-on-missing-key path tightens to propagate the error.

---

## Migration numbering

| Option | Description | Selected |
|--------|-------------|----------|
| Renumber to 0007/0008 | Fills next-free slots; Drizzle migration runner stays happy. | ✓ |
| Keep 0008/0009, reserve empty 0007 | Preserves earlier-locked names with a no-op placeholder. | |
| Keep 0008/0009, 0007 added later | Leaves a gap — Drizzle will fail on apply. | |

**User's choice:** Renumber to 0007/0008
**Notes:** Supersedes the `0008_kb_dim_1024.sql` / `0009_kb_documents.sql` labels locked during milestone kickoff. Downstream docs (PROJECT.md, REQUIREMENTS.md, ROADMAP.md, STATE.md) must be updated to reflect 0007/0008.

---

## Schema migration approach

### 0007 reshape strategy

| Option | Description | Selected |
|--------|-------------|----------|
| DELETE + DROP COLUMN + ADD COLUMN | Explicit data loss; index on `kb_id` survives; column moves to last position. | ✓ |
| TRUNCATE + ALTER USING NULL | Preserves column order but pgvector may reject NULL for NOT NULL column. | |
| DROP TABLE + CREATE TABLE | Nuclear; drops index too. | |

**User's choice:** DELETE + DROP COLUMN + ADD COLUMN
**Notes:** Most honest signal that rows are intentionally lost. Column order shift is acceptable — Drizzle SELECTs use explicit field lists.

### Drizzle custom-type update

| Option | Description | Selected |
|--------|-------------|----------|
| Flip 1536 → 1024 in same phase | Schema and DB stay in sync; no drift. | ✓ |
| Parameterize customType | Future-proofs for multi-dim; out of phase scope. | |

**User's choice:** Flip 1536 → 1024 in same phase
**Notes:** Parameterization deferred to v1.6 multi-dim work.

---

## Extractor fixture strategy

### Fixture source material

| Option | Description | Selected |
|--------|-------------|----------|
| Commit small real samples | Real PDFs + DOCXs <50KB each in tests/fixtures/kb/; ~200KB total. | ✓ |
| Generate synthetic at test time | Zero repo cost; tests slower, only covers formats we know to generate. | |
| Mock extractor libraries | Fastest; tests the mock, not the real extraction. | |

**User's choice:** Commit small real samples
**Notes:** Real edge cases (headers, tables, unicode) caught; real extractor quirks surface in CI.

### Edge cases covered

| Option | Description | Selected |
|--------|-------------|----------|
| Plain text doc (baseline) | Happy path. | ✓ |
| Unicode / non-ASCII | UTF-8 integrity. | ✓ |
| Empty / near-empty doc | Extractor returns empty string, not throw. | ✓ |
| Malformed / corrupt buffer | Extractor throws typed error, not crash worker. | ✓ |

**User's choice:** All four
**Notes:** Malformed case pulled in-scope via the new `DocumentExtractionError` class; enables Phase 26 worker to surface clean error messages.

---

## Claude's Discretion

- Exact `DocumentExtractionError` message wording
- Whether to expose a module-level facade in `src/lib/knowledge-base/extract/index.ts` or keep extractors' explicit default exports
- `BATCH_LIMIT = 50` — keep unchanged unless NIM integration tests suggest otherwise
- Test file organization — one per extractor or one per concern
- `ingestDocument({buffer, mimeType})` vs `ingestDocument(mimeType, buffer)` argument shape

## Deferred Ideas

- Parameterized Drizzle vector type — v1.6 multi-dim
- Token-aware chunking — v1.6
- OCR fallback for empty PDFs — v2
- Parallel embedding requests — micro-optimization, v1.5 stays sequential
- Mid-ingest progress events — Phase 26 concern
