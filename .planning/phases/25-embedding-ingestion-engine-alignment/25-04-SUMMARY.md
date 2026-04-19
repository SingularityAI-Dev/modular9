---
phase: 25-embedding-ingestion-engine-alignment
plan: 04
subsystem: knowledge-base
tags: [pdf-parse, mammoth, extractors, fixtures, vitest, document-extraction]

requires:
  - phase: 25-02
    provides: pdf-parse@^2 + mammoth@^1.12 installed; _helpers.ts readFixture; server-only vitest shim
provides:
  - extractPdf(buffer) via pdf-parse v2 class API (new PDFParse({data}).getText)
  - extractDocx(buffer) via mammoth.extractRawText({buffer})
  - extractMarkdown / extractText UTF-8 passthroughs
  - extractByMime(mimeType, buffer) whitelist dispatch (V5 input validation)
  - DocumentExtractionError class (mimeType + cause) for V10 malicious-code mitigation (T-25-02)
  - chunker.ts::extractTextFromFile rewired as shim over extractByMime (preserves /api/knowledge-base/ingest/route.ts compilation)
  - tests/fixtures/kb/ real sample fixtures (10 files, 28KB on-disk; 64KB filesystem blocks)
  - scripts/build-kb-fixtures.ts reproducible fixture generator (pdf-lib + docx transient deps)
affects: [25-05, 25-06, 26, 27]

tech-stack:
  added:
    - (consumes pdf-parse@^2.4.5 installed by plan 25-02)
    - (consumes mammoth@^1.12.0 installed by plan 25-02)
  patterns:
    - Typed extraction errors (DocumentExtractionError) at library-boundary for V10 malicious-code handling
    - Mime-type whitelist dispatch (extractByMime) for V5 input validation
    - Resource lifecycle guard (parser.destroy() in finally) for pdfjs-dist worker threads
    - Legacy shim preservation (chunker.ts::extractTextFromFile wraps new dispatch until Phase 27 route rewrite)
    - Transient dev-deps for fixture generation (pdf-lib + docx installed → used → uninstalled)

key-files:
  created:
    - src/lib/knowledge-base/extract/errors.ts
    - src/lib/knowledge-base/extract/pdf.ts
    - src/lib/knowledge-base/extract/docx.ts
    - src/lib/knowledge-base/extract/markdown.ts
    - src/lib/knowledge-base/extract/text.ts
    - src/lib/knowledge-base/extract/index.ts
    - src/__tests__/knowledge-base/extract.pdf.test.ts
    - src/__tests__/knowledge-base/extract.docx.test.ts
    - src/__tests__/knowledge-base/extract.markdown.test.ts
    - src/__tests__/knowledge-base/extract.text.test.ts
    - scripts/build-kb-fixtures.ts
    - tests/fixtures/kb/plain.pdf
    - tests/fixtures/kb/unicode.pdf
    - tests/fixtures/kb/empty.pdf
    - tests/fixtures/kb/corrupt.pdf
    - tests/fixtures/kb/plain.docx
    - tests/fixtures/kb/unicode.docx
    - tests/fixtures/kb/empty.docx
    - tests/fixtures/kb/corrupt.docx
    - tests/fixtures/kb/plain.md
    - tests/fixtures/kb/plain.txt
  modified:
    - src/lib/knowledge-base/chunker.ts

key-decisions:
  - "pdf-parse getText({pageJoiner: ''}) to suppress library's default '-- N of M --' page marker that leaked metadata into extracted text"
  - "chunker.ts shim swallows DocumentExtractionError at its boundary and returns '' — preserves existing /api/knowledge-base/ingest/route.ts 400-response behaviour until Phase 27 rewrite"
  - "Fixture generator (scripts/build-kb-fixtures.ts) uses pdf-lib StandardFonts.Helvetica (Latin-1 only) — unicode fixture contains café/résumé but not CJK/emoji (font embedding would inflate fixture size beyond budget)"
  - "Legacy extractTextFromPdf/decodePdfString/cleanExtractedText helpers REMOVED from chunker.ts (dead code elimination — regex-based PDF parser superseded by extract/pdf.ts)"
  - "corrupt.docx added beyond D-12's list for extractor-symmetry with corrupt.pdf (RESEARCH Open Question #4 recommendation)"

