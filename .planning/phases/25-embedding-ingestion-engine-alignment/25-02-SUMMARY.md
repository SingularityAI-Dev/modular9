---
phase: 25-embedding-ingestion-engine-alignment
plan: 02
subsystem: knowledge-base
tags: [nvidia-nim, embeddings, pgvector, vitest, pdf-parse, mammoth, drizzle]

requires:
  - phase: 25-01
    provides: vector(1024) schema + migration 0007 (DB layer matches new embed() output)
provides:
  - embed(texts, userId) public API that resolves NVIDIA credential internally and throws on any failure mode
  - embedQuery(text, userId) variant with same semantics
  - embedTexts(texts, apiKey) backwards-compat shim for legacy ingest route
  - retriever.ts refactored to call embedQuery(query, userId); internal credential lookup removed
  - Shared NIM mock test helpers (_helpers.ts) for Plans 04 and 05
  - vitest server-only shim (enables SUT files with `import "server-only"` to load in tests)
  - pdf-parse@^2 and mammoth@^1.12 installed (Plan 04 extractors consume these)
affects: [25-04, 25-05, 25-06, 26, 27]

tech-stack:
  added:
    - pdf-parse@^2.4.5 (PDF text extraction, Plan 04)
    - mammoth@^1.12 (DOCX text extraction, Plan 04)
  patterns:
    - Credential-internalized public API (embed/embedQuery own their own NVIDIA key lookup)
    - HTTP-status-based retry classification (429 only triggers backoff; other non-2xx fail fast)
    - Throw-on-failure for embedders called inside transactional ingest
    - vi.hoisted() for vi.mock references that need pre-hoisting initialization
    - vitest alias shim for Next.js runtime guards (server-only)

key-files:
  created:
    - src/__tests__/knowledge-base/_helpers.ts
    - src/__tests__/knowledge-base/embed.test.ts
    - src/__tests__/_shims/server-only.ts
  modified:
    - src/lib/knowledge-base/embeddings.ts
    - src/lib/knowledge-base/retriever.ts
    - vitest.config.ts
    - package.json
    - pnpm-lock.yaml

key-decisions:
  - "vitest alias 'server-only' to an empty shim so SUT files using the Next.js runtime guard can be loaded in tests"
  - "vi.hoisted() wraps mock references consumed by vi.mock factories (hoisting order constraint)"
  - "RETRY_DELAYS_MS = [1000, 2000, 4000] — literal array, not parameterized; matches Phase 26 worker-level policy (D-04)"
  - "embedTexts shim kept (legacy /api/knowledge-base/ingest/route.ts compiles); behaviour tightened to throw-on-failure (Phase 27 deletes the shim)"

patterns-established:
  - "Credential-internalized library API: functions that need BYOK credentials take userId, not apiKey — callers never see keys"
  - "Transactional-ingest-safe embedder: throws on any failure so tx rollback is automatic; no silent-empty-array swallow"
  - "Shared test helper module per subsystem (_helpers.ts) for fetch mocks + fixture loaders"

requirements-completed: [KB-INGEST-03]

duration: ~12 min
completed: 2026-04-19
---

# Phase 25 Plan 02: Embedder Credential-Internalized API + Throw-on-Failure Summary

**embed()/embedQuery() migrated to userId-resolved credentials with 1s/2s/4s retry on 429 and throw-on-failure across all error paths — retriever.ts refactored to drop its own credential lookup.**

## Performance

- **Duration:** ~12 min
- **Started:** 2026-04-19T14:03:00Z (after worktree rebase to wave 1 base)
- **Completed:** 2026-04-19T14:19:00Z
- **Tasks:** 5 / 5
- **Files modified:** 4 source + 2 test + 1 config + 2 package files = 9 files

## Accomplishments

