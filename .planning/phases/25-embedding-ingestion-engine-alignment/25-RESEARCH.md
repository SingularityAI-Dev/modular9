# Phase 25: Embedding + Ingestion Engine Alignment - Research

**Researched:** 2026-04-19
**Domain:** Document ingestion pipeline (extract → chunk → embed → persist) over Postgres + pgvector
**Confidence:** HIGH

## Summary

Phase 25 replaces an in-process Next.js route-handler pipeline with a pure, tested, transactional library module. Most infrastructure already exists: NVIDIA NIM embedder (`embeddings.ts`), chunker (`chunker.ts`), retriever (`retriever.ts`), credential decryption, Drizzle+postgres-js, pgvector. What must change is (a) dimension 1536→1024 via migration 0007, (b) two new `knowledge_bases` columns, (c) a rewritten `embed(texts, userId)` that resolves credentials internally and **throws** on failure, (d) real PDF/DOCX extractors (current PDF extractor is a regex-based fallback that will not survive real documents), (e) a transactional `ingestDocument()` composing all primitives, and (f) a fixture-backed Vitest suite.

Three frictions deserve explicit attention before planning:

1. **Vitest include path conflict.** `vitest.config.ts` `include: ["src/__tests__/**/*.test.ts"]` [VERIFIED: read vitest.config.ts]. CONTEXT.md success criterion #5 says `pnpm test src/lib/knowledge-base` passes — that command will match zero tests under the current config. Either tests live under `src/__tests__/knowledge-base/`, OR the include pattern gains `src/lib/knowledge-base/**/*.test.ts`, OR `pnpm test src/__tests__/knowledge-base` is the real invocation. This must be decided before Wave 0.

2. **No `db.transaction` call site exists anywhere in `src/`** [VERIFIED: grep `db\.transaction` returned zero matches]. `ingestDocument()` will be the first transactional write in the codebase. Drizzle's postgres-js driver supports it natively [CITED: orm.drizzle.team/docs/transactions] — `await db.transaction(async (tx) => { ... })` with automatic rollback on thrown errors — but there is no in-repo pattern to copy.

3. **pdf-parse v2 is not API-compatible with v1.** Training data overwhelmingly shows the v1 `pdf(buffer).then(r => r.text)` pattern. The current latest is `2.4.5` (published 2018-01-07 initially, v2 line active) with a breaking class-based API `new PDFParse({ data: buffer }).getText()` [VERIFIED: npm view pdf-parse + GitHub mehmet-kozan/pdf-parse]. The plan must pin v2 and use the v2 signature, OR pin `pdf-parse@1.1.1` and document why.

**Primary recommendation:** Add `pdf-parse@^2` and `mammoth@^1.12` to dependencies; build extractors as thin wrappers that throw `DocumentExtractionError`; write `embed()` and `ingestDocument()` as `server-only` pure functions; resolve the vitest include question in the first wave; wrap the whole ingest in `db.transaction` with counter increments inside the tx.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**embed() API shape**
- **D-01:** New `embed(texts: string[], userId: string): Promise<number[][]>` in `src/lib/knowledge-base/embeddings.ts` replaces the existing `embedTexts(texts, apiKey)` entry point. `embed()` resolves the NVIDIA credential internally via the same `encryptedCredentials` lookup + `decryptApiKey` pattern already used in `retriever.ts`.
- **D-02:** `embed()` throws `MissingCredentialError("nvidia", userId)` when the user has no `encryptedCredentials` row for `provider='nvidia'`. The error class already exists in `src/lib/execution/errors.ts` — reuse it.
- **D-03:** Batch failures **throw** (do not swallow). Any failed batch bubbles up to the caller so the ingest transaction rolls back. This reverses the existing `embedTexts()` behavior which returns `[]` for failed batches — that behavior was appropriate for background retrieval, not for transactional ingest.
- **D-04:** 429 retry policy: **3 attempts, exponential backoff 1s / 2s / 4s**. After the third failure, throw. Matches the Phase 26 worker-level retry policy (same cap, same backoff shape) so the worker's job retry is the second-order safety net.
- **D-05:** `embedQuery()` also migrates to the userId signature for API consistency: `embedQuery(text: string, userId: string): Promise<number[]>`. `src/lib/knowledge-base/retriever.ts` is refactored to call the new `embedQuery(query, userId)` and stop doing its own credential lookup. Retriever's existing `MissingCredentialError`-style warning path changes to let the error propagate (current behavior: silently returns empty chunks on missing key — that was a retrieval-time design choice we are intentionally tightening).

**Migration numbering**
- **D-06:** Migrations renumber to `0007_kb_dim_1024.sql` (schema flip) and `0008_kb_documents.sql` (new table, lands in Phase 26). The highest existing migration is `0006_tan_thunderbolts.sql`, so the next free slot is `0007`, not `0008`. Drizzle's sequential migration runner will break on gaps — renumbering is mandatory.
- **D-07:** Downstream docs (`PROJECT.md`, `REQUIREMENTS.md`, `ROADMAP.md`, `STATE.md`, `.planning/phases/25-*/`) must all reflect `0007` / `0008`. The earlier `0008_kb_dim_1024.sql` / `0009_kb_documents.sql` labels written during v1.5 milestone kickoff are superseded by this decision.

**Schema migration approach (1536 → 1024)**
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
- **D-10:** The Drizzle custom `vector` type in `src/lib/db/schema.ts` (lines 15-18) is updated in-phase from returning `'vector(1536)'` to `'vector(1024)'`. Do NOT parameterize the custom type — that's v1.6 multi-dim work.
- **D-11:** Column order shift from DROP+ADD is acceptable — no production code relies on `knowledge_chunks` column order.

**Extractor fixture strategy**
- **D-12:** Commit **small real samples** to `tests/fixtures/kb/`:
  - `plain.pdf`, `plain.docx` — baseline happy path
  - `unicode.pdf`, `unicode.docx` — UTF-8 integrity (accented chars, em-dashes, emoji)
  - `empty.pdf`, `empty.docx` — extractor must return `""` without throwing
  - `corrupt.pdf` (random bytes with `.pdf` extension) — extractor must throw a typed error rather than crash the worker
  - `plain.md`, `plain.txt` — simple strings for passthrough extractors
  - Keep total fixture size under ~200KB. Committed under `tests/fixtures/kb/`.
- **D-13:** Malformed / corrupt buffer case is in scope for this phase: each extractor wraps its library call in try/catch and throws a new `DocumentExtractionError(mimeType, cause)` (create this error class in `src/lib/knowledge-base/extract/errors.ts`).
- **D-14:** Tests run via `pnpm test src/lib/knowledge-base` — Vitest. Fixtures loaded via `fs.readFileSync(path.join(__dirname, '../../tests/fixtures/kb/...'))`.

### Claude's Discretion