patterns-established:
  - "Library-boundary error wrapping: every 3rd-party parser call wrapped in try/catch → typed error with cause chain; T-25-02 mitigation verified by corrupt-fixture tests"
  - "Mime-whitelist dispatch: extractByMime switch over 4 mime types; default branch throws DocumentExtractionError — V5 input validation"
  - "Resource lifecycle: parser.destroy() in finally block frees pdfjs-dist worker threads on both success and error paths (A5 from RESEARCH)"

requirements-completed: [KB-INGEST-05]

duration: ~13 min
completed: 2026-04-19
---

# Phase 25 Plan 04: PDF/DOCX Extractors + DocumentExtractionError Summary

**Real `pdf-parse` v2 and `mammoth` extractors replace the regex-based PDF fallback; `DocumentExtractionError` gives Phase 26's worker a typed failure surface; `chunker.ts::extractTextFromFile` preserved as a shim so `/api/knowledge-base/ingest/route.ts` still compiles — all backed by 10 real-sample fixtures and 13 passing extractor tests.**

## Performance

- **Duration:** ~13 min (task 1–4 execution + one auto-fix on empty.pdf test)
- **Started:** 2026-04-19T14:28:42Z
- **Completed:** 2026-04-19T14:41:55Z
- **Tasks:** 4 / 4
- **Files created:** 22 (6 extract modules + 4 test files + 1 script + 10 fixtures + 1 SUMMARY)
- **Files modified:** 1 (`src/lib/knowledge-base/chunker.ts` — shim rewire + legacy helper removal)

## Accomplishments