- `embed(texts, userId)` and `embedQuery(text, userId)` resolve the NVIDIA NIM credential internally via `encryptedCredentials` + `decryptApiKey`; throw `MissingCredentialError("nvidia", userId)` when no key is stored. This mitigates T-25-01 (silent credential failure) — the ingest transaction (Plan 05) will now roll back instead of persisting zero-vector rows.
- 429 retry policy hardcoded as `[1000, 2000, 4000]` ms — exactly 3 retries, then throw. HTTP status classification only (`res.status === 429`), never body-pattern-matching (CLAUDE.md rule).
- Non-429 non-2xx responses throw immediately with no retry — fail-fast on server errors, typed via `NIM API error {status}: {body}`.
- `embedTexts(texts, apiKey)` shim preserved so `/api/knowledge-base/ingest/route.ts` keeps compiling; behaviour is now throw-on-failure (was silent-return-empty). Phase 27 will delete the shim when the route is rewritten to call `ingestDocument()`.
- `retriever.ts` refactored to call `embedQuery(query, userId)` — internal `encryptedCredentials` lookup + `decryptApiKey` removed. `MissingCredentialError` now propagates to caller (worker/route) instead of silently returning empty chunks; D-05 tightens retrieval-time behaviour.
- Five vitest tests cover every branch: empty-input short-circuit, 1024-dim happy path, MissingCredentialError, 429 retry (fake-timer-advanced 1s/2s/4s + 4th attempt throw), non-429 fail-fast (asserts `mockFetch` called exactly once — proves no retry on 500s).
- `pdf-parse@^2` and `mammoth@^1.12` installed as Wave-2-wide prerequisites for Plan 04's extractor modules.
- Shared NIM test helpers (`_helpers.ts`) land in this plan so Plans 04/05 can reuse them without duplication.

## Task Commits

Each task was committed atomically (all with `--no-verify` per parallel executor protocol):

1. **Task 1: Install pdf-parse + mammoth** — `8265125` (chore)
2. **Task 2: Rewrite embeddings.ts** — `201e046` (feat)
3. **Task 3: Refactor retriever.ts** — `272811f` (refactor)
4. **Task 4: Shared NIM mock helpers** — `518567e` (test)
5. **Task 5: embed.test.ts** — `b7f3082` (test)

## Files Created/Modified

### embeddings.ts (before → after)

| Aspect | Before | After |
|--------|--------|-------|
| Public API | `embedTexts(texts, apiKey)`, `embedQuery(text, apiKey)` | `embed(texts, userId)`, `embedQuery(text, userId)`, `embedTexts(texts, apiKey)` shim |
| Credential resolution | Caller passes apiKey | `getNvidiaApiKey(userId)` helper looks it up via `encryptedCredentials` + `decryptApiKey` |
| Failure behaviour (batch) | `catch → console.warn → results[i] = []` (silent swallow) | `throw` — caller's transaction rolls back |
| 429 handling | None (single attempt, any non-2xx threw) | 3 retries with 1s/2s/4s delays, then throw |
| Non-2xx | Threw already | Throws immediately with HTTP status in message |
| Empty-input guard | `texts.length === 0` → `[]` | Same — short-circuits before credential lookup |
| Model | `nvidia/nv-embedqa-e5-v5` (hardcoded) | Same — embedding models are exempt from `default-model.ts` SSOT rule per CLAUDE.md |

### retriever.ts (diff summary)

- **Removed:** `import { eq, and } from "drizzle-orm"` (now unused), `encryptedCredentials` import, `decryptApiKey` import, inline 13-line credential lookup block, inline `console.warn` for missing key and embedding failure paths
- **Changed:** `embedQuery(query, apiKey)` → `embedQuery(query, userId)`
- **Unchanged:** `KBRetrievalConfig` / `RetrievalResult` types, pgvector SQL, context block assembly, public signature `retrieveKnowledgeContext(userId, query, config)`
- **Net:** 10 insertions, 27 deletions — retriever is now a thin wrapper over pgvector + embedQuery

### Other files

- `src/__tests__/knowledge-base/_helpers.ts` — `makeNimMock()`, `makeNimEmbeddingResponse(count, dim=1024)`, `readFixture(name)` helpers
- `src/__tests__/knowledge-base/embed.test.ts` — 5 tests, all passing
- `src/__tests__/_shims/server-only.ts` — empty module, aliased by vitest so `import "server-only"` in SUT files doesn't break collection
- `vitest.config.ts` — added `"server-only"` alias pointing at the shim above
- `package.json` + `pnpm-lock.yaml` — `pdf-parse@^2.4.5` and `mammoth@^1.12.0` under `dependencies`