- Exact `DocumentExtractionError` message wording
- Whether to expose a single `ingest` module-level facade or keep each extractor's default export explicit in `src/lib/knowledge-base/extract/index.ts`
- Batch size inside `embed()` (existing `BATCH_LIMIT = 50` is probably fine; leave unchanged unless integration testing shows NIM prefers larger)
- Test organization — one file per extractor vs one file per concern (embed, chunk, extract, ingest)
- Whether `ingestDocument()` takes `(mimeType, buffer)` or `({buffer, mimeType})` — both acceptable; plan doc shows object form

### Deferred Ideas (OUT OF SCOPE)

- Parameterized Drizzle `vector()` custom type (accept `dim` arg) — v1.6 multi-dim (KB-V16-01)
- Token-aware chunking via tiktoken — v1.6 (KB-V16-05). Chunker stays character-based for v1.5
- Extract-from-URL as a separate extractor module — Phase 27 uses existing Firecrawl connector pattern
- OCR fallback for empty-text PDFs — v2 (KB-V2-01)
- Parallel embedding requests — micro-optimization, deferred
- Progress events mid-ingest — Phase 26 SSE concern
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| KB-INGEST-01 | Migration `0007_kb_dim_1024.sql` alters `knowledge_chunks.embedding` from `vector(1536)` to `vector(1024)` and wipes all existing rows | D-08 pattern verified against pgvector docs; existing schema confirmed at `src/lib/db/schema.ts:173-188`; `0006_tan_thunderbolts.sql` confirmed as latest migration |
| KB-INGEST-02 | Migration adds `documentCount int default 0` and `lastIngestedAt timestamp` columns to `knowledge_bases` | D-09 bundles both ALTERs into 0007; current schema confirmed at `src/lib/db/schema.ts:160-171` |
| KB-INGEST-03 | `embed(texts[], userId) → number[][]` produces 1024-dim vectors via NVIDIA NIM `nv-embedqa-e5-v5`, batched (50 per call), with exponential backoff retry on 429; throws `MissingCredentialError` if no NVIDIA key | Existing `callNimApi` in `src/lib/knowledge-base/embeddings.ts:109-149` is correct; `MissingCredentialError` at `src/lib/execution/errors.ts:9-19`; credential lookup pattern at `src/lib/knowledge-base/retriever.ts:56-68` |
| KB-INGEST-04 | Existing chunker (`chunkText()` @ 2048 chars, 200 overlap, paragraph-aware) remains unchanged | Confirmed at `src/lib/knowledge-base/chunker.ts:24-65`; public signature `chunkText(text: string): string[]` |
| KB-INGEST-05 | Text extractors exist with `extractText(buffer: Buffer) → Promise<string>` signature for PDF (`pdf-parse`), DOCX (`mammoth`), markdown (passthrough), text (passthrough) | `pdf-parse@2.4.5` uses class-based API — breaking change from v1; `mammoth@1.12.0` uses `extractRawText({ buffer })`; neither currently in `package.json`; current PDF extractor in `chunker.ts:174-219` is a regex fallback that cannot ship for real PDFs |
| KB-INGEST-06 | `ingestDocument({kbId, userId, sourceRef, buffer, mimeType})` routes to the correct extractor by mime type, chunks, embeds, persists chunks, and updates `chunkCount` + `documentCount` + `lastIngestedAt` — transactional | Drizzle `db.transaction(async (tx) => ...)` is supported but has zero call sites in `src/` today — this is the first. Rollback is automatic on thrown errors [CITED: orm.drizzle.team/docs/transactions] |
| KB-INGEST-07 | Unit tests cover embed (mocked NIM), chunk (pure), and each extractor against a fixture file in `tests/fixtures/` | Vitest v3.2.4 installed; global `fetch` mocking pattern established in `src/__tests__/correctness/storyforge-auth.test.ts:7-21`; **`vitest.config.ts` include path does not currently match `src/lib/knowledge-base/**`** |
</phase_requirements>

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `pdf-parse` | `^2.4.5` | PDF text extraction from Buffer | [CITED: github.com/mehmet-kozan/pdf-parse] actively maintained v2 fork, class-based API, supports Node 20/22/24, no worker-thread config needed. Pins match Next.js 16 + Node 20+ target. |
| `mammoth` | `^1.12.0` | DOCX → raw text | [VERIFIED: npm view mammoth@1.12.0] Node-native, accepts `{ buffer }` directly, returns `{ value, messages }`. De-facto standard for server-side DOCX since 2013. |
| `drizzle-orm` | `^0.45.1` (installed) | Postgres access, transactions | [VERIFIED: package.json:44] Already in project. `db.transaction()` supported natively. |
| `postgres` | `^3.4.8` (installed) | postgres-js driver | [VERIFIED: package.json:55] Already in project. |
| `vitest` | `^3.2.4` (installed) | Test runner | [VERIFIED: package.json:94] Already in project; `globals: true` enabled so `describe`/`it`/`expect` don't need imports. |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `@types/pdf-parse` | `^1.1.5` | Types for pdf-parse | **Optional** — pdf-parse v2 ships its own `.d.ts` files [VERIFIED: npm view pdf-parse@2.4.5 exports]. Do NOT install `@types/pdf-parse` (it targets v1 API). |
| Node built-in `fs`, `path` | built-in | Fixture loading in tests | Standard Node ESM imports. |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `pdf-parse@^2` | `pdfjs-dist@^5.5` (already in project for client-side extract) | `pdfjs-dist` needs worker config (currently uses CDN URL — unacceptable for server-side pipeline) and is heavier. pdf-parse wraps pdfjs-dist under the hood but hides the worker setup. |
| `pdf-parse@^2` | `pdf-parse@1.1.1` (v1) | v1 has a documented "test file debug" startup bug that requires a workaround (conditional require of `lib/pdf-parse.js`). v2 fixes this. v1 is stuck on old pdfjs-dist. Prefer v2. |
| `mammoth` | `@xmldom/xmldom` + manual parse | Mammoth already does the ZIP + XML-namespace traversal correctly (verified in `src/lib/extract-file-text.ts:71-122` where the client-side hand-rolled version is fragile). |
| Custom transaction helper | `db.transaction(async (tx) => ...)` | Drizzle's built-in transaction is sufficient; no wrapper needed. |

**Installation:**
```bash
pnpm add pdf-parse@^2 mammoth@^1.12
```

No `@types/*` additions needed — both libraries ship types.

**Version verification (2026-04-19):**
- `pdf-parse`: 2.4.5 [VERIFIED: `npm view pdf-parse version` → 2.4.5]
- `mammoth`: 1.12.0 [VERIFIED: `npm view mammoth version` → 1.12.0]
- `drizzle-orm` installed 0.45.1, latest 0.45.2 [VERIFIED: `npm view drizzle-orm version` → 0.45.2] — no upgrade needed for Phase 25.

## Architecture Patterns

### Recommended Project Structure