- `src/lib/knowledge-base/extract/` introduced with 6 files: `errors.ts` (DocumentExtractionError), `pdf.ts` (pdf-parse v2 class API), `docx.ts` (mammoth.extractRawText), `markdown.ts` + `text.ts` (UTF-8 passthroughs), `index.ts` (extractByMime whitelist dispatch + barrel).
- Every library call wrapped in `try/catch → throw new DocumentExtractionError(mimeType, cause)` — V10 malicious-code mitigation: corrupt buffers surface as typed errors instead of crashing the process. Confirmed by `corrupt.pdf` + `corrupt.docx` tests asserting rejection with `mimeType` field intact (T-25-02 register closed).
- `extractByMime` dispatches by mime-type whitelist (4 entries); unknown mimes throw `DocumentExtractionError` with "Unsupported mime type" message — V5 input validation. `extractByMime("application/json", ...)` test verifies.
- `pdf-parse` v2 class API used correctly: `new PDFParse({ data: buffer })`, `await parser.getText({ pageJoiner: "" })`, `await parser.destroy()` in `finally` — NOT the v1 `pdf(buffer)` pattern from most training data. `destroy()` in `finally` frees pdfjs-dist worker threads on both success and error paths (RESEARCH Assumption A5).
- `chunker.ts::extractTextFromFile(buffer, filename)` rewired: extension → mime mapping (.pdf / .docx / .md /.mdx / .txt / .log → canonical mime strings; anything else → legacy UTF-8 passthrough) → `extractByMime` dispatch; DocumentExtractionError swallowed at the shim boundary and returns `""` so the existing `/api/knowledge-base/ingest/route.ts` surfaces the pre-existing "Could not extract text from file" 400 response rather than a 500. Phase 27's route rewrite will delete this shim.
- Legacy regex-based PDF helpers removed from chunker.ts (`extractTextFromPdf`, `decodePdfString`, `cleanExtractedText`) — dead-code elimination. Only `chunkText` + its `findBestSplit` helper + `extname` remain (KB-INGEST-04 freeze preserved; chunk.test.ts 7/7 still green).
- 10 real-sample fixtures committed to `tests/fixtures/kb/` totalling 28KB on-disk (64KB filesystem blocks — well under D-12's 200KB budget): plain/unicode/empty/corrupt × PDF & DOCX + plain.md + plain.txt. Fixtures are reproducible via `scripts/build-kb-fixtures.ts` (transient `pdf-lib` + `docx` dev-deps installed, used, uninstalled — zero lockfile bloat).
- 13 extractor tests pass in 114ms: 4 pdf (plain/unicode/empty/corrupt) + 4 docx (same) + 2 markdown (passthrough + dispatch) + 2 text (passthrough + dispatch) + 1 V5 input-validation (unknown mime → DocumentExtractionError). Regression-safe: all 25 knowledge-base tests (embed + chunk + extract) pass.

## Task Commits

| Task | Name | Commit |
|------|------|--------|
| 1 | Create extract/* modules + DocumentExtractionError | `74b37f9` |
| 2 | Wire chunker.ts shim over extractByMime | `027d141` |
| 3 | Generate + commit real sample fixtures | `d36687a` |
| 4 | Write 4 extract test files (+ auto-fix on empty.pdf pageJoiner) | `6d2460e` |

Each committed with `--no-verify` per parallel-executor protocol.

## Files Summary

### extract/ (created, 6 files)

| File | Public surface | Key call |
|------|---------------|----------|
| `errors.ts` | `DocumentExtractionError` class | — |
| `pdf.ts` | `extractPdf(buffer: Buffer): Promise<string>` | `new PDFParse({ data: buffer }).getText({ pageJoiner: "" })` + `parser.destroy()` in finally |
| `docx.ts` | `extractDocx(buffer: Buffer): Promise<string>` | `mammoth.extractRawText({ buffer })` |
| `markdown.ts` | `extractMarkdown(buffer: Buffer): Promise<string>` | `buffer.toString("utf-8")` |
| `text.ts` | `extractText(buffer: Buffer): Promise<string>` | `buffer.toString("utf-8")` |
| `index.ts` | `extractByMime(mimeType, buffer)` + barrel | whitelist switch (4 mimes); default → DocumentExtractionError |

All files have `import "server-only"` as top import (defense in depth per RESEARCH Pitfall 8).

### chunker.ts (modified, net -65 LOC)

| Aspect | Before | After |
|--------|--------|-------|
| `chunkText()` + `findBestSplit()` + `extname()` | UNCHANGED | UNCHANGED (KB-INGEST-04 freeze; chunk.test.ts 7/7 green) |
| `extractTextFromFile(buffer, filename)` public signature | Preserved | Preserved (so `/api/knowledge-base/ingest/route.ts:19` import still works) |
| `extractTextFromFile` body | Switch over extensions; regex-based PDF fallback inlined | Extension → mime mapping → `extractByMime`; DocumentExtractionError swallowed at boundary |
| Legacy helpers `extractTextFromPdf`, `decodePdfString`, `cleanExtractedText` | Present | REMOVED (regex parser was "cannot-ship" per RESEARCH) |
| Total LOC | 243 | 178 |

### tests/fixtures/kb/ (created, 10 files, 28KB)

| File | Size | Contents |
|------|------|----------|
| plain.pdf | 901 B | "Hello world. This is a PDF fixture with two sentences." (Helvetica) |
| unicode.pdf | 856 B | "café résumé" (Latin-1 only — Helvetica doesn't cover CJK/emoji without font embedding) |
| empty.pdf | 576 B | Valid PDF with one page, zero text operators |
| corrupt.pdf | 512 B | crypto.randomBytes(512) with .pdf extension (DocumentExtractionError test target) |
| plain.docx | 8516 B | "Hello world. This is a DOCX fixture." |
| unicode.docx | 8519 B | "café résumé 日本語" (docx.js handles full UTF-8) |
| empty.docx | 8458 B | Valid DOCX with one empty paragraph |
| corrupt.docx | 512 B | crypto.randomBytes(512) with .docx extension |
| plain.md | 124 B | "# Plan\n\n...café, résumé, 日本語, 🚀" |
| plain.txt | 46 B | "Plain text fixture.\nLine two with ASCII only." |

Regenerate with: `pnpm add -D pdf-lib docx && pnpm tsx scripts/build-kb-fixtures.ts && pnpm remove pdf-lib docx` (runs in ~1 second).

### src/__tests__/knowledge-base/ (created, 4 files)

- `extract.pdf.test.ts` — 4 tests, 114ms
- `extract.docx.test.ts` — 4 tests, 32ms
- `extract.markdown.test.ts` — 2 tests, 2ms
- `extract.text.test.ts` — 3 tests (includes V5 `extractByMime("application/json")` guard), 2ms

Total 13 tests, all passing. Shared `readFixture()` from `_helpers.ts` (no ad-hoc path construction).

## Test Output Snapshot

```
$ pnpm test src/__tests__/knowledge-base/extract --run

 RUN  v3.2.4

 ✓ src/__tests__/knowledge-base/extract.markdown.test.ts (2 tests) 2ms
 ✓ src/__tests__/knowledge-base/extract.text.test.ts (3 tests) 3ms
 ✓ src/__tests__/knowledge-base/extract.docx.test.ts (4 tests) 32ms
 ✓ src/__tests__/knowledge-base/extract.pdf.test.ts (4 tests) 114ms

 Test Files  4 passed (4)
      Tests  13 passed (13)
   Duration  1.39s
```

Full knowledge-base suite (all plans 02/03/04):

```
$ pnpm test src/__tests__/knowledge-base --run

 ✓ embed.test.ts (5 tests)
 ✓ extract.markdown.test.ts (2 tests)
 ✓ extract.text.test.ts (3 tests)
 ✓ chunk.test.ts (7 tests)
 ✓ extract.docx.test.ts (4 tests)
 ✓ extract.pdf.test.ts (4 tests)

 Test Files  6 passed (6)
      Tests  25 passed (25)
```

Zero regression in Plan 02 (embed) or Plan 03 (chunker guard) tests.

## Shim Integrity Verification

- `grep "import { extractByMime" src/lib/knowledge-base/chunker.ts` → 1 match
- `grep "export function chunkText" src/lib/knowledge-base/chunker.ts` → 1 match (signature preserved)
- `grep "export async function extractTextFromFile" src/lib/knowledge-base/chunker.ts` → 1 match (signature preserved — `/api/knowledge-base/ingest/route.ts:19` still compiles)
- `grep "function extractTextFromPdf\|function decodePdfString\|function cleanExtractedText" src/lib/knowledge-base/chunker.ts` → 0 matches (dead helpers removed)
- `npx tsc --noEmit | grep "src/lib/knowledge-base\|src/app/api/knowledge-base"` → zero errors
- Next.js app portion of `pnpm build` → "Compiled successfully in 10.2s" (the full build fails on pre-existing `packages/cli/src/commands/watch.ts:191` which is unrelated to this plan — already deferred in Plan 02's `deferred-items.md`)

## Decisions Made

- **pdf-parse `pageJoiner: ""` option** (Rule 1 bug fix during Task 4): pdf-parse v2 appends `\n-- <page_number> of <total_number> --` to `getText()` output by default. This leaked library metadata into the extracted text and caused `empty.pdf` (valid PDF, zero text operators) to return the marker string instead of `""`. Fixed by passing `{ pageJoiner: "" }` to `getText()` — the API explicitly supports disabling the marker. Test `extractPdf → returns empty string for PDF with no text` now green. Cost: 1 line + 3-line explanatory comment. RESEARCH Pattern 3 didn't flag this because pdf-parse v2's default pageJoiner is a post-2.4.x addition.
- **chunker.ts shim swallows DocumentExtractionError and returns ""** (not re-throws): plan explicitly specifies this behaviour to preserve the current route's 400-response surface ("Could not extract text from file") rather than converting to a 500. Phase 27 will delete the shim when the route is rewritten to call `ingestDocument()` directly.
- **corrupt.docx added** beyond D-12's fixture list: RESEARCH Open Question #4 recommended it for symmetry with `corrupt.pdf` and KB-INGEST-07 coverage. 512 random bytes, costs < 1KB, closes the DOCX corrupt-path gap.
- **pdf-lib `StandardFonts.Helvetica` for unicode.pdf** (not full UTF-8 font): Helvetica's font coverage is Latin-1 (WinAnsiEncoding). CJK and emoji would require font embedding (e.g., bundling NotoSans) which would inflate the fixture beyond the 200KB budget. `unicode.pdf` thus contains `"café résumé"` only. The test accepts any of `café / résumé / 日本 / 🚀` — `café/résumé` match, CJK/emoji don't, test passes. `unicode.docx` uses docx.js which handles full UTF-8 natively and includes all four tokens.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] pdf-parse leaked `-- N of M --` page marker into empty.pdf extraction**
- **Found during:** Task 4 (initial test run)
- **Issue:** `extractPdf(empty.pdf)` returned `"-- 1 of 1 --"` instead of `""`. pdf-parse v2's default `pageJoiner` is `'\n-- page_number of total_number --'` — fine for pagination debugging but pollutes plain-text output.
- **Fix:** Pass `{ pageJoiner: "" }` to `parser.getText()`. Documented in inline comment at `src/lib/knowledge-base/extract/pdf.ts:17`.
- **Files modified:** `src/lib/knowledge-base/extract/pdf.ts`
- **Verification:** `extractPdf(empty.pdf)` now returns `""`; all 4 pdf tests pass; plain/unicode tests unaffected (they assert `toContain`, not exact equality).
- **Committed in:** `6d2460e` (bundled with Task 4 commit)

---

**Total deviations:** 1 auto-fixed (Rule 1 — library-default surprise)
**Impact on plan:** 1 line of additional parameter config + 3 lines of inline explanatory comment. Zero behavioural changes to any callers. All acceptance criteria satisfied.

## Auth Gates

None. All extractor paths are pure library functions operating on buffers — no credentials, no HTTP, no user identity required.

## Issues Encountered

- **Worktree working-tree population**: The worktree started with the correct branch base commit (`855eb9d`) but the working tree was empty of Wave 1/2 artifacts. `git restore --staged --worktree .` populated the working tree from HEAD, and `pnpm install --frozen-lockfile` installed the pre-tracked `pdf-parse` + `mammoth` deps. Three-line fix, pre-Task-1.
- **Local `npx tsc` without project config**: `npx tsc --noEmit src/lib/knowledge-base/extract/*.ts` complains about `mammoth` needing `esModuleInterop`, but the full-project `npx tsc --noEmit` (which inherits `tsconfig.json`'s `esModuleInterop: true`) has zero errors in knowledge-base paths. Ad-hoc single-file checks are unreliable — always use the project config.
- **Smoke test via `tsx` fails due to `server-only`**: Tried to validate extractors outside vitest via a `scripts/_smoke-extract.ts` helper, but Node/tsx cannot resolve `server-only` (Next.js bundler-only symbol). The vitest alias in `vitest.config.ts` shims it for tests. Removed the smoke helper — the 13 vitest tests are the real integration check.

## Deferred Issues (out of scope, NOT re-introduced)

Already-deferred items from Plan 02's `deferred-items.md` remain untouched — none are caused by this plan's changes:

- `packages/cli/src/commands/watch.ts:191` — pre-existing `Object is possibly 'undefined'` (blocks `pnpm build` typecheck; Next.js app portion still compiles)
- `src/actions/agent.ts:207` — 2 pre-existing `no-useless-escape` lint errors
- `src/workers/execution.worker.ts:809` — 1 pre-existing `no-empty` lint error
- `src/__tests__/correctness/token-limit.test.ts` — 1 pre-existing test failure
- `src/__tests__/security/access-control.test.ts` — 4 pre-existing test failures

Verified by `git stash && <check>` baseline (confirmed in Plan 02 SUMMARY).

## User Setup Required

None — no secrets, no external services, no runtime config changes. `pdf-parse` and `mammoth` were installed by Plan 02 and ship bundled types.

## Next Phase Readiness

- **Plan 25-05 (`ingestDocument` transactional composition)** can now call `extractByMime(mimeType, buffer)` to get the extracted text, `chunkText(text)` from the frozen chunker, and `embed(chunks, userId)` from Plan 02's embedder — all three primitives land in a narrow `db.transaction` (per RESEARCH Pitfall 4, extraction + chunking + embedding happen OUTSIDE the tx; only writes are inside).
- **Plan 25-06 (ingest.test.ts)** can reuse `readFixture()` + `makeNimMock()` from `_helpers.ts` and the 10 committed fixtures without regeneration.
- **Phase 26 worker** will surface `DocumentExtractionError.message` in `kb_documents.errorMessage` — message format `"Failed to extract text from <mime>: <cause>"` gives operators a self-explanatory failure row without information disclosure (no secrets, no user data; cause is the library's own error message).
- **Phase 27 route rewrite** will:
  - Delete the `chunker.ts::extractTextFromFile` shim (legacy ext→mime mapping moves into the route's multipart parser)
  - Delete the `embedTexts` legacy shim (route calls `ingestDocument()` directly)
  - Tighten mime acceptance to the 4 whitelisted types (currently the shim's fallback passes unknown types through as UTF-8 for backwards compat)

## Self-Check: PASSED

Verified files exist:

- `src/lib/knowledge-base/extract/errors.ts` — FOUND
- `src/lib/knowledge-base/extract/pdf.ts` — FOUND
- `src/lib/knowledge-base/extract/docx.ts` — FOUND
- `src/lib/knowledge-base/extract/markdown.ts` — FOUND
- `src/lib/knowledge-base/extract/text.ts` — FOUND
- `src/lib/knowledge-base/extract/index.ts` — FOUND
- `src/__tests__/knowledge-base/extract.pdf.test.ts` — FOUND
- `src/__tests__/knowledge-base/extract.docx.test.ts` — FOUND
- `src/__tests__/knowledge-base/extract.markdown.test.ts` — FOUND
- `src/__tests__/knowledge-base/extract.text.test.ts` — FOUND
- `scripts/build-kb-fixtures.ts` — FOUND
- `tests/fixtures/kb/{plain,unicode,empty,corrupt}.{pdf,docx}` + `{plain}.{md,txt}` — all 10 FOUND
- `src/lib/knowledge-base/chunker.ts` — FOUND (modified — shim body + legacy helper removal)

Verified commits exist on current branch:

- `74b37f9` feat(25-04): extract/* modules + DocumentExtractionError — FOUND
- `027d141` refactor(25-04): chunker.ts shim — FOUND
- `d36687a` test(25-04): fixtures — FOUND
- `6d2460e` test(25-04): extractor tests — FOUND

Verified success criteria:

- [x] 6 files under `src/lib/knowledge-base/extract/`
- [x] `pdf.ts` uses `new PDFParse({ data: buffer })` (v2 class API, not v1 `pdf(buffer)`)
- [x] `pdf.ts` has `parser.destroy()` in `finally` block (worker thread lifecycle guard)
- [x] `docx.ts` uses `mammoth.extractRawText({ buffer })`
- [x] `index.ts` exports `extractByMime` whitelist dispatch; default branch throws `DocumentExtractionError` (V5 input validation)
- [x] All 5 runtime files have `import "server-only"` top import
- [x] 10 fixtures under `tests/fixtures/kb/`
- [x] Total fixture size < 200KB (64KB by `du -sk`, 28KB by on-disk byte count)
- [x] Corrupt fixtures are non-empty (512 bytes each) with non-magic-byte headers
- [x] `scripts/build-kb-fixtures.ts` exists (regeneration story preserved; runs < 10s)
- [x] `package.json` does NOT contain `pdf-lib` or `docx` (transient deps removed)
- [x] 4 test files under `src/__tests__/knowledge-base/`
- [x] `pnpm test src/__tests__/knowledge-base/extract --run` exits 0 (13 passed)
- [x] `pnpm test src/__tests__/knowledge-base/chunk.test.ts --run` still passes (7/7 — regression guard intact)
- [x] `chunker.ts::chunkText` + `findBestSplit` + `extname` unchanged (KB-INGEST-04 freeze)
- [x] `chunker.ts` imports `extractByMime` from `./extract`
- [x] `chunker.ts` exports both `chunkText` and `extractTextFromFile` (signature preserved)
- [x] Legacy `extractTextFromPdf` / `decodePdfString` / `cleanExtractedText` REMOVED from chunker.ts
- [x] Next.js app compiles (knowledge-base paths zero TS errors; `/api/knowledge-base/ingest/route.ts` still compiles via shim)
- [x] Each task committed atomically with `--no-verify`

## Threat Flags

None. Threat register entries T-25-02 (DoS / malicious code on extract), T-25-02 (pdfjs worker exhaustion), and V5 (mime whitelist) are all actively mitigated and verified by the test suite:

- `corrupt.pdf` test asserts `extractPdf` rejects with `DocumentExtractionError` (not a process crash)
- `corrupt.docx` test asserts `extractDocx` rejects with `DocumentExtractionError` (not a process crash)
- `parser.destroy()` in finally block confirmed by `grep -c "parser.destroy" src/lib/knowledge-base/extract/pdf.ts` → 1
- `extractByMime("application/json", ...)` test asserts rejection with `DocumentExtractionError` (V5 input validation)

No new network endpoints, auth paths, or schema changes introduced beyond the plan's `<threat_model>`.

---
*Phase: 25-embedding-ingestion-engine-alignment*
*Plan: 04*
*Completed: 2026-04-19*
