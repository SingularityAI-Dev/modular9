---
phase: 25-embedding-ingestion-engine-alignment
verified: 2026-04-19T19:20:00Z
status: human_needed
score: 7/7 must-haves verified
overrides_applied: 0
human_verification:
  - test: "Live NVIDIA NIM smoke test — call embed([text], userId) against a real NVIDIA key and assert the returned inner array is exactly 1024 floats"
    expected: "embed(['hello world'], userId) resolves to number[][] with [0].length === 1024; written to knowledge_chunks.embedding without pgvector dim mismatch"
    why_human: "Automated tests mock the NIM fetch with a synthetic 1024-dim response. The real endpoint's output shape can only be validated end-to-end with a valid API key against the production NIM. Explicitly listed in VALIDATION.md Manual-Only and flagged by the user — can be deferred to the first real ingest during Phase 26/27 UAT."
  - test: "Post-migration live-DB smoke (UAT)"
    expected: "First real ingest against Neon prod succeeds: chunk rows land in knowledge_chunks with vector(1024) column, knowledge_bases.documentCount increments, knowledge_bases.lastIngestedAt is set to NOW(), and a subsequent retrieve returns the ingested chunks"
    why_human: "Migration 0007 was applied to Neon prod (ep-still-queen-a4uwcwdx) with human approval on 2026-04-19 per 25-01-SUMMARY Apply Evidence. Apply evidence covers schema shape (\\d output) and zero rows. A real end-to-end ingest through the Phase 25 engine against the live prod schema is still untested because Phase 25 has no route/worker — that happens in Phases 26/27."
---

# Phase 25: Embedding + Ingestion Engine Alignment — Verification Report

**Phase Goal:** The ingestion engine is a set of pure, tested functions that take a document buffer, extract text, chunk it, embed via NVIDIA NIM into 1024-dim vectors, and persist transactionally. The 1536→1024 schema mismatch is resolved, `knowledge_bases` tracks document and ingest timestamps, and every primitive is unit-tested against fixtures. No HTTP, no UI, no queue — just the core engine.

