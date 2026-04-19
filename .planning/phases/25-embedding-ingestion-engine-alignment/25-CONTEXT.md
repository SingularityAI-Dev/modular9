# Phase 25: Embedding + Ingestion Engine Alignment - Context

**Gathered:** 2026-04-19
**Status:** Ready for planning

<domain>
## Phase Boundary

Pure, tested functions that take a document buffer, extract text (PDF / DOCX / MD / TXT), chunk it via the existing chunker, embed via NVIDIA NIM into 1024-dim vectors, and persist transactionally. The 1536→1024 schema mismatch is resolved; `knowledge_bases` tracks `documentCount` + `lastIngestedAt`. No HTTP, no UI, no queue — just the core engine.

The schema flip is a one-time, intentional data loss (existing `knowledge_chunks` rows are wiped) because no real ingestion has occurred yet.

</domain>

<decisions>
## Implementation Decisions

### embed() API shape

- **D-01:** New `embed(texts: string[], userId: string): Promise<number[][]>` in `src/lib/knowledge-base/embeddings.ts` replaces the existing `embedTexts(texts, apiKey)` entry point. `embed()` resolves the NVIDIA credential internally via the same `encryptedCredentials` lookup + `decryptApiKey` pattern already used in `retriever.ts`.
- **D-02:** `embed()` throws `MissingCredentialError("nvidia", userId)` when the user has no `encryptedCredentials` row for `provider='nvidia'`. The error class already exists in `src/lib/execution/errors.ts` — reuse it.
- **D-03:** Batch failures **throw** (do not swallow). Any failed batch bubbles up to the caller so the ingest transaction rolls back. This reverses the existing `embedTexts()` behavior which returns `[]` for failed batches — that behavior was appropriate for background retrieval, not for transactional ingest.
- **D-04:** 429 retry policy: **3 attempts, exponential backoff 1s / 2s / 4s**. After the third failure, throw. Matches the Phase 26 worker-level retry policy (same cap, same backoff shape) so the worker's job retry is the second-order safety net.
- **D-05:** `embedQuery()` also migrates to the userId signature for API consistency: `embedQuery(text: string, userId: string): Promise<number[]>`. `src/lib/knowledge-base/retriever.ts` is refactored to call the new `embedQuery(query, userId)` and stop doing its own credential lookup. Retriever's existing `MissingCredentialError`-style warning path changes to let the error propagate (current behavior: silently returns empty chunks on missing key — that was a retrieval-time design choice we are intentionally tightening).

### Migration numbering

- **D-06:** Migrations renumber to `0007_kb_dim_1024.sql` (schema flip) and `0008_kb_documents.sql` (new table, lands in Phase 26). The highest existing migration is `0006_tan_thunderbolts.sql`, so the next free slot is `0007`, not `0008`. Drizzle's sequential migration runner will break on gaps — renumbering is mandatory.
- **D-07:** Downstream docs (`PROJECT.md`, `REQUIREMENTS.md`, `ROADMAP.md`, `STATE.md`, `.planning/phases/25-*/`) must all reflect `0007` / `0008`. The earlier `0008_kb_dim_1024.sql` / `0009_kb_documents.sql` labels written during v1.5 milestone kickoff are superseded by this decision.

### Schema migration approach (1536 → 1024)

- **D-08:** `0007_kb_dim_1024.sql` uses the **DELETE + DROP COLUMN + ADD COLUMN** pattern:
  ```sql
  DELETE FROM knowledge_chunks;
  ALTER TABLE knowledge_chunks DROP COLUMN embedding;
  ALTER TABLE knowledge_chunks ADD COLUMN embedding vector(1024) NOT NULL;
  ```
  Rationale: `ALTER COLUMN ... TYPE vector(1024)` cannot transform rows because there is no valid cast between different pgvector dimensions. DROP + ADD is the most honest signal that rows are intentionally lost. The `knowledge_chunks_kb_id_idx` index survives because it indexes `knowledge_base_id`, not `embedding`.
- **D-09:** Same migration also adds the `knowledge_bases` counter columns required by KB-INGEST-02:
  ```sql
  ALTER TABLE knowledge_bases ADD COLUMN document_count integer DEFAULT 0 NOT NULL;
  ALTER TABLE knowledge_bases ADD COLUMN last_ingested_at timestamp;
  ```
  Bundling both schema changes in one migration keeps the schema-drift surface minimal.
