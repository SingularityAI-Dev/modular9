---
phase: 25-embedding-ingestion-engine-alignment
plan: 05
subsystem: knowledge-base
tags: [ingest, composer, drizzle-transaction, idor-mitigation, pgvector, vitest]

requires:
  - phase: 25-01
    provides: knowledge_bases.documentCount + lastIngestedAt columns; vector(1024) schema; migration 0007 applied
  - phase: 25-02
    provides: embed(texts, userId) credential-internalized + throws on failure; _helpers.ts NIM mock
  - phase: 25-04
    provides: extractByMime(mimeType, buffer) whitelist dispatch; DocumentExtractionError; chunker.chunkText kept
provides:
  - ingestDocument({kbId, userId, sourceRef, buffer, mimeType}) — sole transactional KB write entry point (KB-INGEST-06)
  - IngestParams / IngestResult public types — call-site contract for Phase 26's worker job handler
  - First db.transaction() call site in the codebase — Pattern 2 exemplar
  - T-25-03 IDOR mitigation (tx-internal kbId+userId ownership verify)
affects: [25-06, 26, 27]

tech-stack:
  added: []
  patterns:
    - Composer-over-transaction: network I/O (extract + embed) OUTSIDE tx; writes (verify + insert + update) INSIDE tx
    - Tx-internal ownership verification for IDOR (SELECT ... WHERE id=kbId AND userId=userId)
    - SQL tagged-template counter updates (sql`${col} + ${n}`) — atomic, no read-modify-write race
    - Throw-for-rollback (Drizzle auto-rollback on thrown error from transaction callback)
    - Empty-doc short-circuit: bail BEFORE opening tx or calling NIM
    - vi.hoisted() tx stub pattern: fake transaction tracks insert/update/query calls without live Postgres

key-files:
  created:
    - src/lib/knowledge-base/ingest.ts
    - src/__tests__/knowledge-base/ingest.test.ts
  modified: []

key-decisions:
  - "Object-form params ({kbId, userId, sourceRef, buffer, mimeType}) — more readable than positional; matches KB-QUEUE-02 worker consumer contract"
  - "Empty-doc short-circuit returns {chunksAdded:0} without opening tx or calling NIM — avoids unnecessary DB/network cost for zero-byte/whitespace docs"
  - "IDOR guard message intentionally ambiguous: 'Knowledge base not found or not owned by user' (T-25-04 — prevents enumeration)"
  - "Integration test mocks db.transaction instead of hitting live Postgres — matches src/__tests__/correctness/ precedent; live-DB ingest validation deferred to Phase 26 worker tests + Phase 27 route handler (VALIDATION.md Manual-Only)"
  - "embeddings[i] accessed inside chunks.map; eslint-disable security/detect-object-injection with justification comment (i bounded by chunks.length, embed() returns len(chunks) vectors by construction) — mirrors embeddings.ts:58 precedent"

metrics:
  duration_min: 7
  tasks_completed: 2
  files_created: 2
  files_modified: 0
  tests_added: 6
  tests_passing: 6
  kb_suite_total: 31
  kb_suite_passing: 31
  completed_date: 2026-04-19
---

# Phase 25 Plan 05: Ingest Composer Summary

**One-liner:** `ingestDocument()` — single transactional KB-ingest entry point composing extract/chunk/embed primitives with tx-internal IDOR guard, atomic counter updates, and network I/O scoped OUTSIDE `db.transaction` (Pitfall 4 avoided).

## What Was Built

A thin composer, not a new primitive. All four of Phase 25's prior-wave outputs (`extractByMime`, `chunkText`, `embed`, Drizzle tx) flow through this one function, which Phase 26's BullMQ worker will call per-job and Phase 27's upload route will call per-request. This is the first `db.transaction()` call site in the codebase — the pattern here becomes the template for future multi-write operations.

## Public API

```typescript
// src/lib/knowledge-base/ingest.ts
export interface IngestParams {
  kbId: string         // target KB — ownership verified inside tx (T-25-03)
  userId: string       // authenticated caller — NIM key lookup + KB ownership predicate
  sourceRef: string    // opaque source identifier, persisted in chunk.metadata.source
  buffer: Buffer       // document bytes
  mimeType: string     // extractor dispatch key (extractByMime whitelist)
}

export interface IngestResult {
  chunksAdded: number  // 0 if empty/whitespace-only, N if embedded+persisted
}

export async function ingestDocument(params: IngestParams): Promise<IngestResult>
```

## Composition — Which Primitives Flow Through

