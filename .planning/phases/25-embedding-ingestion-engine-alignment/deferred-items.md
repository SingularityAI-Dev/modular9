## Deferred Items — Plan 25-02

### Pre-existing TypeScript error in packages/cli/src/commands/watch.ts:191
- **Discovered during:** Task 1 (pnpm build after pdf-parse/mammoth install)
- **Symptom:** `Type error: Object is possibly 'undefined'.` at `watcher.close()` call
- **Scope:** `packages/cli/` workspace — NOT touched by Plan 25-02
- **Pre-existing:** Confirmed by `git stash && pnpm build` — error reproduces on untouched baseline
- **Last author:** commit acf44a5 (outside this plan's scope)
- **Action:** None — out of scope per SCOPE BOUNDARY rule. App build (`src/`) compiles cleanly. Route a fix in a dedicated CLI maintenance commit.

### Pre-existing lint errors in 2 unrelated files
- **Discovered during:** Task 2 verification (`pnpm lint --max-warnings 0`)
- **Files:**
  - `src/actions/agent.ts:207` — 2x `no-useless-escape` errors (regex `\[`, `\{`)
  - `src/workers/execution.worker.ts:809` — 1x `no-empty` error (empty block)
- **Scope:** Neither file is touched by Plan 25-02
- **Action:** None — out of scope. `src/lib/knowledge-base/embeddings.ts` itself has zero lint warnings/errors.

### Pre-existing test failures in 2 unrelated files
- **Discovered during:** Task 5 full-suite sanity run
- **Files:**
  - `src/__tests__/correctness/token-limit.test.ts` — 1 failure (unrelated to KB)
  - `src/__tests__/security/access-control.test.ts` — 4 failures (route auth checks — route files refactored elsewhere)
- **Pre-existing:** Confirmed by `git stash && pnpm test ...` — same failures on untouched baseline
- **Scope:** Neither test touches KB code
- **Action:** None — out of scope. KB tests (chunk.test.ts, embed.test.ts) all pass (12/12).