- **D-10:** The Drizzle custom `vector` type in `src/lib/db/schema.ts` (lines 15-18) is updated in-phase from returning `'vector(1536)'` to `'vector(1024)'`. This keeps schema-as-code and DB in sync; `drizzle-kit generate` must show no drift after the migration is authored. Do NOT parameterize the custom type — that's v1.6 multi-dim work.
- **D-11:** Column order shift from DROP+ADD is acceptable — no production code relies on `knowledge_chunks` column order (Drizzle-generated SELECTs use explicit field lists).

### Extractor fixture strategy

- **D-12:** Commit **small real samples** to `tests/fixtures/kb/`:
  - `plain.pdf`, `plain.docx` — baseline happy path
  - `unicode.pdf`, `unicode.docx` — UTF-8 integrity (accented chars, em-dashes, emoji)
  - `empty.pdf`, `empty.docx` — extractor must return `""` without throwing
  - `corrupt.pdf` (random bytes with `.pdf` extension) — extractor must throw a typed error rather than crash the worker
  - `plain.md`, `plain.txt` — simple strings for passthrough extractors
  Keep total fixture size under ~200KB. These are checked into the repo under `tests/fixtures/kb/`.
- **D-13:** Malformed / corrupt buffer case is in scope for this phase (not deferred): each extractor wraps its library call in try/catch and throws a new `DocumentExtractionError(mimeType, cause)` (create this error class in `src/lib/knowledge-base/extract/errors.ts`). This lets `ingestDocument()` roll back cleanly and Phase 26's worker surface a useful error message in `kb_documents.errorMessage`.
- **D-14:** Tests run via `pnpm test src/lib/knowledge-base` — Vitest. Fixtures loaded via `fs.readFileSync(path.join(__dirname, '../../tests/fixtures/kb/...'))`. No per-test fixture regeneration.

### Claude's Discretion

- Exact `DocumentExtractionError` message wording
- Whether to expose a single `ingest` module-level facade or keep each extractor's default export explicit in `src/lib/knowledge-base/extract/index.ts`
- Batch size inside `embed()` (existing `BATCH_LIMIT = 50` is probably fine; leave unchanged unless integration testing shows NIM prefers larger)
- Test organization — one file per extractor vs one file per concern (embed, chunk, extract, ingest)
- Whether `ingestDocument()` takes `(mimeType, buffer)` or `({buffer, mimeType})` — both are acceptable; plan doc shows object form

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Source plan (authoritative for phase scope)
- `docs/prompts/gsd-plan-knowledge-base-v1.5-revised.md` §Phase 1 — the reality-check table, non-negotiables, and Phase 1 task list. Note: the section label says "Phase 1" — that corresponds to this project's Phase 25 after continuous renumbering.

### Milestone artifacts
- `.planning/PROJECT.md` — milestone goal, out-of-scope items
- `.planning/REQUIREMENTS.md` §Ingest Engine — KB-INGEST-01..07 as written
- `.planning/ROADMAP.md` §Phase 25 — goal, success criteria, dependency notes
- `.planning/STATE.md` §Accumulated Context — v1.5 roadmap decisions, pre-flight blockers

### Existing code touchpoints
- `src/lib/knowledge-base/embeddings.ts` — current `embedTexts` / `embedQuery`, will be rewritten
- `src/lib/knowledge-base/chunker.ts` — `chunkText()` kept unchanged; re-read to confirm public signature
- `src/lib/knowledge-base/retriever.ts` — current NVIDIA credential lookup pattern; refactored to call new `embedQuery(text, userId)`
- `src/lib/db/schema.ts` — custom `vector` type (lines 15-18), `knowledgeBases` table (line 160), `knowledgeChunks` table (line 173)
- `src/lib/execution/errors.ts` — `MissingCredentialError` class, reused verbatim
- `src/workers/execution.worker.ts` §KB branch (lines 482-500) — confirms the `KBRetrievalConfig` contract that Phase 28 UI will persist
- `drizzle/migrations/meta/_journal.json` — migration index; new migration must append, not insert

### Prior-milestone decisions relevant here
- `.planning/milestones/v1.4-phases/22-operational-foundation/22-CONTEXT.md` — OPS-03 sentinel-userId discipline (applies in Phase 27 API routes, not this phase)