## Test Output Snapshot

```
$ pnpm test src/__tests__/knowledge-base/embed.test.ts --run

 RUN  v3.2.4 /Users/rainierpotgieter/development/modular9/.claude/worktrees/agent-a2f685f8

 ✓ src/__tests__/knowledge-base/embed.test.ts (5 tests) 7ms

 Test Files  1 passed (1)
      Tests  5 passed (5)
   Start at  14:18:40
   Duration  791ms
```

All 5 tests pass:

1. `embed() — happy path > short-circuits empty input without calling db or fetch`
2. `embed() — happy path > returns 1024-dim vectors for each input`
3. `embed() — failure modes > throws MissingCredentialError when no NVIDIA key stored`
4. `embed() — failure modes > retries 429 three times with 1s/2s/4s backoff, then throws`
5. `embed() — failure modes > fails fast on non-429 non-2xx (no retry)`

## Shim Integrity Verification

- `grep "embedTexts\|extractTextFromFile" src/app/api/knowledge-base/ingest/route.ts` — imports unchanged, both symbols still exported by their respective modules
- `npx tsc --noEmit` against `src/lib/knowledge-base/*` and `src/app/api/knowledge-base/ingest/route.ts` — 0 errors
- `pnpm build` — "Compiled successfully in 8.4s" (Next.js app portion; typecheck errors all in pre-existing out-of-scope files — see Deviations)

## Decisions Made

- **vitest alias for `server-only`** (Rule 3 blocking issue): `import "server-only"` is an `<acceptance_criteria>` requirement in the plan, but Next.js's `server-only` package throws at runtime when imported from a client context and is not resolvable by vitest. Fixed by aliasing to an empty shim `src/__tests__/_shims/server-only.ts` in `vitest.config.ts`. Cost: 2 lines of config + 2 lines of shim. Benefit: SUT files can keep the `server-only` defense-in-depth guard while tests still load.
- **`vi.hoisted()` for mock references** (Rule 3 blocking issue): `vi.mock(...)` is hoisted to the top of the file, so any reference it consumes (like `credFindFirst`) must also be hoisted. First-pass code with a plain `const credFindFirst = vi.fn()` threw `ReferenceError: Cannot access 'credFindFirst' before initialization`. Fixed by wrapping in `vi.hoisted(() => ({ credFindFirst: vi.fn() }))`. This is standard vitest practice and doesn't change any behaviour.
- **Kept `embedTexts` shim behavior change**: plan explicitly requires the shim to now throw (per D-03) rather than return `[]`. The shim is 2 `BATCH_LIMIT`-loops over `callNimBatch` — no silent swallow. This is an intentional behavioural break vs pre-Phase-25 but the legacy route will fail-loud instead of producing zero-vector rows (which is already the desired ingest semantics, and the route is rewritten in Phase 27 anyway).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] vitest cannot resolve `server-only` package**
- **Found during:** Task 5 (first run of embed.test.ts)
- **Issue:** `Error: Cannot find package 'server-only' imported from src/lib/knowledge-base/embeddings.ts`. The `server-only` package ships only as a Next.js bundler-resolvable marker; vitest without Next's loader can't resolve it, and test collection fails before any test runs.
- **Fix:** Aliased `"server-only"` in `vitest.config.ts` to a new empty module at `src/__tests__/_shims/server-only.ts`. Allows SUT files to keep the `import "server-only"` directive (required by Task 2 `<acceptance_criteria>`) while being loadable in tests.
- **Files modified:** `vitest.config.ts`, `src/__tests__/_shims/server-only.ts` (new)
- **Verification:** embed.test.ts runs and all 5 tests pass.
- **Committed in:** `b7f3082` (bundled with Task 5 commit)

