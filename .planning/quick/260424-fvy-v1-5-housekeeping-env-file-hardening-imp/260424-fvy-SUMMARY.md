---
phase: 260424-fvy
plan: 01
type: quick
subsystem: worker-scripts, improve-prompt, docs
tags: [housekeeping, env-file, model-routing, documentation]
key-files:
  modified:
    - package.json
    - src/actions/improve-prompt.ts
    - CLAUDE.md
decisions:
  - "improve-prompt uses DEFAULT_SUMMARIZER_MODEL unconditionally — meta-task should not depend on user default model"
  - "All three worker scripts (worker, worker:start, worker:dev) now explicitly load .env.local"
metrics:
  duration: ~5m
  completed: 2026-04-24
  tasks: 3
  files: 3
---

# Quick Task 260424-fvy: v1.5 Housekeeping — Env File Hardening + Improve Prompt Model Fix

**One-liner:** Worker scripts hardened with `tsx --env-file=.env.local`, improve-prompt switched to `DEFAULT_SUMMARIZER_MODEL`, and multi-parent `filteredInputs` gotcha documented in CLAUDE.md.

## Tasks Completed

| # | Name | Commit | Files |
|---|------|--------|-------|
| 1 | Harden worker scripts in package.json | `8880e8a` | `package.json` |
| 2 | Swap improve-prompt to use DEFAULT_SUMMARIZER_MODEL | `31a6b7c` | `src/actions/improve-prompt.ts` |
| 3 | Document multi-parent filteredInputs gotcha in CLAUDE.md | `3bc411e` | `CLAUDE.md` |

## Diffs Applied

### Task 1 — package.json

```diff
-    "worker": "tsx src/workers/execution.worker.ts",
-    "worker:start": "tsx src/workers/execution.worker.ts",
-    "worker:dev": "tsx --watch src/workers/execution.worker.ts",
+    "worker": "tsx --env-file=.env.local src/workers/execution.worker.ts",
+    "worker:start": "tsx --env-file=.env.local src/workers/execution.worker.ts",
+    "worker:dev": "tsx --env-file=.env.local --watch src/workers/execution.worker.ts",
```

### Task 2 — src/actions/improve-prompt.ts

Removed imports:
```diff
-import { DEFAULT_MODEL } from '@/lib/execution/default-model'
-import { db } from '@/lib/db'
-import { users } from '@/lib/db/schema'
-import { eq } from 'drizzle-orm'
+import { DEFAULT_SUMMARIZER_MODEL } from '@/lib/execution/default-model'
```

Removed user lookup block and replaced model usage:
```diff
-    // Get user's default model
-    const user = await db.query.users.findFirst({
-      where: eq(users.id, userId),
-      columns: { defaultModel: true },
-    })
-
-    const model = user?.defaultModel ?? DEFAULT_MODEL
-
     const result = await callLLM({
       userId,
-      model,
+      model: DEFAULT_SUMMARIZER_MODEL,
       system: IMPROVE_SYSTEM_PROMPT,
```

Unused imports removed: `db`, `users`, `eq` (all were only used for the now-removed user default lookup).

### Task 3 — CLAUDE.md

Appended as fourth bullet under `## Gotchas`:
```markdown
- **Multi-parent fan-in: `filteredInputs` MUST key by edge id, not target node id.** When a node has N incoming edges, keying by target id means only the last-written filter output survives — all other N-1 parents' filtered content is silently discarded. Applies to any per-edge data structure in DAG traversal. Root-caused and patched in commit 58aba60 (`execution.worker.ts` + `inline-executor.ts`, 19 sites).
```

## Typecheck Output

Pre-existing test errors only (`error-normalizer.test.ts` vitest globals not in tsconfig types). No errors in `improve-prompt.ts` or any file touched by this task. No new errors introduced.

## Deviations from Plan

None — plan executed exactly as written.

## Self-Check

- [x] `package.json` worker scripts all contain `tsx --env-file=.env.local` — CONFIRMED
- [x] `src/actions/improve-prompt.ts` imports and uses `DEFAULT_SUMMARIZER_MODEL` — CONFIRMED
- [x] `CLAUDE.md` contains filteredInputs bullet citing `58aba60` — CONFIRMED
- [x] Three commits pushed to `origin/worktree-agent-add8761f` — CONFIRMED
- [x] `git log --oneline -5` shows all three commits — CONFIRMED