### No external specs
- No ADRs exist yet for KB. Decisions D-01..D-14 above are the canonical source.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets

- **`src/lib/knowledge-base/chunker.ts`** — `chunkText(text): string[]`. Paragraph-aware, 2048 chars / 200 overlap. Kept unchanged per D-12 in milestone decisions; re-exported as-is.
- **`src/lib/knowledge-base/retriever.ts`** — Reference implementation of NVIDIA credential lookup (`encryptedCredentials` where `provider='nvidia'` → `decryptApiKey`). Extract this lookup into a shared helper `getNvidiaApiKey(userId)` inside `embeddings.ts` and call from both `embed()` and `embedQuery()`.
- **`src/lib/execution/errors.ts`** — `MissingCredentialError(provider, userId)` class. Constructor signature + message format already match what Phase 25 needs.
- **`src/lib/crypto.ts`** — `decryptApiKey(encryptedKey)`. Already used by `retriever.ts`; no changes.
- **`src/lib/db/schema.ts`** — Drizzle `customType` factory pattern for `vector()`. Only the hardcoded dim string changes.

### Established Patterns

- **Lazy initialization for external resources** (see `src/lib/execution/queue.ts` `_queue` pattern) — not needed for `embed()` since it's a pure function, but worth knowing for Phase 26's queue work.
- **Transactional writes via Drizzle** — `db.transaction(async (tx) => { ... })`. `ingestDocument()` wraps extract → chunk → embed → insert chunks → UPDATE knowledge_bases in a single transaction. If any step throws, all writes roll back.
- **Server-side-only helpers** — every file in `src/lib/knowledge-base/` is server-only (imports `fetch` from Node, `db` from Drizzle). Adding `'server-only'` import at top of new files is project convention.

### Integration Points

- **Phase 26 consumes `ingestDocument()`** — the new BullMQ `kb-ingest` worker calls it inside the job handler.
- **Worker KB branch** already calls `retrieveKnowledgeContext` from `src/lib/knowledge-base/retriever.ts`. Phase 25's retriever refactor must preserve that import shape and return type.
- **Migration 0007 runs before `ingestDocument()` is used** — no in-code migration-status check needed; Drizzle apply runs once at deploy time.
- **`encryptedCredentials` rows for NVIDIA** — users must have an NVIDIA key saved in `/settings/api-keys` before they can ingest. This is an existing app capability; Phase 25 only surfaces the failure mode (`MissingCredentialError`).

</code_context>

<specifics>
## Specific Ideas

- The name `embed()` (not `embedTexts`) is preferred in the new public API — shorter, more idiomatic, matches the naming cadence of `chunkText`, `extractText`.
- Error messages thrown from extractors should include the mime type (e.g., `"Failed to extract text from application/pdf: [cause]"`) so Phase 26 can surface them in `kb_documents.errorMessage` without further formatting.
- The DELETE in migration 0007 must run before the DROP COLUMN (pgvector DROP COLUMN on non-empty data triggers a cascading index rebuild which, for `vector(1536)`, is a waste). Order matters.

</specifics>

<deferred>
## Deferred Ideas

- Parameterized Drizzle `vector()` custom type (accept `dim` arg) — v1.6 multi-dim (KB-V16-01). Not in Phase 25.
- Token-aware chunking via tiktoken — v1.6 (KB-V16-05). Chunker stays character-based for v1.5.
- Extract-from-URL as a separate extractor module — Phase 27 uses existing Firecrawl connector pattern; no Phase 25 change needed.
- OCR fallback for empty-text PDFs — v2 (KB-V2-01). `empty.pdf` fixture tests extractor-returns-empty-string behavior only; downstream logic (warn user / skip chunking / still mark indexed) is a Phase 26/27 concern.
- Parallel embedding requests (multiple batches in flight) — micro-optimization. v1.5 uses sequential batches as `embedTexts` does today.
- Progress events mid-ingest (`"embedded chunks 0-49 of 120"`) — Phase 26 SSE concern, not Phase 25.

### Reviewed Todos (not folded)

None — zero pending todos matched Phase 25 (via `todo match-phase 25`).

</deferred>

---

*Phase: 25-embedding-ingestion-engine-alignment*
*Context gathered: 2026-04-19*