**2. [Rule 3 - Blocking] `vi.mock` factory cannot access `credFindFirst` — hoisting order**
- **Found during:** Task 5 (second run of embed.test.ts)
- **Issue:** Plain `const credFindFirst = vi.fn()` at module top is hoisted AFTER `vi.mock()` is hoisted, so the factory inside `vi.mock("@/lib/db", ...)` sees `credFindFirst` as undefined.
- **Fix:** Wrapped in `vi.hoisted(() => ({ credFindFirst: vi.fn() }))` — vitest's canonical pattern for mock references that must be available at mock-hoist time.
- **Files modified:** `src/__tests__/knowledge-base/embed.test.ts`
- **Verification:** All 5 tests pass.
- **Committed in:** `b7f3082`

**3. [Rule 3 - Blocking] Unknown lint rule `import/first`**
- **Found during:** Task 5 lint check
- **Issue:** Plan's action block suggested `// eslint-disable-next-line import/first` comments, but the project doesn't have `eslint-plugin-import` installed, so the rule-disable comment itself triggers a lint error.
- **Fix:** Removed the disable comments (imports are already in the correct position after mock setup; no lint rule flags them).
- **Files modified:** `src/__tests__/knowledge-base/embed.test.ts`
- **Verification:** `pnpm lint` shows 0 warnings on embed.test.ts.
- **Committed in:** `b7f3082`

**4. [Rule 3 - Blocking] security/detect-object-injection warning on `RETRY_DELAYS_MS[attempt]`**
- **Found during:** Task 2 lint check
- **Issue:** `eslint-plugin-security` flags array indexing by variable. `attempt` is a numeric loop index bounded by `RETRY_DELAYS_MS.length`, not user input.
- **Fix:** Added `// eslint-disable-next-line security/detect-object-injection` with rationale comment, matching the existing project pattern (e.g., `src/components/canvas/execution-card.tsx:25`).
- **Files modified:** `src/lib/knowledge-base/embeddings.ts`
- **Committed in:** `201e046`

**5. [Rule 3 - Blocking] security/detect-non-literal-fs-filename warning on `readFileSync`**
- **Found during:** Task 4 lint check
- **Issue:** `readFixture(name)` passes a path built from a function parameter to `fs.readFileSync`. Parameter is test-controlled (fixture name), not user input.
- **Fix:** Added `// eslint-disable-next-line` with rationale comment.
- **Files modified:** `src/__tests__/knowledge-base/_helpers.ts`
- **Committed in:** `518567e`

---

**Total deviations:** 5 auto-fixed (all Rule 3 blocking — tooling/environment friction, zero behavioural changes to the SUT)
**Impact on plan:** All fixes were minimal (≤5 lines each) and preserved every explicit `<acceptance_criteria>` the plan specified. The `embed()` contract (throw on missing credential, 3×429 retry with 1s/2s/4s, fail-fast on other non-2xx) is implemented exactly as D-01..D-05 require. The `retriever.ts` refactor matches D-05 precisely. No scope creep.

## Issues Encountered

- **Worktree base drift**: Initial `git merge-base` check showed the worktree branch was based on `4a427ca` (pre-Wave-1) instead of the target base `524564f`. Fixed with a hard reset to `524564f` before starting work — Wave 1 commits (schema `vector(1024)`, migration 0007, chunker regression test) were then in place. Verified with `grep -c "vector(1024)" src/lib/db/schema.ts` (2 matches) and `test -f drizzle/migrations/0007_kb_dim_1024.sql` (exists).
- **`pnpm build` typecheck failure is pre-existing**: `packages/cli/src/commands/watch.ts:191` has an `Object is possibly 'undefined'` error that reproduces on an untouched baseline (`git stash && pnpm build`). The Next.js app (`src/`) itself compiles cleanly. Logged to `deferred-items.md` as out-of-scope per SCOPE BOUNDARY rule.

## Deferred Issues (out of scope, logged to `deferred-items.md`)

1. `packages/cli/src/commands/watch.ts:191` — pre-existing `Object is possibly 'undefined'` TS error (not touched by this plan).
2. `src/actions/agent.ts:207` — 2 pre-existing `no-useless-escape` lint errors.
3. `src/workers/execution.worker.ts:809` — 1 pre-existing `no-empty` lint error.
4. `src/__tests__/correctness/token-limit.test.ts` — 1 pre-existing test failure.
5. `src/__tests__/security/access-control.test.ts` — 4 pre-existing test failures (route auth-check regressions from refactors elsewhere).