```
src/lib/knowledge-base/
├── chunker.ts              # UNCHANGED — re-export chunkText as-is
├── embeddings.ts           # REWRITE — new embed(texts, userId) + embedQuery(text, userId)
├── retriever.ts            # REFACTOR — call embedQuery(query, userId); drop internal credential lookup
├── ingest.ts               # NEW — ingestDocument({kbId, userId, sourceRef, buffer, mimeType})
├── credentials.ts          # NEW (optional) — getNvidiaApiKey(userId) shared helper
└── extract/
    ├── index.ts            # Barrel + optional extractText(mimeType, buffer) dispatch
    ├── pdf.ts              # extractPdf(buffer): Promise<string>
    ├── docx.ts             # extractDocx(buffer): Promise<string>
    ├── markdown.ts         # extractMarkdown(buffer): Promise<string>  (UTF-8 decode)
    ├── text.ts             # extractText(buffer): Promise<string>      (UTF-8 decode)
    └── errors.ts           # DocumentExtractionError class

tests/fixtures/kb/
├── plain.pdf, plain.docx
├── unicode.pdf, unicode.docx
├── empty.pdf, empty.docx
├── corrupt.pdf
├── plain.md, plain.txt

src/__tests__/knowledge-base/     # OR src/lib/knowledge-base/__tests__/ — see Open Question #1
├── embed.test.ts
├── chunk.test.ts
├── extract.pdf.test.ts
├── extract.docx.test.ts
├── extract.markdown.test.ts
├── extract.text.test.ts
└── ingest.test.ts
```

The existing `chunker.ts` also contains `extractTextFromFile` (lines 76-107) — that function should be **removed** or **left but flagged deprecated** in favor of the new `extract/` module. CONTEXT.md doesn't explicitly mandate removal. Recommended: leave `extractTextFromFile` in `chunker.ts` intact (backward compat for `src/app/api/knowledge-base/ingest/route.ts`) until Phase 27 replaces that route.

### Pattern 1: Credential-internalized public API

**What:** `embed()` and `embedQuery()` resolve their own NVIDIA credential via userId; callers never pass API keys around.

**When to use:** Any library function that needs the user's BYOK credential.

**Example:**
```typescript
// src/lib/knowledge-base/embeddings.ts  (NEW shape)
import { and, eq } from "drizzle-orm"
import { db } from "@/lib/db"
import { encryptedCredentials } from "@/lib/db/schema"
import { decryptApiKey } from "@/lib/crypto"
import { MissingCredentialError } from "@/lib/execution/errors"

async function getNvidiaApiKey(userId: string): Promise<string> {
  const credential = await db.query.encryptedCredentials.findFirst({
    where: and(
      eq(encryptedCredentials.userId, userId),
      eq(encryptedCredentials.provider, "nvidia"),
    ),
  })
  if (!credential) throw new MissingCredentialError("nvidia", userId)
  return decryptApiKey(credential.encryptedKey)
}

export async function embed(
  texts: string[],
  userId: string,
): Promise<number[][]> {
  if (texts.length === 0) return []
  const apiKey = await getNvidiaApiKey(userId)
  // ... batch + callNimApi with 429 retry (1s/2s/4s) — throw on exhaustion
}
```

Source: pattern lifted from `src/lib/knowledge-base/retriever.ts:56-68`.

### Pattern 2: Drizzle transaction with counter updates

**What:** Wrap the full ingest in `db.transaction(async (tx) => ...)`. Use `tx` for every DB call inside. Thrown errors roll back automatically.

**When to use:** Any multi-table write where partial failure leaves inconsistent state.

**Example:**
```typescript
// src/lib/knowledge-base/ingest.ts
import { and, eq, sql } from "drizzle-orm"
import { db } from "@/lib/db"
import { knowledgeBases, knowledgeChunks } from "@/lib/db/schema"

export async function ingestDocument(params: {
  kbId: string
  userId: string
  sourceRef: string
  buffer: Buffer
  mimeType: string
}): Promise<{ chunksAdded: number }> {
  const text = await extractText(params.mimeType, params.buffer)
  const chunks = chunkText(text)
  if (chunks.length === 0) return { chunksAdded: 0 }

  // embed() is OUTSIDE the tx because it makes network calls and may 429-retry.
  // Tx scope is kept narrow — network inside a tx holds DB connection hostage.
  const embeddings = await embed(chunks, params.userId)

  return db.transaction(async (tx) => {
    // Verify KB ownership inside tx to prevent race with KB deletion.
    const kb = await tx.query.knowledgeBases.findFirst({
      where: and(
        eq(knowledgeBases.id, params.kbId),
        eq(knowledgeBases.userId, params.userId),
      ),
    })
    if (!kb) throw new Error("Knowledge base not found or not owned by user")

    await tx.insert(knowledgeChunks).values(
      chunks.map((content, i) => ({
        knowledgeBaseId: params.kbId,
        content,
        embedding: embeddings[i],
        metadata: { source: params.sourceRef, chunkIndex: i },
      })),
    )

    await tx
      .update(knowledgeBases)
      .set({
        chunkCount: sql`${knowledgeBases.chunkCount} + ${chunks.length}`,
        documentCount: sql`${knowledgeBases.documentCount} + 1`,
        lastIngestedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(knowledgeBases.id, params.kbId))

    return { chunksAdded: chunks.length }
  })
}
```

Source: [CITED: orm.drizzle.team/docs/transactions]; cross-referenced against `src/app/api/knowledge-base/ingest/route.ts:116-132` for current (non-transactional) shape.

**Subtle point:** embedding happens OUTSIDE the transaction. NIM calls may take seconds and 429-retry for up to 7 seconds (1+2+4). Holding a Postgres connection open during network I/O is anti-pattern. The transaction is narrow: read KB → insert chunks → update counters.

### Pattern 3: PDF extraction with pdf-parse v2

**What:** Class-based API (v1 `pdf(buffer).then(r => r.text)` pattern no longer works).

**When to use:** Every call to `extractPdf(buffer)`.

**Example:**
```typescript
// src/lib/knowledge-base/extract/pdf.ts
import "server-only"
import { PDFParse } from "pdf-parse"
import { DocumentExtractionError } from "./errors"

export async function extractPdf(buffer: Buffer): Promise<string> {
  try {
    const parser = new PDFParse({ data: buffer })
    const result = await parser.getText()
    await parser.destroy()
    return result.text ?? ""
  } catch (cause) {
    throw new DocumentExtractionError("application/pdf", cause)
  }
}
```

Source: [CITED: github.com/mehmet-kozan/pdf-parse v2 README].

### Pattern 4: DOCX extraction with mammoth

**What:** `extractRawText({ buffer })` returns `{ value, messages }`.

**Example:**
```typescript
// src/lib/knowledge-base/extract/docx.ts
import "server-only"
import mammoth from "mammoth"
import { DocumentExtractionError } from "./errors"

export async function extractDocx(buffer: Buffer): Promise<string> {
  try {
    const result = await mammoth.extractRawText({ buffer })
    return result.value ?? ""
  } catch (cause) {
    throw new DocumentExtractionError(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      cause,
    )
  }
}
```

Source: [CITED: github.com/mwilliamson/mammoth.js README].

### Pattern 5: Existing test fixture mocking

**What:** Mock global `fetch` using `vi.stubGlobal` + response queue.