| Step | Primitive | Source Plan | Scope |
|------|-----------|-------------|-------|
| 1 | `extractByMime(mimeType, buffer)` | 25-04 | OUTSIDE tx (may throw `DocumentExtractionError`) |
| 2 | Empty-text short-circuit | — | OUTSIDE tx (returns `{chunksAdded:0}` before NIM/DB) |
| 3 | `chunkText(text)` | 25-04 (chunker unchanged) | OUTSIDE tx |
| 4 | `embed(chunks, userId)` | 25-02 | OUTSIDE tx (NIM 429 retry up to 7s — Pitfall 4 avoided) |
| 5 | `db.transaction(async (tx) => ...)` | 25-01 (schema) + Drizzle | OPENS tx |
| 5a | `tx.query.knowledgeBases.findFirst` with `id AND userId` | 25-01 | INSIDE tx — IDOR guard (T-25-03) |
| 5b | `tx.insert(knowledgeChunks).values([...])` | 25-01 (vector 1024) | INSIDE tx |
| 5c | `tx.update(knowledgeBases).set({counters, lastIngestedAt})` | 25-01 | INSIDE tx — atomic SQL-expr increments |

## Pitfall 4 Guardrail — `await embed(...)` appears BEFORE `db.transaction(...)`

Verified by line-order grep:

```
src/lib/knowledge-base/ingest.ts:
  line 54: const embeddings = await embed(chunks, userId)
  line 57: return db.transaction(async (tx) => {
```

54 < 57 ⇒ NIM network call (with up to 7s 429 backoff) never holds a Postgres connection open. Under concurrency, this prevents the postgres-js pool from being saturated by in-flight ingest requests.

## Test Output Snapshot

```
 RUN  v3.2.4

 ✓ src/__tests__/knowledge-base/embed.test.ts (5 tests) 7ms
 ✓ src/__tests__/knowledge-base/extract.markdown.test.ts (2 tests) 2ms
 ✓ src/__tests__/knowledge-base/extract.text.test.ts (3 tests) 4ms
 ✓ src/__tests__/knowledge-base/chunk.test.ts (7 tests) 4ms
 ✓ src/__tests__/knowledge-base/ingest.test.ts (6 tests) 15ms
 ✓ src/__tests__/knowledge-base/extract.docx.test.ts (4 tests) 70ms
 ✓ src/__tests__/knowledge-base/extract.pdf.test.ts (4 tests) 170ms

 Test Files  7 passed (7)
      Tests  31 passed (31)
```

The 6 new `ingest.test.ts` tests:

1. **Happy path:** extract + chunk + embed + tx writes; asserts `mockFetch` called (embed ran), `txTransaction` called once, `txInsert` + `txUpdate` each called once, `chunksAdded >= 1`.
2. **Whitespace short-circuit:** `Buffer.from("   \n\n   ")` → `{chunksAdded:0}`; `mockFetch` + `txTransaction` NOT called.
3. **IDOR guard:** `kbFindFirst` returns `undefined` → rejects with `/Knowledge base not found/`; `txInsert` + `txUpdate` NOT called.
4. **MissingCredentialError:** `credFindFirst` returns `undefined` → `embed()` throws `MissingCredentialError`; `txTransaction` NOT called.
5. **429 exhaustion:** 4×429 queued + fake timers advanced 1s/2s/4s → rejects with `/NIM API error 429/`; `txTransaction` NOT called.
6. **Counter SQL shape:** asserts `set({...})` payload has `chunkCount` + `documentCount` as Drizzle `sql` objects (typeof === "object"), not literal numbers — proves counters are evaluated atomically by Postgres, no read-modify-write race.

## Integration Test Coverage Note — Deferred to VALIDATION.md "Manual-Only"

Per Plan 05's `<behavior>` section and `VALIDATION.md`, auto tests here mock `db.transaction` rather than run against a live Postgres. Rationale:

- **Phase 25 boundary:** The goal is to prove composition semantics (ordering, short-circuit, guard triggers, payload shape). Those assertions are naturally over the mock's call record.
- **Live-DB validation owners:** Phase 26's worker tests (hitting a real DB via BullMQ job handler) and Phase 27's route handler tests (E2E via route → ingest → DB).
- **Why the mock is safe:** The transaction semantics under test (auto-rollback on throw) are Drizzle-internal — already covered by Drizzle's own tests. What this plan tests is the *contract* between `ingestDocument` and `tx` — that it uses `tx` (not `db`), calls `findFirst` before `insert`, and passes `sql` expressions for counters.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Lint correctness] Added eslint-disable for `embeddings[i]` index access**
- **Found during:** Task 1 verification (`pnpm exec eslint src/lib/knowledge-base/ingest.ts --max-warnings 0`)
- **Issue:** `security/detect-object-injection` fires on `embeddings[i]` in `chunks.map((content, i) => ({ embedding: embeddings[i], ... }))`. Would cause `pnpm lint --max-warnings 0` to add +1 warning to baseline.
- **Fix:** Added `// eslint-disable-next-line security/detect-object-injection` with justification comment (i is a numeric loop index bounded by chunks.length; embed() returns len(chunks) vectors by construction). Mirrors the pattern already used in `src/lib/knowledge-base/embeddings.ts:58` for the same rule.
- **Files modified:** `src/lib/knowledge-base/ingest.ts`
- **Commit:** 1b6414b (squashed — fix applied before the Task 1 commit)

