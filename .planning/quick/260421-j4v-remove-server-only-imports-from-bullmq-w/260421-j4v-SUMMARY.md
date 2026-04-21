---
phase: 260421-j4v-remove-server-only-imports-from-bullmq-w
plan: 01
subsystem: deploy
tags: [render, worker, server-only, hotfix, bullmq]
key_files:
  modified:
    - src/lib/knowledge-base/embeddings.ts
    - src/lib/knowledge-base/ingest.ts
    - src/lib/knowledge-base/extract/index.ts
    - src/lib/knowledge-base/extract/docx.ts
    - src/lib/knowledge-base/extract/markdown.ts
    - src/lib/knowledge-base/extract/pdf.ts
    - src/lib/knowledge-base/extract/text.ts
    - package.json
    - pnpm-lock.yaml
metrics:
  duration: ~5 minutes
  completed: 2026-04-21
---

# Quick Task 260421-j4v: Remove server-only Imports From BullMQ Worker Import Chain

## Problem

Render worker boot crashed after the previous hotfix (commit `8f2b7d2`) that added `server-only` as a dependency. The `server-only` package's `index.js` is literally a one-line throw — it's meant to be intercepted by the Next.js bundler, not loaded at runtime. The BullMQ worker (tsx, raw Node) loads shared lib files under `src/lib/knowledge-base/` that each had `import "server-only"` at the top, triggering the throw at module-load time.

## Diagnosis (Discussed with User)

Grep found 7 production files with the import:

1. `src/lib/knowledge-base/embeddings.ts:14`
2. `src/lib/knowledge-base/ingest.ts:16`
3. `src/lib/knowledge-base/extract/index.ts:1`
4. `src/lib/knowledge-base/extract/docx.ts:1`
5. `src/lib/knowledge-base/extract/markdown.ts:1`
6. `src/lib/knowledge-base/extract/pdf.ts:1`
7. `src/lib/knowledge-base/extract/text.ts:1`

Plus `src/__tests__/_shims/server-only.ts` (vitest shim — unrelated, left untouched).

7 > 4 files exceeded the auto-proceed threshold; paused and surfaced to user. User picked option 1: remove all 7 imports + drop the dep.

## Changes Applied (Commit `2454980`)

- Removed the `import "server-only"` line from all 7 files above. Adjacent JSDoc blocks describe module intent, not the import, so no comment removal was needed. In two files (`markdown.ts`, `text.ts`) the trailing blank line between the import and the JSDoc was also removed to keep the JSDoc anchored at line 1.
- `pnpm remove server-only` — drops the dep from `package.json` and `pnpm-lock.yaml`.

**Total diff:** 9 files changed, 18 deletions.

## Verification

| # | Check | Result |
|---|-------|--------|
| 1 | `grep -rn "server-only" src/` returns only vitest shim | OK |
| 2 | `"server-only"` absent from `package.json` dependencies | OK |
| 3 | `pnpm-lock.yaml` has server-only entry removed | OK (via `pnpm remove`) |
| 4 | Local `pnpm run worker:start` prints `[worker] Execution worker started, waiting for jobs...` | OK |

**Smoke-test note:** after the boot message, the local process crashed with `EADDRINUSE :::3001` — unrelated port conflict with another local service, not a `server-only` throw. On Render there's only one process per `$PORT`, so this won't occur.

## Why The Bad Fix Was Bad

`server-only` is a Next.js-ecosystem package whose `index.js` is a single `throw new Error("This module cannot be imported from a Client Component module...")`. Next.js's webpack/turbopack plugins replace it with a safe server-side variant during bundling. In raw Node/tsx execution (worker process), the bundler never runs, the real throw-file is loaded, and the process dies.

Adding `server-only` as a dep (commit `8f2b7d2`) didn't fix the crash — it installed the package that was already resolving (via transitive deps) but now pinned the throwing version. The only correct fix is to remove the import from any file the worker consumes.

## Commit

| Commit | Message |
|--------|---------|
| `2454980` | `fix(deploy): remove server-only imports from BullMQ worker import chain` |

## Next Step

Watch https://dashboard.render.com → modular9-worker auto-deploy. Expected log sequence:

1. `corepack enable && ... pnpm install --frozen-lockfile` (from quick task 260421-h12)
2. `pnpm run worker:start`
3. `[worker] Redis target: relative-skylark-87026.upstash.io:6379 (tls)`
4. `[worker] Execution worker started, waiting for jobs...`
5. `/health` responds 200 at https://modular9-worker.onrender.com/health

If the build still fails, grab the error line and ping back.