**Example:**
```typescript
// src/__tests__/knowledge-base/embed.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest"

let fetchResponses: Array<{ ok: boolean; status: number; body: unknown }> = []
const mockFetch = vi.fn(async () => {
  const r = fetchResponses.shift()!
  return {
    ok: r.ok,
    status: r.status,
    text: async () => JSON.stringify(r.body),
    json: async () => r.body,
  } as Response
})
vi.stubGlobal("fetch", mockFetch)

beforeEach(() => { fetchResponses = []; mockFetch.mockClear() })

// ... tests
```

Source: [VERIFIED: `src/__tests__/correctness/storyforge-auth.test.ts:7-21`] — copy this pattern verbatim for NIM mocking.

### Anti-Patterns to Avoid

- **Anti-pattern: embed inside transaction.** Holds a DB connection open during 429-retry window; can exhaust the postgres-js pool. Do extraction + chunking + embedding outside, tx covers only writes.
- **Anti-pattern: pattern-matching NIM response body for errors.** Per `CLAUDE.md` and `error-normalizer.ts`, classify by HTTP status only. In `embed()`, the 429 path must check `response.status === 429`, not the message body.
- **Anti-pattern: swallow-and-return-empty-array (current `embedTexts` behavior).** Ingest must fail loud so tx rolls back. Retrieval-time (`embedQuery`) changes to throw as well per D-05.
- **Anti-pattern: parameterize the Drizzle `vector()` custom type.** Explicitly deferred per D-10. Hard-code `vector(1024)`.
- **Anti-pattern: `ALTER COLUMN ... TYPE vector(1024)`.** pgvector does not support cross-dim cast. Must DELETE + DROP + ADD (D-08).
- **Anti-pattern: commit migration `0008_kb_dim_1024.sql`.** Next slot is `0007` (D-06); gaps break Drizzle's sequential runner.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| PDF text extraction | Regex over stream/endstream blocks (current `extractTextFromPdf` in `chunker.ts:174-219`) | `pdf-parse` v2 | Current implementation handles only simple `Tj`/`TJ` operators, misses compressed streams, font-encoded text, form content. Will produce garbage on any real-world PDF. |
| DOCX text extraction | Manual ZIP + XML namespace parsing (see `src/lib/extract-file-text.ts:71-122` for how fragile this gets) | `mammoth` | Mammoth handles namespaces, images, numbered/bulleted lists, tables, embedded objects. Hand-rolled version needs constant maintenance. |
| Credential decryption | New crypto layer | `decryptApiKey` from `src/lib/crypto.ts` | AES-256-GCM already wired; never re-implement. |
| Missing-credential error | New error class | `MissingCredentialError` from `src/lib/execution/errors.ts:9-19` | Already recognized by `normalizeError` — reuse guarantees the same user-facing message. |
| Transaction state machine | Try/catch + manual rollback | `db.transaction(async (tx) => ...)` | Drizzle handles BEGIN/COMMIT/ROLLBACK automatically. Manual savepoints not needed for KB-INGEST-06. |
| 429 backoff | Recursive helper with custom timer | Inline `setTimeout` with `1000 * Math.pow(2, attempt)` | Simple enough to inline; matches D-04 (1s/2s/4s, max 3 attempts). |
| Chunker | New chunking logic | `chunkText` from `chunker.ts` | Explicitly frozen per D-12 / KB-INGEST-04. Token-aware chunking deferred to v1.6. |

**Key insight:** Phase 25's value is the **composition** of existing primitives into a transactional, testable `ingestDocument`. Resist the temptation to "improve" chunker or extractor while you're in here.

## Runtime State Inventory

Phase 25 is a greenfield ingestion module; no rename/refactor/migration concerns beyond the schema flip already owned by D-08/D-09. The one external-state surface is:

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | `knowledge_chunks` rows (currently empty per STATE.md; schema wipe is intentional, D-08) | Migration 0007 `DELETE FROM knowledge_chunks;` — intentional data loss |
| Live service config | None — NVIDIA NIM is called per-request with per-user key; no persistent NIM-side state | None |
| OS-registered state | None | None — verified by absence of cron/task/systemd registrations for KB |
| Secrets/env vars | `ENCRYPTION_KEY` (existing, used by `decryptApiKey`); `DATABASE_URL` (existing) | None — no new secrets introduced |
| Build artifacts | None for Phase 25 | None — test fixtures live under `tests/fixtures/kb/` and are not built |

**Nothing found in category: Live service config, OS-registered state, Secrets/env vars, Build artifacts** — verified by reading `src/lib/crypto.ts`, `package.json`, and `drizzle/migrations/*.sql`.

## Common Pitfalls

### Pitfall 1: pdf-parse v1 vs v2 API mismatch
**What goes wrong:** Dev writes `const result = await pdf(buffer)` (v1 API), TypeScript compiles against v2 types, runtime throws `pdf is not a function`.
**Why it happens:** Training data and most Stack Overflow answers reference v1. v2 is the actively maintained fork under `mehmet-kozan/pdf-parse` as of 2026.
**How to avoid:** Pin explicitly (`"pdf-parse": "^2"`), destructure `{ PDFParse }`, use `new PDFParse({ data: buffer }).getText()`. Explicitly call `parser.destroy()` to free workers.
**Warning signs:** TypeScript error "module has no default export" or runtime `TypeError: pdf is not a function`.

### Pitfall 2: pgvector dimension cast
**What goes wrong:** `ALTER TABLE knowledge_chunks ALTER COLUMN embedding TYPE vector(1024);` fails with "cannot cast from vector(1536) to vector(1024)".
**Why it happens:** pgvector rejects cross-dimension casts — each dim is effectively a distinct type.
**How to avoid:** DELETE → DROP COLUMN → ADD COLUMN (D-08). DELETE first so DROP doesn't cascade an index rebuild on doomed rows.
**Warning signs:** `drizzle-kit generate` emits `ALTER COLUMN ... TYPE vector(1024)` — manually replace with DROP+ADD.

### Pitfall 3: Migration gap (0007 vs 0008)
**What goes wrong:** Dev names migration `0008_kb_dim_1024.sql` (following earlier v1.5 planning docs). Drizzle's migrator walks `_journal.json` idx sequentially and fails with "migration 0007 not found" OR silently skips 0008 on first apply.
**Why it happens:** `drizzle/migrations/meta/_journal.json` increments `idx` monotonically. Gaps break the runner.
**How to avoid:** Run `pnpm db:generate` AFTER updating schema.ts. Drizzle-kit auto-numbers to 0007. Do not hand-edit journal.
**Warning signs:** CONTEXT.md D-07 already flags this — re-read before naming files.

### Pitfall 4: Network I/O inside transaction
**What goes wrong:** Calling `await embed(chunks, userId)` inside `db.transaction(async (tx) => ...)` holds a postgres connection for up to 7 seconds (with 429 retries). Under load, the connection pool exhausts.
**Why it happens:** Drizzle's `tx` parameter is a bound connection — the BEGIN is open until the callback returns.
**How to avoid:** Do extract + chunk + embed FIRST, then open tx only for the writes (KB verify, insert chunks, update counters).
**Warning signs:** `postgres` errors like "connection pool exhausted" or latency spikes under concurrency.

