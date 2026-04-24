---
phase: 260424-fvy
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
  - package.json
  - src/actions/improve-prompt.ts
  - CLAUDE.md
autonomous: true
requirements:
  - HOUSEKEEPING-ENV-FILE
  - HOUSEKEEPING-IMPROVE-PROMPT-MODEL
  - HOUSEKEEPING-GOTCHA-DOC

must_haves:
  truths:
    - "`pnpm worker` and `pnpm worker:dev` load `.env.local` explicitly via tsx --env-file flag"
    - "`src/actions/improve-prompt.ts` imports and uses `DEFAULT_SUMMARIZER_MODEL` (no hardcoded model strings)"
    - "Project CLAUDE.md `## Gotchas` section contains a multi-parent `filteredInputs` entry citing commit 58aba60"
    - "All three changes are committed AND pushed to origin/main"
  artifacts:
    - path: "package.json"
      provides: "worker scripts that explicitly load .env.local"
      contains: "tsx --env-file=.env.local"
    - path: "src/actions/improve-prompt.ts"
      provides: "improve-prompt server action using DEFAULT_SUMMARIZER_MODEL"
      contains: "DEFAULT_SUMMARIZER_MODEL"
    - path: "CLAUDE.md"
      provides: "documented filteredInputs gotcha"
      contains: "filteredInputs MUST key by edge id"
  key_links:
    - from: "package.json worker scripts"
      to: ".env.local"
      via: "tsx --env-file=.env.local flag"
      pattern: "tsx --env-file=\\.env\\.local"
    - from: "src/actions/improve-prompt.ts"
      to: "src/lib/execution/default-model.ts"
      via: "import { DEFAULT_SUMMARIZER_MODEL }"
      pattern: "DEFAULT_SUMMARIZER_MODEL"
---

<objective>
v1.5 close-out housekeeping: three mechanical, self-contained changes.

1. Harden worker npm scripts so they explicitly load `.env.local` — prevents worker from connecting to wrong Redis (localhost:6379) when `.env.local` specifies Upstash.
2. Swap improve-prompt server action to use `DEFAULT_SUMMARIZER_MODEL` (meta/llama-3.3-70b-instruct) instead of the user default — matches v1.5 policy that improve-prompt uses the summarizer model.
3. Document the multi-parent `filteredInputs` gotcha in project CLAUDE.md so future contributors don't re-break the fix from commit 58aba60.

Purpose: Close three outstanding v1.5 hygiene items before Phase 25 begins.
Output: Edited `package.json`, `src/actions/improve-prompt.ts`, `CLAUDE.md`. Committed AND pushed to origin/main.
</objective>

<execution_context>
@/Users/rainierpotgieter/.claude/get-shit-done/workflows/execute-plan.md
@/Users/rainierpotgieter/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/STATE.md
@CLAUDE.md
@package.json
@src/lib/execution/default-model.ts
@src/actions/improve-prompt.ts

<interfaces>
<!-- Current state extracted from codebase. Executor should use these directly. -->

From src/lib/execution/default-model.ts (SSOT for model strings):
```typescript
export const DEFAULT_NVIDIA_MODEL = "nvidia/llama-3.3-nemotron-super-49b-v1"
export const DEFAULT_OPENAI_MODEL = "gpt-4o-mini"
export const DEFAULT_ANTHROPIC_MODEL = "claude-3-5-haiku-20241022"
export const DEFAULT_MODEL = DEFAULT_NVIDIA_MODEL
export const DEFAULT_SUMMARIZER_MODEL = "meta/llama-3.3-70b-instruct"
```

Current package.json scripts (relevant subset):
```json
"dev": "next dev",
"worker": "tsx src/workers/execution.worker.ts",
"worker:start": "tsx src/workers/execution.worker.ts",
"worker:dev": "tsx --watch src/workers/execution.worker.ts"
```

Current src/actions/improve-prompt.ts (relevant subset):
```typescript
import { DEFAULT_MODEL } from '@/lib/execution/default-model'
// ...
const model = user?.defaultModel ?? DEFAULT_MODEL
```

Current CLAUDE.md `## Gotchas` section already exists (line 43). New entry appends under it.

Workflow rule (from CLAUDE.md line 5): commit AND push immediately after every code change.
</interfaces>
</context>

<tasks>

<task type="auto">
  <name>Task 1: Harden worker scripts in package.json to explicitly load .env.local</name>
  <files>package.json</files>
  <action>
Edit `package.json` scripts block. Make exactly these three changes:

1. Change `"worker": "tsx src/workers/execution.worker.ts"` → `"worker": "tsx --env-file=.env.local src/workers/execution.worker.ts"`
2. Change `"worker:start": "tsx src/workers/execution.worker.ts"` → `"worker:start": "tsx --env-file=.env.local src/workers/execution.worker.ts"`
3. Change `"worker:dev": "tsx --watch src/workers/execution.worker.ts"` → `"worker:dev": "tsx --env-file=.env.local --watch src/workers/execution.worker.ts"`

DO NOT modify the `dev` script — it's `next dev` which auto-loads `.env.local`.
DO NOT modify any other scripts (`build`, `start`, `lint`, `db:*`, `test`, `audit:*`).
DO NOT modify dependencies or any other part of package.json.

Rationale: tsx needs explicit `--env-file` since v4 — without it, worker scripts fall back to process env only and silently connect to localhost:6379 when `.env.local` specifies Upstash. Include `worker:start` in addition to the two requested by the user because it has the same bug (it's used in prod).

After the edit, commit AND push per CLAUDE.md rule:
```bash
git add package.json
git commit -m "chore: worker scripts explicitly load .env.local via tsx --env-file"
git push origin main
```
  </action>
  <verify>
    <automated>grep -E '"(worker|worker:start|worker:dev)":' package.json | grep -q 'tsx --env-file=.env.local' && echo PASS || echo FAIL</automated>
  </verify>
  <done>
- `worker`, `worker:start`, `worker:dev` scripts all contain `tsx --env-file=.env.local`
- `worker:dev` preserves its `--watch` flag (order: `--env-file=.env.local --watch`)
- `dev` script unchanged (`next dev`)
- No other script modified
- Change committed AND pushed to origin/main
  </done>
</task>

<task type="auto">
  <name>Task 2: Swap improve-prompt server action to use DEFAULT_SUMMARIZER_MODEL</name>
  <files>src/actions/improve-prompt.ts</files>
  <action>
Current code in `src/actions/improve-prompt.ts`:

```typescript
import { DEFAULT_MODEL } from '@/lib/execution/default-model'
// ...
const user = await db.query.users.findFirst({
  where: eq(users.id, userId),
  columns: { defaultModel: true },
})
const model = user?.defaultModel ?? DEFAULT_MODEL
```

Required change — make the improve-prompt action always use the summarizer model (it's a meta-task, should not depend on user default):

1. Replace the import line:
   - FROM: `import { DEFAULT_MODEL } from '@/lib/execution/default-model'`
   - TO:   `import { DEFAULT_SUMMARIZER_MODEL } from '@/lib/execution/default-model'`

2. Remove the user lookup block (lines ~42-47 — the `db.query.users.findFirst` call and the `const model = user?.defaultModel ?? DEFAULT_MODEL` line). The improve-prompt action no longer reads user.defaultModel.

3. Also remove the now-unused imports: `db`, `users`, `eq`. Check whether they're used elsewhere in the file first (they shouldn't be after step 2). If unused, remove:
   - `import { db } from '@/lib/db'`
   - `import { users } from '@/lib/db/schema'`
   - `import { eq } from 'drizzle-orm'`

4. Replace the `callLLM({ ..., model, ... })` call site to pass `DEFAULT_SUMMARIZER_MODEL` directly:
   ```typescript
   const result = await callLLM({
     userId,
     model: DEFAULT_SUMMARIZER_MODEL,
     system: IMPROVE_SYSTEM_PROMPT,
     prompt: `Improve this prompt:\n\n${prompt}`,
     maxOutputTokens: 2048,
   })
   ```

DO NOT hardcode the string `"meta/llama-3.3-70b-instruct"` anywhere — always import the constant (CLAUDE.md Gotchas rule #1).

After the edit, run typecheck to confirm no broken imports:
```bash
pnpm exec tsc --noEmit -p . 2>&1 | grep -E "(improve-prompt|error)" | head -20
```

Then commit AND push:
```bash
git add src/actions/improve-prompt.ts
git commit -m "fix(improve-prompt): use DEFAULT_SUMMARIZER_MODEL instead of user default"
git push origin main
```
  </action>
  <verify>
    <automated>grep -q "DEFAULT_SUMMARIZER_MODEL" src/actions/improve-prompt.ts && ! grep -q "DEFAULT_MODEL[^_]" src/actions/improve-prompt.ts && ! grep -q "nvidia/llama-3.3-nemotron" src/actions/improve-prompt.ts && ! grep -q "meta/llama-3.3-70b-instruct" src/actions/improve-prompt.ts && echo PASS || echo FAIL</automated>
  </verify>
  <done>
- `src/actions/improve-prompt.ts` imports `DEFAULT_SUMMARIZER_MODEL` from `@/lib/execution/default-model`
- No reference to `DEFAULT_MODEL` (as a standalone identifier) remains in the file
- No hardcoded model string (`meta/...`, `nvidia/...`) anywhere in the file
- `callLLM` is called with `model: DEFAULT_SUMMARIZER_MODEL`
- Unused imports (`db`, `users`, `eq`) removed if they were only used for the user-default lookup
- `pnpm exec tsc --noEmit` reports no new errors for this file
- Change committed AND pushed to origin/main
  </done>
</task>

<task type="auto">
  <name>Task 3: Document the multi-parent filteredInputs gotcha in CLAUDE.md</name>
  <files>CLAUDE.md</files>
  <action>
Append a new bullet to the existing `## Gotchas` section in `/Users/rainierpotgieter/development/modular9/CLAUDE.md`.

Current `## Gotchas` section has three bullets (lines 45-47). Add a FOURTH bullet immediately after the last existing one. Use this exact text:

```markdown
- **Multi-parent fan-in: `filteredInputs` MUST key by edge id, not target node id.** When a node has N incoming edges, keying by target id means only the last-written filter output survives — all other N-1 parents' filtered content is silently discarded. Applies to any per-edge data structure in DAG traversal. Root-caused and patched in commit 58aba60 (`execution.worker.ts` + `inline-executor.ts`, 19 sites).
```

Use the Edit tool (not Write) — DO NOT rewrite the whole file. Match-and-replace only. Place the new bullet AFTER the existing "Error normalizer classifies by HTTP status" bullet at line 47.

DO NOT modify any other section (Workflow Rules, Verification Protocol, Tools, Project, Key Paths).
DO NOT reorder or edit the existing three Gotchas bullets.

After the edit, commit AND push:
```bash
git add CLAUDE.md
git commit -m "docs(CLAUDE.md): document multi-parent filteredInputs gotcha (commit 58aba60)"
git push origin main
```
  </action>
  <verify>
    <automated>grep -q "filteredInputs MUST key by edge id" CLAUDE.md && grep -q "58aba60" CLAUDE.md && grep -cE "^- \*\*" CLAUDE.md | awk '$1 >= 4 {exit 0} {exit 1}' && echo PASS || echo FAIL</automated>
  </verify>
  <done>
- `CLAUDE.md` `## Gotchas` section contains a fourth bullet starting with "Multi-parent fan-in: `filteredInputs` MUST key by edge id"
- Bullet cites commit `58aba60` and mentions both `execution.worker.ts` and `inline-executor.ts`
- Existing three gotchas bullets are unchanged
- No other section of CLAUDE.md modified
- Change committed AND pushed to origin/main
  </done>
</task>

</tasks>

<verification>
Overall plan verification — run after all 3 tasks complete:

```bash
# Task 1
grep -E '"(worker|worker:start|worker:dev)":' package.json

# Task 2
grep -n "DEFAULT_SUMMARIZER_MODEL\|DEFAULT_MODEL" src/actions/improve-prompt.ts

# Task 3
grep -n "filteredInputs\|58aba60" CLAUDE.md

# Typecheck (no new errors)
pnpm exec tsc --noEmit 2>&1 | tail -20

# Git state — confirm all commits pushed
git log origin/main..HEAD   # should be empty
git log --oneline -5
```

Expected:
- package.json shows all three worker scripts with `--env-file=.env.local`
- improve-prompt.ts shows `DEFAULT_SUMMARIZER_MODEL` import/usage, no `DEFAULT_MODEL`, no hardcoded model strings
- CLAUDE.md shows the new gotcha bullet
- Typecheck passes (or same pre-existing errors as before)
- `git log origin/main..HEAD` is empty (all three commits pushed)
</verification>

<success_criteria>
- [ ] `package.json` worker/worker:start/worker:dev scripts load `.env.local` explicitly via tsx `--env-file` flag
- [ ] `src/actions/improve-prompt.ts` uses `DEFAULT_SUMMARIZER_MODEL` (imported, not hardcoded)
- [ ] `CLAUDE.md` `## Gotchas` section contains the new filteredInputs entry citing commit 58aba60
- [ ] Typecheck passes (no new errors introduced)
- [ ] Three separate commits pushed to origin/main (one per task)
- [ ] `git log origin/main..HEAD` returns empty (nothing pending push)
</success_criteria>

<output>
After completion, create `.planning/quick/260424-fvy-v1-5-housekeeping-env-file-hardening-imp/260424-fvy-SUMMARY.md` capturing:
- Exact diffs applied to each of the three files
- The three commit hashes + push confirmation
- Typecheck output (before/after)
- Any unused-import cleanup performed in improve-prompt.ts
</output>