**Verified:** 2026-04-19T19:20:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths (Roadmap Success Criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Migration `0007_kb_dim_1024.sql` is applied and `knowledge_chunks.embedding` is `vector(1024)` (KB-INGEST-01) | VERIFIED | `drizzle/migrations/0007_kb_dim_1024.sql` exists with `ADD COLUMN "embedding" vector(1024) NOT NULL`; `_journal.json` idx 7 `tag: "0007_kb_dim_1024"`; 25-01-SUMMARY §Apply Evidence documents apply to Neon prod `ep-still-queen-a4uwcwdx` + dev branch `ep-twilight-night-a4rhi0cd` with `\d knowledge_chunks` returning `embedding | vector(1024)` |
| 2 | `knowledge_bases` has `documentCount int default 0` and `lastIngestedAt timestamp` columns (KB-INGEST-02) | VERIFIED | `schema.ts:169-170` declares both; migration 0007 `ALTER TABLE knowledge_bases ADD COLUMN "document_count" integer DEFAULT 0 NOT NULL` + `ADD COLUMN "last_ingested_at" timestamp`; apply evidence in 25-01-SUMMARY |
| 3 | `embed([text], userId)` returns `number[][]` each inner length = 1024; throws `MissingCredentialError` when no key (KB-INGEST-03) | VERIFIED (mocked) | `embeddings.ts:82` `embed()` signature matches; `embed.test.ts:46` asserts `vectors[0]).toHaveLength(1024)`; `embed.test.ts` MissingCredentialError test passes; `RETRY_DELAYS_MS = [1000, 2000, 4000]` enforces 429 backoff. **Live NIM 1024-dim check routed to human_verification** (see below) |
| 4 | `ingestDocument({kbId, userId, sourceRef, buffer, mimeType})` persists 1024-dim chunks and increments counters; failures roll back (KB-INGEST-06, KB-INGEST-05) | VERIFIED (mocked) | `ingest.ts:36-88` composes extract→chunk→embed→tx; IDOR guard at `ingest.ts:60-62` via `eq(kbId) AND eq(userId)`; counter update uses `sql` expressions for atomic increment (`ingest.ts:80-81`); `ingest.test.ts` 6/6 tests cover happy path, empty-doc short-circuit, IDOR guard, MissingCredentialError rollback, 429 exhaustion rollback, counter SQL shape |
| 5 | `pnpm test src/__tests__/knowledge-base --run` passes; chunker unchanged (KB-INGEST-07, KB-INGEST-04) | VERIFIED | Verifier re-ran the suite: **7 files / 31 passed / 0 failed / 3.07s**. Chunker public API (`chunkText`, `findBestSplit`, `extname`) unchanged per Plan 03 regression guard (7/7 tests pin the contract). CONTEXT.md D-14 wording says `pnpm test src/lib/knowledge-base` (zero matches) — **flagged for documentation cleanup, non-blocking** |

**Score:** 5/5 truths verified (automated). 2 truths have residual live-service components routed to `human_verification`.

### Required Artifacts

All artifacts across 6 plans verified via `gsd-tools verify artifacts` — **19/19 passed, zero issues**:

| Plan | Artifact | Status |
|------|----------|--------|
| 25-01 | `src/lib/db/schema.ts` (vector(1024) + counter columns) | VERIFIED |
| 25-01 | `drizzle/migrations/0007_kb_dim_1024.sql` | VERIFIED |
| 25-01 | `drizzle/migrations/meta/_journal.json` (idx 7 tag) | VERIFIED |
| 25-02 | `package.json` (pdf-parse ^2.4.5, mammoth ^1.12.0; no @types/pdf-parse) | VERIFIED |
| 25-02 | `src/lib/knowledge-base/embeddings.ts` | VERIFIED |
| 25-02 | `src/lib/knowledge-base/retriever.ts` (no encryptedCredentials, no decryptApiKey) | VERIFIED |
| 25-02 | `src/__tests__/knowledge-base/embed.test.ts` (5 tests) | VERIFIED |
| 25-02 | `src/__tests__/knowledge-base/_helpers.ts` | VERIFIED |
| 25-03 | `src/__tests__/knowledge-base/chunk.test.ts` (7 regression tests) | VERIFIED |
| 25-04 | `src/lib/knowledge-base/extract/{errors,pdf,docx,markdown,text,index}.ts` (6 files) | VERIFIED |
| 25-04 | `src/lib/knowledge-base/chunker.ts` (shim over extractByMime; legacy PDF helpers removed) | VERIFIED |
| 25-05 | `src/lib/knowledge-base/ingest.ts` (ingestDocument composer) | VERIFIED |
| 25-05 | `src/__tests__/knowledge-base/ingest.test.ts` (6 tests) | VERIFIED |
| 25-06 | `25-06-SUMMARY.md` (KB-INGEST coverage table + threat closure + D-14 flag) | VERIFIED |

Fixtures: 10/10 present under `tests/fixtures/kb/` (plain/unicode/empty/corrupt × pdf,docx + plain.md + plain.txt). **Size: 64 KB** (`du -sk`) — well under D-12's 200 KB budget.

### Key Link Verification (manual grep — automated verifier had regex-escape false negatives)

| From | To | Pattern | Status |
|------|-----|---------|--------|
| `schema.ts` | `0007_kb_dim_1024.sql` | `vector(1024)` | WIRED (2 matches in schema, 1 in migration) |
| `0007_kb_dim_1024.sql` | Neon / local Postgres | `ALTER TABLE knowledge_chunks ADD COLUMN "embedding" vector(1024) NOT NULL` | WIRED (applied per 25-01-SUMMARY Apply Evidence) |
| `embeddings.ts` | `errors.ts` | `MissingCredentialError` import | WIRED |
| `embeddings.ts` | `schema.ts (encryptedCredentials)` | `encryptedCredentials` + `provider="nvidia"` | WIRED (4 matches) |
| `retriever.ts` | `embeddings.ts` | `embedQuery(query, userId)` | WIRED (2 matches; no internal credential lookup remains) |
| `chunk.test.ts` | `chunker.ts` | `import { chunkText }` | WIRED (1 match) |
| `extract/pdf.ts` | `pdf-parse` | `new PDFParse({data}).getText()` + `parser.destroy()` in finally | WIRED |
| `extract/docx.ts` | `mammoth` | `mammoth.extractRawText({buffer})` | WIRED (1 match) |
| `chunker.ts` | `extract/index.ts` | `extractByMime` via extension→mime mapping | WIRED |
| `ingest.ts` | `extract/index.ts` | `extractByMime(mimeType, buffer)` | WIRED |
| `ingest.ts` | `chunker.ts` | `chunkText(text)` | WIRED |
| `ingest.ts` | `embeddings.ts` | `await embed(chunks, userId)` | WIRED (line 54) |
| `ingest.ts` | Drizzle | `db.transaction(async (tx) => ...)` | WIRED (line 57) |
| route.ts | `chunker.ts` + `embeddings.ts` | `extractTextFromFile` + `embedTexts` shims | WIRED (both imports resolve — `pnpm build` green for Next.js app) |

**Pitfall 4 guardrail confirmed:** `embed()` is awaited on line 54 of `ingest.ts`, `db.transaction` opens on line 57 — network I/O strictly precedes tx open.

### Data-Flow Trace (Level 4)

| Artifact | Data Source | Produces Real Data | Status |
|----------|-------------|--------------------|--------|
| `ingestDocument()` | `extractByMime` (real pdf-parse/mammoth libs), `chunkText` (pure), `embed()` (real NIM fetch) | Yes (runtime) — tests use mocks, production hits live NIM | FLOWING (confirmed in tests with mocked NIM; live flow pending Phase 26/27 wiring) |
| `retriever.ts::retrieveKnowledgeContext` | `embedQuery(query, userId)` → `db.execute(pgvector SQL)` | Yes — unchanged public signature; workers consume this result | FLOWING |
| `chunk.test.ts` assertions | `chunkText` (real implementation, not mocked) | Yes — tests exercise the frozen chunker directly | FLOWING |
| `extract.*.test.ts` assertions | Real pdf-parse/mammoth against real fixtures under `tests/fixtures/kb/` | Yes — 13 tests hit real libs with real 512-byte+ fixtures | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Phase 25 test suite passes | `pnpm test src/__tests__/knowledge-base --run` | 7 files / 31 passed / 0 failed / 3.07s | PASS |
| Fixture files exist and are under budget | `ls tests/fixtures/kb/ && du -sk tests/fixtures/kb/` | 10/10 files, 64 KB | PASS |
| schema.ts vector type = 1024 | `grep 'return "vector(1024)"' src/lib/db/schema.ts` | 1 match at schema.ts:18 | PASS |
| No stale vector(1536) refs | `grep "vector(1536)" src/lib/db/schema.ts` | 0 matches | PASS |
| Shim integrity (route still compiles) | `grep "embedTexts\|extractTextFromFile" src/app/api/knowledge-base/ingest/route.ts` | 4 matches (both imports + both call sites) | PASS |
| Pitfall 4 ordering | `awk '/await embed\(chunks/{print NR} /db\.transaction/{print NR}' ingest.ts` | embed line 54 < tx line 57 | PASS |

### Requirements Coverage

Every requirement declared in PLAN frontmatter is satisfied. REQUIREMENTS.md maps KB-INGEST-01..07 to Phase 25 — all claimed, no orphans.

| Req | Source Plan | Description | Status | Evidence |
|-----|-------------|-------------|--------|----------|
| KB-INGEST-01 | 25-01 | Migration `0007_kb_dim_1024.sql` flips vector(1536)→vector(1024), wipes existing rows | SATISFIED | migration file present; applied to Neon prod + dev branch per 25-01-SUMMARY Apply Evidence (user-approved destructive apply) |
| KB-INGEST-02 | 25-01 | `documentCount int default 0` + `lastIngestedAt timestamp` on knowledge_bases | SATISFIED | schema.ts:169-170; migration 0007 contains both ADD COLUMN statements |
| KB-INGEST-03 | 25-02 | `embed(texts[], userId) → number[][]` 1024-dim via NIM with 429 backoff; throws MissingCredentialError | SATISFIED (mocked) | `embeddings.ts:82`; RETRY_DELAYS_MS = [1000, 2000, 4000]; `embed.test.ts` 5/5 passing (happy path asserts 1024-dim; MissingCredentialError propagates). **Live NIM integration deferred to human_verification** |
| KB-INGEST-04 | 25-03 | Chunker unchanged — single source of truth, no rewrite | SATISFIED | chunker.ts:26 `export function chunkText` signature preserved; `findBestSplit` + `extname` preserved; Plan 03 regression guard (7/7 tests) locks the public contract |
| KB-INGEST-05 | 25-04 | Text extractors for PDF (pdf-parse), DOCX (mammoth), md, txt | SATISFIED | 6 files under `src/lib/knowledge-base/extract/`; 13/13 extract tests pass against 10 real fixtures; `DocumentExtractionError` typed boundary for V10 handling |
| KB-INGEST-06 | 25-05 | `ingestDocument({...})` routes by mime, chunks, embeds, persists chunks, updates counters transactionally | SATISFIED | `ingest.ts` composes the four primitives with network I/O OUTSIDE db.transaction; IDOR guard inside tx; atomic SQL-expr counter updates; 6/6 ingest tests pass |
| KB-INGEST-07 | 25-06 | Unit tests cover embed (mocked NIM), chunk (pure), each extractor against a fixture | SATISFIED | 31/31 tests passing across 7 files (embed 5, chunk 7, extract.pdf 4, extract.docx 4, extract.markdown 2, extract.text 3, ingest 6) |

### Anti-Patterns Scanned

| File | Pattern | Result |
|------|---------|--------|
| `src/lib/knowledge-base/ingest.ts` | TODO/FIXME/placeholder/stub | 0 matches |
| `src/lib/knowledge-base/embeddings.ts` | TODO/FIXME/placeholder/stub | 0 matches |
| `src/lib/knowledge-base/extract/*.ts` | TODO/FIXME/placeholder/stub | 0 matches |
| `src/lib/knowledge-base/chunker.ts` | TODO/FIXME/placeholder/stub | 0 matches |

No stubs, no hollow props, no empty returns in production paths. `embedTexts` shim is intentional (documented deletion in Phase 27); `extractTextFromFile` shim is intentional (documented deletion in Phase 27). IN-04 (shim swallows DocumentExtractionError) documented in REVIEW, tracked for Phase 27, not a Phase 25 defect.

### Code Review Findings (from 25-REVIEW.md)

- **Critical:** 0
- **Warning:** 3 (all defense-in-depth hardening, not blocking — WR-01 len-assertion, WR-02 fetch timeout, WR-03 dim-check). Treat as optional hardening during Phase 26 worker integration.
- **Info:** 6 (IN-01..IN-06 — IDOR-after-embed trade-off documented; retriever `any` cast; unreachable throw; shim swallow; pnpm comment drift; PDF page provenance)

None of these findings block Phase 25's success criteria. All are pre-flagged as informational or deferred by design.

### Human Verification Required

#### 1. Live NVIDIA NIM smoke test — 1024-dim output assertion

**Test:** Call `embed(["hello world"], userId)` against a real NVIDIA key (NIM `nv-embedqa-e5-v5`).
**Expected:** Returns `number[][]` where `result[0].length === 1024`.
**Why human:** Every automated test mocks `fetch` with a synthetic 1024-dim response body. The real endpoint's shape can only be validated end-to-end with a valid API key. Listed in VALIDATION.md Manual-Only and explicitly deferred by the user — can be folded into the first real ingest during Phase 26 worker or Phase 27 route UAT.

#### 2. First live ingest against Neon prod (schema fit test)

**Test:** After Phase 26 worker is in place, enqueue an ingest for a known-good PDF and watch the job progress through `queued → processing → indexed`.
**Expected:** `knowledge_chunks` rows land with `embedding` column accepting 1024-dim vectors (no pgvector dim-mismatch error); `knowledge_bases.documentCount` increments; `knowledge_bases.lastIngestedAt` is set to NOW().
**Why human:** Migration 0007 was applied to Neon prod `ep-still-queen-a4uwcwdx` with human approval per 25-01-SUMMARY Apply Evidence. Apply evidence covers `\d knowledge_chunks` + `\d knowledge_bases` + zero-row confirmation — **sufficient to declare KB-INGEST-01 + KB-INGEST-02 met in prod**. The end-to-end write path through `ingestDocument()` cannot be exercised against prod from Phase 25 alone because Phase 25 has no route/worker — that's the Phase 26/27 boundary.

### Gaps Summary

**No blocking gaps.** All 5 roadmap success criteria are met. All 7 KB-INGEST requirements are satisfied. All 19 plan artifacts exist and pass verifier checks. All 14 key links are wired (confirmed manually after automated verifier regex-escape false negatives). All 31 Phase 25 tests pass.

The status is `human_needed` (not `passed`) because two legitimate live-service verifications are outstanding:

1. **Live NIM 1024-dim smoke test** — user explicitly deferred; can be folded into Phase 26/27 UAT.
2. **Live-DB end-to-end ingest through `ingestDocument()`** — requires the Phase 26 worker or Phase 27 route to exercise. Prod schema is confirmed correct via `\d` output; the write path is only exercisable with a runnable entry point (out of Phase 25 scope by design).

**D-14 documentation cleanup** (CONTEXT.md says `pnpm test src/lib/knowledge-base` — matches zero files; correct command is `pnpm test src/__tests__/knowledge-base --run`) — flagged in 25-06-SUMMARY for a standalone `docs(25-context):` commit. Non-blocking for this verification.

---

*Verified: 2026-04-19T19:20:00Z*
*Verifier: Claude (gsd-verifier)*