### Pitfall 5: Vitest include path doesn't match knowledge-base tests
**What goes wrong:** CONTEXT.md says `pnpm test src/lib/knowledge-base` passes. Current vitest config `include: ["src/__tests__/**/*.test.ts"]` only matches tests under `src/__tests__/`. `pnpm test src/lib/knowledge-base` matches zero files, prints "No test files found", exits 0 silently — falsely appears to pass.
**Why it happens:** Existing tests live under `src/__tests__/correctness/` and `src/__tests__/security/`. No `src/lib/**/__tests__/` precedent.
**How to avoid:** Choose one of: (a) put tests under `src/__tests__/knowledge-base/` (matches current include), (b) extend include pattern to `"src/**/*.test.ts"` OR add `"src/lib/**/*.test.ts"`, (c) re-anchor CONTEXT.md's success criterion to the correct path.
**Warning signs:** `pnpm test src/lib/knowledge-base` says "No test files found matching your filter".

### Pitfall 6: `Buffer.from(arrayBuffer)` vs `Buffer` semantics
**What goes wrong:** Extractors that declare `buffer: Buffer` receive an `ArrayBuffer` or `Uint8Array` from the caller and choke.
**Why it happens:** FormData `file.arrayBuffer()` returns `ArrayBuffer`; mammoth+pdf-parse want `Buffer`.
**How to avoid:** The Phase 27 route handler will do `Buffer.from(await file.arrayBuffer())`. For Phase 25's tests, `fs.readFileSync(path)` returns `Buffer` natively — no conversion needed.
**Warning signs:** `TypeError: Cannot read property 'length' of undefined` in mammoth, or pdf-parse workers failing to start.

### Pitfall 7: `encryptedCredentials.provider` string
**What goes wrong:** Looking up with `provider = "NVIDIA"` or `"nvidia-nim"` instead of `"nvidia"`.
**Why it happens:** No central enum; provider strings are conventional strings.
**How to avoid:** Match `retriever.ts:59` exactly — lowercase `"nvidia"`. `MissingCredentialError("nvidia", userId)` uses the same string.
**Warning signs:** Tests pass against mock but `MissingCredentialError` thrown in prod despite the user having a key.

### Pitfall 8: `server-only` import inconsistency
**What goes wrong:** CONTEXT.md claims `'server-only'` import is project convention for `src/lib/knowledge-base/*`. Grep shows NO `server-only` imports in `src/lib/` currently.
**Why it happens:** Convention documented aspirationally, not yet enforced.
**How to avoid:** Either adopt the convention consistently (add `import "server-only"` at top of every new KB file — low cost) OR skip it. The `server-only` package is a de-facto standard in Next.js and is already a transitive dependency. Safe to add.
**Warning signs:** None at runtime; this is a defense-in-depth guard.

## Code Examples

### Embed with 429 retry (new embeddings.ts core)
```typescript
// src/lib/knowledge-base/embeddings.ts
import "server-only"
import { and, eq } from "drizzle-orm"
import { db } from "@/lib/db"
import { encryptedCredentials } from "@/lib/db/schema"
import { decryptApiKey } from "@/lib/crypto"
import { MissingCredentialError } from "@/lib/execution/errors"

const NIM_ENDPOINT = "https://integrate.api.nvidia.com/v1/embeddings"
const NIM_MODEL = "nvidia/nv-embedqa-e5-v5"
const BATCH_LIMIT = 50
const RETRY_DELAYS_MS = [1000, 2000, 4000]

async function getNvidiaApiKey(userId: string): Promise<string> {
  const cred = await db.query.encryptedCredentials.findFirst({
    where: and(
      eq(encryptedCredentials.userId, userId),
      eq(encryptedCredentials.provider, "nvidia"),
    ),
  })
  if (!cred) throw new MissingCredentialError("nvidia", userId)
  return decryptApiKey(cred.encryptedKey)
}

async function callNimBatch(
  texts: string[],
  inputType: "passage" | "query",
  apiKey: string,
): Promise<number[][]> {
  // 429 retry loop
  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    const res = await fetch(NIM_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: NIM_MODEL,
        input: texts,
        input_type: inputType,
        encoding_format: "float",
      }),
    })
    if (res.status === 429 && attempt < RETRY_DELAYS_MS.length) {
      await new Promise(r => setTimeout(r, RETRY_DELAYS_MS[attempt]))
      continue
    }
    if (!res.ok) {
      const body = await res.text().catch(() => "")
      const err = new Error(`NIM API error ${res.status}: ${body}`) as Error & {
        status: number; provider: string
      }
      err.status = res.status
      err.provider = "nvidia"
      throw err
    }
    const json = await res.json() as {
      data: Array<{ embedding: number[]; index: number }>
    }
    return [...json.data].sort((a, b) => a.index - b.index).map(e => e.embedding)
  }
  throw new Error("unreachable")
}

export async function embed(texts: string[], userId: string): Promise<number[][]> {
  if (texts.length === 0) return []
  const apiKey = await getNvidiaApiKey(userId)
  const results: number[][] = []
  for (let i = 0; i < texts.length; i += BATCH_LIMIT) {
    const batch = texts.slice(i, i + BATCH_LIMIT)
    const vectors = await callNimBatch(batch, "passage", apiKey)  // throws → caller's tx rolls back
    results.push(...vectors)
  }
  return results
}

export async function embedQuery(text: string, userId: string): Promise<number[]> {
  const apiKey = await getNvidiaApiKey(userId)
  const [vector] = await callNimBatch([text], "query", apiKey)
  return vector ?? []
}
```

### DocumentExtractionError class
```typescript
// src/lib/knowledge-base/extract/errors.ts
export class DocumentExtractionError extends Error {
  public readonly mimeType: string
  public readonly cause: unknown

  constructor(mimeType: string, cause: unknown) {
    const causeMsg = cause instanceof Error ? cause.message : String(cause)
    super(`Failed to extract text from ${mimeType}: ${causeMsg}`)
    this.name = "DocumentExtractionError"
    this.mimeType = mimeType
    this.cause = cause
  }
}
```

Source: pattern lifted from `src/lib/execution/errors.ts:9-19`.

### extract/index.ts dispatch
```typescript
// src/lib/knowledge-base/extract/index.ts
import "server-only"
import { extractPdf } from "./pdf"
import { extractDocx } from "./docx"
import { DocumentExtractionError } from "./errors"

export { extractPdf, extractDocx, DocumentExtractionError }

export async function extractText(mimeType: string, buffer: Buffer): Promise<string> {
  switch (mimeType) {
    case "application/pdf":
      return extractPdf(buffer)
    case "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
      return extractDocx(buffer)
    case "text/markdown":
    case "text/plain":
      return buffer.toString("utf-8")
    default:
      throw new DocumentExtractionError(mimeType, new Error("unsupported mime type"))
  }
}
```