No other deviations. Plan executed as written.

## Deferred Issues (Pre-existing, out of scope — Scope Boundary rule)

`pnpm lint --max-warnings 0` and `pnpm build` both fail at HEAD with issues entirely unrelated to this plan:

- **Lint baseline (95 problems at HEAD without my changes):** 3 errors + 92 warnings across `src/actions/`, `src/workers/execution.worker.ts`, `packages/cli/`, etc. My `ingest.ts` adds 0 warnings (verified via direct `eslint src/lib/knowledge-base/ingest.ts`). Also re-confirmed in `deferred-items.md` entries from Plan 02.
- **Build TS baseline error:** `packages/cli/src/commands/watch.ts:191` `Type error: Object is possibly 'undefined'` — CLI package, not the Next.js app. Confirmed pre-existing via `git stash && pnpm build`. Already in `deferred-items.md`.
- **Build TS baseline errors for scripts/tests:** `scripts/build-kb-fixtures.ts` imports `pdf-lib`/`docx` (transient devdeps uninstalled after fixture generation — expected per Plan 04 summary); `src/__tests__/correctness/error-normalizer.test.ts` missing `@types/vitest` globals — none of these touch ingest.ts.

Actions for these: none — out of scope per Scope Boundary. The `src/lib/knowledge-base/ingest.ts` file itself type-checks cleanly (zero TS errors when grepped against `tsc --noEmit` output) and lints cleanly (zero eslint warnings when eslint is run directly on the file).

## Threat Model Confirmation

| Threat ID | Category | Mitigation Applied | Test Proving It |
|-----------|----------|--------------------|-----------------|
| T-25-03 | Tampering (IDOR via kbId) | Tx-internal `findFirst` with `eq(id, kbId) AND eq(userId, userId)` → throw on null | Test 3 (IDOR guard): `kbFindFirst.mockResolvedValueOnce(undefined)` → rejects with `/Knowledge base not found/`; `txInsert`/`txUpdate` not called |
| T-25-01 | Silent credential failure | `embed()` throws `MissingCredentialError`; `ingestDocument` does not catch → tx never opens → no zero-vector rows | Test 4 (MissingCredentialError rollback): `credFindFirst.mockResolvedValueOnce(undefined)` → rejects with `MissingCredentialError`; `txTransaction` not called |
| T-25-02 | Malicious document | Inherited from Plan 04 — extractByMime wraps extractor libs in try/catch → `DocumentExtractionError` propagates BEFORE tx opens | Covered by Plan 04's `extract.*.test.ts` corrupt-fixture cases; ingest.test.ts does not duplicate |
| T-25-04 | Information disclosure via error messages | "Knowledge base not found or not owned by user" — ambiguous, prevents enumeration. `MissingCredentialError` message is fixed. | Test 3 asserts on `/Knowledge base not found/` regex; no enumeration possible |
| Pitfall 4 | Connection pool exhaustion | `await embed(chunks, userId)` on line 54 is strictly BEFORE `db.transaction(...)` on line 57 — NIM 429 retry (up to 7s) never holds a Postgres connection | Grep-verified line ordering; plan acceptance criterion `awk` check returns embed<tx |

No new threat surface introduced. No `threat_flag:` rows.

## Stubs / Known Issues

None. The function is complete and production-ready; Phase 26's worker can import it as-is.

## Commits

- `1b6414b` — `feat(25-05): ingestDocument composer — transactional extract/chunk/embed/persist (KB-INGEST-06, T-25-03)` (src/lib/knowledge-base/ingest.ts, +89)
- `209a8db` — `test(25-05): ingestDocument happy path, IDOR guard, rollback, counter shape (KB-INGEST-06)` (src/__tests__/knowledge-base/ingest.test.ts, +182)

## Self-Check: PASSED

- File exists: `src/lib/knowledge-base/ingest.ts` (89 lines) — FOUND
- File exists: `src/__tests__/knowledge-base/ingest.test.ts` (182 lines) — FOUND
- Commit 1b6414b: FOUND in git log
- Commit 209a8db: FOUND in git log
- Exports: `ingestDocument`, `IngestParams`, `IngestResult` — all present
- `db.transaction(async (tx)` — exactly 1 occurrence
- IDOR guard both predicates (`eq(knowledgeBases.id, kbId), eq(knowledgeBases.userId, userId)`) — present
- `documentCount: sql` — present
- `lastIngestedAt: new Date()` — present
- `import "server-only"` — present
- Pitfall 4 ordering: embed (line 54) < db.transaction (line 57) — confirmed
- Test file has 6 `it(...)` blocks — confirmed
- `pnpm test src/__tests__/knowledge-base/ingest.test.ts --run` — 6/6 PASSED
- `pnpm test src/__tests__/knowledge-base --run` — 31/31 PASSED (full KB suite)
- eslint on new files — 0 warnings