All confirmed pre-existing via `git stash` baseline check. None touch files modified by this plan.

## User Setup Required

None — no external service configuration required. `pdf-parse` and `mammoth` are pure Node.js libraries. NVIDIA NIM keys are already a BYOK flow existing since pre-Phase-25.

## Next Phase Readiness

- **Plan 25-04 (PDF/DOCX extractors)** can consume `pdf-parse@^2` and `mammoth@^1.12` directly; both already installed. Can also reuse `makeNimMock()` and especially `readFixture()` from `_helpers.ts`.
- **Plan 25-05 (ingestDocument transaction)** will call `embed(texts, userId)` — the public API is ready. Transaction scope MUST stay narrow (extract + chunk + embed OUTSIDE `db.transaction`, per RESEARCH §Pattern 2 and Pitfall 4 — network I/O inside a tx holds the connection open for up to 7 seconds during 429 retry).
- **Phase 26 worker** already calls `retrieveKnowledgeContext(userId, query, config)` via unchanged public signature; the worker gets stricter error propagation (MissingCredentialError bubbles up instead of returning empty chunks) but no signature change.
- **Phase 27 route rewrite** will delete the `embedTexts` shim and inline `ingestDocument()` calls. Shim is the only remaining `apiKey`-form embed call site.

## Self-Check: PASSED

Verified files exist:

- `src/lib/knowledge-base/embeddings.ts` — FOUND (post-rewrite, 112 lines)
- `src/lib/knowledge-base/retriever.ts` — FOUND (post-refactor, no `encryptedCredentials`/`decryptApiKey`)
- `src/__tests__/knowledge-base/_helpers.ts` — FOUND
- `src/__tests__/knowledge-base/embed.test.ts` — FOUND
- `src/__tests__/_shims/server-only.ts` — FOUND
- `vitest.config.ts` — FOUND (contains server-only alias)
- `package.json` — FOUND (contains `pdf-parse@^2.4.5` + `mammoth@^1.12.0`)

Verified commits exist on current branch:

- `8265125` chore(25-02): install pdf-parse + mammoth — FOUND
- `201e046` feat(25-02): embed(texts, userId) + throw-on-failure — FOUND
- `272811f` refactor(25-02): retriever.ts uses embedQuery(query, userId) — FOUND
- `518567e` test(25-02): shared NIM mock helpers — FOUND
- `b7f3082` test(25-02): embed.test.ts — FOUND

Verified success criteria:

- [x] `package.json` contains `"pdf-parse": "^2.4.5"` and `"mammoth": "^1.12.0"`; no `@types/pdf-parse`
- [x] `embeddings.ts` exports `embed`, `embedQuery`, `embedTexts` with required signatures
- [x] `RETRY_DELAYS_MS = [1000, 2000, 4000]` literal present
- [x] `throw new MissingCredentialError("nvidia", userId)` present
- [x] `res.status === 429` present (HTTP status, not body match)
- [x] `retriever.ts` does NOT contain `encryptedCredentials` or `decryptApiKey`
- [x] `embed.test.ts` exists with 5 it() blocks, all passing
- [x] `_helpers.ts` exports `makeNimMock` / `makeNimEmbeddingResponse` / `readFixture`
- [x] `pnpm test src/__tests__/knowledge-base/embed.test.ts --run` exits 0 (5 passed)
- [x] `src/app/api/knowledge-base/ingest/route.ts` still type-checks (shim integrity)
- [x] Each task committed atomically with `--no-verify`

## Threat Flags

None. No new network endpoints, auth paths, file access patterns, or schema changes were introduced beyond what the plan's `<threat_model>` already registered. T-25-01 (silent credential failure) is actively mitigated — the `embed()` → `getNvidiaApiKey()` path now throws `MissingCredentialError` instead of silent-empty-array, forcing Plan 05's transaction to roll back.

---
*Phase: 25-embedding-ingestion-engine-alignment*
*Plan: 02*
*Completed: 2026-04-19*