### Test: embed with mocked NIM
```typescript
// src/__tests__/knowledge-base/embed.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest"

vi.mock("@/lib/db", () => ({
  db: {
    query: {
      encryptedCredentials: {
        findFirst: vi.fn(async () => ({ encryptedKey: "iv:tag:ct" })),
      },
    },
  },
}))
vi.mock("@/lib/crypto", () => ({ decryptApiKey: () => "fake-key" }))

let responses: Array<{ ok: boolean; status: number; body: unknown }> = []
const mockFetch = vi.fn(async () => {
  const r = responses.shift()!
  return { ok: r.ok, status: r.status, json: async () => r.body, text: async () => JSON.stringify(r.body) } as Response
})
vi.stubGlobal("fetch", mockFetch)

import { embed } from "@/lib/knowledge-base/embeddings"

beforeEach(() => { responses = []; mockFetch.mockClear() })

describe("embed", () => {
  it("returns 1024-dim vectors", async () => {
    responses.push({
      ok: true, status: 200,
      body: { data: [{ index: 0, embedding: new Array(1024).fill(0.1) }] },
    })
    const vectors = await embed(["hello"], "user-1")
    expect(vectors).toHaveLength(1)
    expect(vectors[0]).toHaveLength(1024)
  })

  it("throws MissingCredentialError when no NVIDIA key", async () => {
    const { db } = await import("@/lib/db")
    ;(db.query.encryptedCredentials.findFirst as ReturnType<typeof vi.fn>).mockResolvedValueOnce(null)
    await expect(embed(["hello"], "user-1")).rejects.toThrow(/No API key stored for nvidia/)
  })

  it("retries 429 three times with exponential backoff, then throws", async () => {
    vi.useFakeTimers()
    responses.push({ ok: false, status: 429, body: {} })
    responses.push({ ok: false, status: 429, body: {} })
    responses.push({ ok: false, status: 429, body: {} })
    responses.push({ ok: false, status: 429, body: {} })
    const p = embed(["hello"], "user-1")
    await vi.advanceTimersByTimeAsync(1000 + 2000 + 4000)
    await expect(p).rejects.toThrow(/NIM API error 429/)
    vi.useRealTimers()
  })
})
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Route handler does extract → chunk → embed → insert inline (`src/app/api/knowledge-base/ingest/route.ts`) | Pure library `ingestDocument()` composed of typed primitives; route + worker both call it | Phase 25 | Testability skyrockets; Phase 26 worker reuses same code path; route becomes a thin HTTP shim (Phase 27) |
| Regex-based PDF text extraction (`chunker.ts:174-219`) | `pdf-parse@^2` class-based API | Phase 25 | Real PDFs (with compressed streams, font encoding) now work |
| Hand-rolled DOCX XML scraping (`src/lib/extract-file-text.ts:71-122`) | `mammoth@^1.12` server-side | Phase 25 | Tables, lists, namespaces all handled correctly |
| `embedTexts(texts, apiKey)` swallows batch failures, returns `[]` | `embed(texts, userId)` throws on any batch failure; resolves credential internally | Phase 25 | Ingest becomes transactional; credentials stay in the library, not scattered to callers |
| `ALTER COLUMN ... TYPE vector(N)` | DELETE + DROP COLUMN + ADD COLUMN | Phase 25 | Required by pgvector's lack of cross-dim casts |
| No transactional writes anywhere in codebase | `db.transaction(async (tx) => ...)` around ingest writes | Phase 25 | Partial-ingest inconsistency eliminated |

**Deprecated/outdated:**
- `embedTexts(texts, apiKey)` — remove after `src/app/api/knowledge-base/ingest/route.ts` is refactored (Phase 27). For Phase 25, retain as a shim wrapping `embed()` OR break the legacy route deliberately (it will be rewritten in Phase 27). CONTEXT.md D-01 says `embed()` "replaces" `embedTexts` — decision falls to planner whether to delete or shim.
- `chunker.ts::extractTextFromFile` — superseded by `extract/index.ts::extractText`. Same choice: delete now or after Phase 27.
- Current `retriever.ts` credential lookup (lines 56-68) — replaced by `embedQuery(text, userId)` internally.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `pdf-parse@^2` ships correct types via its `exports` entries without needing `@types/pdf-parse` | Standard Stack | Dev has to install `@types/pdf-parse@1.1.5` which targets v1 API → type errors. Mitigation: empirically verified `dist/pdf-parse/esm/index.d.ts` is in the exports manifest [VERIFIED: `npm view pdf-parse@2.4.5 exports`]. Low risk but not end-to-end proven without install. |
| A2 | `mammoth.extractRawText({ buffer })` works on empty/corrupt DOCX without crashing the process | Code Examples / Pitfalls | Extractor crashes worker instead of throwing typed error. Mitigation: wrap in try/catch per Pattern 4. Residual risk: native deps (jszip, xmldom) may panic — test with `corrupt.pdf` and (add) `corrupt.docx`. |
| A3 | Drizzle's `db.transaction(async (tx) => ...)` automatically rolls back on thrown error for postgres-js driver | Pattern 2 | Half-committed ingest. [CITED: orm.drizzle.team/docs/transactions] documents manual `tx.rollback()` but does not explicitly state "throws roll back" — empirically this is the standard Drizzle contract. Verify in implementation with a test that throws mid-transaction and asserts no chunk rows were written. |
| A4 | NIM returns 1024-dim vectors for model `nvidia/nv-embedqa-e5-v5` | Code Examples | Migration 0007 flips to 1024 but actual NIM output is a different size → every ingest fails with pgvector dimension mismatch. Verify with a smoke test in first plan (read one real NIM response, assert `.length === 1024`). |
| A5 | pdf-parse v2 cleanly handles PDFs up to ~4MB without spawning unmanaged worker threads | Standard Stack | Worker starvation on Render free-tier (128-512MB). Mitigation: call `parser.destroy()` after every extraction. [CITED: pdf-parse v2 README] exposes `destroy()`. |
| A6 | CONTEXT.md's `tests/fixtures/kb/` path is the intended fixture root (not `src/__tests__/fixtures/`) | Architecture Patterns | Fixtures live outside the vitest `include` glob — `fs.readFileSync` loads them by absolute path, so the include pattern doesn't matter for fixtures. Claim stands. |
| A7 | `src/__tests__/knowledge-base/` is the correct test location given vitest `include` pattern | Open Question #1 | If planner decides to place tests at `src/lib/knowledge-base/__tests__/`, include pattern must change. |

## Open Questions

1. **Where do Phase 25 test files live?**
   - What we know: vitest include = `"src/__tests__/**/*.test.ts"`. Existing test homes: `src/__tests__/correctness/`, `src/__tests__/security/`. CONTEXT.md D-14 says `pnpm test src/lib/knowledge-base` — which matches no files under current config.
   - What's unclear: whether CONTEXT.md's command is (a) aspirational / assumes a config change, (b) intended as `pnpm test src/__tests__/knowledge-base`, or (c) a sign that `include` should be broadened.
   - Recommendation: **Place tests under `src/__tests__/knowledge-base/`** (zero config changes, matches precedent). Update CONTEXT.md D-14 wording to `pnpm test src/__tests__/knowledge-base` OR add `"src/lib/**/*.test.ts"` to vitest include so both paths work. Surface this to the user in plan-check.

2. **Delete `embedTexts` and `extractTextFromFile` in Phase 25, or leave as deprecated shims?**
   - What we know: `src/app/api/knowledge-base/ingest/route.ts` still imports both (lines 19-20). Phase 27 will rewrite that route. If they're deleted now, Phase 25 breaks the build.
   - What's unclear: whether Phase 25 is expected to leave the route in working condition.
   - Recommendation: **Keep `embedTexts` as a thin shim that calls `embed()` internally (throws instead of returns `[]`), keep `extractTextFromFile` alias pointing at the new extractor dispatch.** This keeps the existing route compiling. Phase 27 will delete the shims when it rewrites the route. Alternatively: rewrite the route to use `ingestDocument()` in Phase 25 as a "bonus" — but that widens scope.

3. **Does `getNvidiaApiKey(userId)` live in `embeddings.ts` (per D-01) or a new `credentials.ts` module?**
   - What we know: D-01 says "the same `encryptedCredentials` lookup + `decryptApiKey` pattern already used in `retriever.ts`". `retriever.ts` does the lookup inline.
   - What's unclear: whether "shared helper" means a new file or a private function in `embeddings.ts`.
   - Recommendation: **Private function in `embeddings.ts` first** (both `embed` and `embedQuery` call it). Refactor retriever.ts to call `embedQuery(query, userId)` and drop its own lookup entirely (D-05). No new `credentials.ts` file needed.

4. **Is `corrupt.docx` fixture in scope?**
   - What we know: D-12 lists `corrupt.pdf` explicitly but no `corrupt.docx`.
   - What's unclear: whether DOCX corrupt-path coverage is expected (KB-INGEST-07 says "each extractor against a fixture file").
   - Recommendation: **Add `corrupt.docx` fixture for symmetry.** Any random-bytes file with `.docx` extension passed through mammoth should throw; wrap in try/catch → `DocumentExtractionError`. Low cost, closes a gap.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | Vitest, worker, build | ✓ | (project uses `@types/node@^25`) | — |
| PostgreSQL + pgvector | Migration 0007, chunk persistence | ✓ (Neon prod per STATE.md) | — | — (verify `pg_extension WHERE extname='vector'` per STATE.md blocker) |
| NVIDIA NIM `nv-embedqa-e5-v5` | embed() runtime | ✓ (existing retriever calls it today) | nvidia/nv-embedqa-e5-v5 | — |
| `pdf-parse@^2` | extractPdf | ✗ | — | No viable fallback — install required |
| `mammoth@^1.12` | extractDocx | ✗ | — | No viable fallback — install required |
| `drizzle-orm` | all DB access | ✓ | 0.45.1 | — |
| `postgres` (driver) | all DB access | ✓ | 3.4.8 | — |
| `vitest` | test suite | ✓ | 3.2.4 | — |

**Missing dependencies with no fallback:**
- `pdf-parse@^2` — required by KB-INGEST-05 (PDF extractor); must be installed
- `mammoth@^1.12` — required by KB-INGEST-05 (DOCX extractor); must be installed

**Missing dependencies with fallback:**
- None

**Pre-flight blocker from STATE.md (still outstanding):**
- "Confirm pgvector extension is enabled on Neon prod (`SELECT * FROM pg_extension WHERE extname = 'vector';`) before applying 0008" — migration 0007 in this phase needs the same verification. Originally scoped in Phase 26 planning but applies here too. **Gate migration deployment on human verification.**

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest 3.2.4 [VERIFIED: package.json:94] |
| Config file | `vitest.config.ts` (root) |
| Quick run command | `pnpm test src/__tests__/knowledge-base` (subject to Open Question #1) |
| Full suite command | `pnpm test` |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| KB-INGEST-01 | Migration 0007 applied; `knowledge_chunks.embedding` is `vector(1024)`; zero rows | integration (psql) | `pnpm db:migrate` then `psql $DATABASE_URL -c "\d knowledge_chunks"` | ❌ Wave 0 — requires dev Postgres |
| KB-INGEST-02 | `knowledge_bases` has `document_count` + `last_ingested_at` columns | integration (psql) | `psql $DATABASE_URL -c "\d knowledge_bases"` | ❌ Wave 0 |
| KB-INGEST-03 | `embed([text], userId)` returns `number[][]`, each inner length 1024; throws `MissingCredentialError` without key | unit (mocked NIM) | `pnpm test src/__tests__/knowledge-base/embed.test.ts -x` | ❌ Wave 0 |
| KB-INGEST-04 | `chunkText()` implementation unchanged | unit (regression) | `pnpm test src/__tests__/knowledge-base/chunk.test.ts -x` | ❌ Wave 0 (or skip if existing tests cover) |
| KB-INGEST-05 | `extractPdf/Docx/Markdown/Text` each return `string`; throw `DocumentExtractionError` on corrupt input | unit (fixture-driven) | `pnpm test src/__tests__/knowledge-base/extract.*.test.ts -x` | ❌ Wave 0 — also needs fixture files |
| KB-INGEST-06 | `ingestDocument(...)` inserts chunks with 1024-dim, updates `chunkCount`+`documentCount`+`lastIngestedAt`; throws → rollback | integration (real DB, tx) | `pnpm test src/__tests__/knowledge-base/ingest.test.ts -x` | ❌ Wave 0 — needs test DB + NIM mock |
| KB-INGEST-07 | Full `pnpm test src/__tests__/knowledge-base` passes | smoke | `pnpm test src/__tests__/knowledge-base` | ❌ Wave 0 |

### Sampling Rate
- **Per task commit:** `pnpm test src/__tests__/knowledge-base --run --reporter=dot` (single file)
- **Per wave merge:** `pnpm test src/__tests__/knowledge-base --run`
- **Phase gate:** `pnpm test` (full suite green) + `pnpm lint` before `/gsd-verify-work`

### Wave 0 Gaps
- [ ] `src/__tests__/knowledge-base/embed.test.ts` — covers KB-INGEST-03 (embed happy path, missing credential, 429 retry)
- [ ] `src/__tests__/knowledge-base/chunk.test.ts` — covers KB-INGEST-04 (regression: same output as before; pure function)
- [ ] `src/__tests__/knowledge-base/extract.pdf.test.ts` — covers KB-INGEST-05 PDF (plain, unicode, empty, corrupt)
- [ ] `src/__tests__/knowledge-base/extract.docx.test.ts` — covers KB-INGEST-05 DOCX (plain, unicode, empty, corrupt)
- [ ] `src/__tests__/knowledge-base/extract.markdown.test.ts` — covers KB-INGEST-05 MD (passthrough, UTF-8)
- [ ] `src/__tests__/knowledge-base/extract.text.test.ts` — covers KB-INGEST-05 TXT (passthrough, UTF-8)
- [ ] `src/__tests__/knowledge-base/ingest.test.ts` — covers KB-INGEST-06 (happy path, rollback on embed failure, counter updates)
- [ ] `tests/fixtures/kb/plain.pdf`, `unicode.pdf`, `empty.pdf`, `corrupt.pdf` — real sample PDFs
- [ ] `tests/fixtures/kb/plain.docx`, `unicode.docx`, `empty.docx` — real sample DOCXs
- [ ] `tests/fixtures/kb/plain.md`, `tests/fixtures/kb/plain.txt` — simple strings
- [ ] Potentially: update `vitest.config.ts` `include` to support `src/lib/**/*.test.ts` if planner chooses Option (b) from Open Question #1

No conftest / shared fixture file exists yet — vitest uses per-file setup. Consider a `src/__tests__/knowledge-base/_helpers.ts` for the NIM mock + `readFixture(name): Buffer` helper if duplication gets noisy.

## Project Constraints (from CLAUDE.md)

| Constraint | Implication for Phase 25 |
|-----------|--------------------------|
| "ALWAYS commit and push immediately after completing any code change" | Each task in the plan ends with a commit+push. Planner should not bundle unrelated edits. |
| "DIAGNOSE first — do not start coding until the user confirms the approach" | Not applicable during autonomous phase execution, but per-task spec must include explicit acceptance criteria so implementer doesn't hallucinate requirements. |
| "NEVER hardcode LLM model strings — all default model values live in `src/lib/execution/default-model.ts`" | Check: `NIM_MODEL = "nvidia/nv-embedqa-e5-v5"` in `embeddings.ts` is currently hardcoded. This is an **embedding** model, not an LLM, so `default-model.ts` does not apply. Leave hardcoded — but consider a dedicated `EMBEDDING_MODEL` constant at top of `embeddings.ts` for clarity (already present). |
| "Model resolution is a simple fallback chain" | Not applicable to embeddings (no user-selectable embedding model in v1.5). |
| "Error normalizer classifies by HTTP status, not response text" | Apply to `embed()` 429 retry logic — check `response.status === 429` only, never body text. Already followed in example code. |
| "Prefer jcodemunch MCP for broad codebase exploration" | During implementation, use jcodemunch for `db.transaction` patterns, `vector` custom type refs, etc. Research phase used Grep/Read directly which is also fine per CLAUDE.md. |
| "server-only" | CONTEXT.md claims convention exists; empirically not enforced in `src/lib/`. Adopt for new files as low-cost defense in depth. |

## Security Domain

`.planning/config.json` does not set `security_enforcement: false`, so treat as enabled.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | Phase 25 has no HTTP surface — all entry points are library functions called from already-authenticated routes/workers. `userId` comes from the caller, not request state. |
| V3 Session Management | no | No sessions touched. |
| V4 Access Control | partial | `ingestDocument` must verify `kbId` belongs to `userId` before writing. Example code (Pattern 2) does this inside the transaction. Without this check, a caller with the right `userId` could write chunks into another user's KB. Plan must enforce. |
| V5 Input Validation | yes | `mimeType` parameter must be whitelisted before dispatching to extractor. Wildcards / unknown types must throw. `buffer` size caps are Phase 27's job (4MB Vercel limit), not Phase 25's, but a sanity guard (e.g., 10MB hard cap) is reasonable. |
| V6 Cryptography | no | Reuse `decryptApiKey` from `src/lib/crypto.ts` — never re-implement. |
| V8 Data Protection at Rest | yes | Chunks store raw document text. Document sensitivity is the user's responsibility, but `kbId` foreign-key cascade on `knowledge_bases.userId` ensures data is scoped per user. Verified in schema: `knowledgeBases.userId → users.id ON DELETE CASCADE`. |
| V10 Malicious Code | yes | Extractors consume untrusted buffers. `pdf-parse` and `mammoth` are battle-tested; still, wrap in try/catch to catch panics. |

### Known Threat Patterns for {pdf/docx extraction on Node}

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| PDF bomb (huge inflated streams) | DoS | pdf-parse v2 uses pdfjs-dist which has internal size limits; also rely on Phase 27's 4MB upload cap + worker memory limits |
| DOCX zip bomb | DoS | mammoth delegates to jszip which has compression-ratio guards; 4MB upload cap is primary mitigation |
| Cross-KB write (IDOR) | Tampering | KB ownership check inside `db.transaction` (Pattern 2) — `SELECT` on `knowledge_bases WHERE id = kbId AND userId = userId` before any write |
| Credential leakage via error message | Info Disclosure | `MissingCredentialError` does not include the key; `normalizeError` strips raw NIM response bodies in production (dev-only `devSuffix`) |
| SQL injection via metadata field | Tampering | `metadata` is stored as `jsonb` via Drizzle's parameterized inserts — inherently safe |

## Sources

### Primary (HIGH confidence)
- [Codebase] `src/lib/knowledge-base/embeddings.ts` — current `embedTexts`/`embedQuery` signatures, NIM call shape
- [Codebase] `src/lib/knowledge-base/chunker.ts` — frozen `chunkText` public API; `extractTextFromFile` fallback
- [Codebase] `src/lib/knowledge-base/retriever.ts` — credential lookup pattern (verbatim reusable)
- [Codebase] `src/lib/db/schema.ts:15-18, 160-188` — custom `vector(1536)` type, `knowledgeBases` + `knowledgeChunks` table shape
- [Codebase] `src/lib/execution/errors.ts:9-19` — `MissingCredentialError` class shape
- [Codebase] `src/lib/execution/error-normalizer.ts` — HTTP-status-based classification (how NIM errors will surface)
- [Codebase] `drizzle/migrations/0003_free_korg.sql`, `meta/_journal.json` — current migration state, next slot is `0007`
- [Codebase] `package.json` — current dependency versions, `pnpm test` is `vitest run`
- [Codebase] `vitest.config.ts` — `include: ["src/__tests__/**/*.test.ts"]`, `globals: true`
- [Codebase] `src/__tests__/correctness/storyforge-auth.test.ts` — canonical fetch-mocking pattern
- [npm registry] `npm view pdf-parse version` → `2.4.5`, exports verified
- [npm registry] `npm view mammoth version` → `1.12.0`, deps verified

### Secondary (MEDIUM confidence)
- [Docs] https://orm.drizzle.team/docs/transactions — Drizzle transaction syntax + postgres-js driver behavior
- [GitHub] https://github.com/mehmet-kozan/pdf-parse — pdf-parse v2 class-based API
- [GitHub] https://github.com/mwilliamson/mammoth.js — mammoth Buffer input + return shape

### Tertiary (LOW confidence)
- None — all claims in this research are backed by codebase grep/read OR by first-party docs.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — versions verified against live npm registry 2026-04-19
- Architecture: HIGH — patterns lifted from existing codebase files
- Pitfalls: HIGH — directly observed in codebase (PDF regex fallback, no `db.transaction` usage, vitest include mismatch)
- Validation architecture: MEDIUM — includes path question (Open Question #1) is unresolved
- Security: HIGH — ASVS mappings verified against existing `MissingCredentialError` + schema FK cascades

**Research date:** 2026-04-19
**Valid until:** 2026-05-19 (30 days for stable — stack is boring: pgvector, mammoth, pdf-parse v2, drizzle are all mature)
