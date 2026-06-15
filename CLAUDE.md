# CLAUDE.md — Modular9

## Workflow Rules

**ALWAYS commit AND push immediately after every code change** (fix, feature, edit) — do not wait for the user to ask. In GSD orchestrator flows, `git push` after each wave's worktree merge — do not defer pushes until phase completion. Exception: user has said "don't commit yet", or the change is mid-implementation (partial work in progress).

**When the user describes a problem or idea, DIAGNOSE first** — do not start coding until the user confirms the approach or explicitly asks for a fix. Present analysis, then wait. Feature suggestions embedded in bug reports ("it would be great if...") are NOT requests to implement — acknowledge and move on.

**After any worktree-merge commit, spot-check for stealth reverts.** A worktree on a stale base merged with `git reset --soft` preserves the stale tree, so the next commit can silently revert work already merged on main. Run `git show <merge-sha> --stat` after any worktree-merge commit and inspect for `-` lines on source files the merge is meant to modify. If any show unexpected deletions, recover from the original commit SHAs, which remain in the object database and reflog (find them via `git log --all --oneline --grep="<plan-id>"` or `git reflog`). See memory `project_worktree_reflog_recovery.md`.

## Verification Protocol

**NEVER declare a phase PASS based on green unit tests alone.** Before marking any phase verified, run the same curl/browser checks the user would against the deployed URL — include the exact commands + status codes in SUMMARY.md's verification section. Why: on 2026-04-17 three UAT failures (auth middleware not applied, key revocation broken, /settings 500 after migration) passed unit tests but broke in deployed envs — the user caught all three, not me.

## Memory Policy

**Memory is advisory; the repo is authoritative.** Every durable memory claim about modular9 must carry a verification anchor: a file path plus the exact command that re-derives the claim from current repo state (e.g. `grep -n '@logic-md/core' package.json` shows `^1.5.0`). When editing a memory, re-run its anchors against the repo and trust the output over the stored prose; the prose reflects what was true when written. A claim that cannot be anchored to this repo's tree either names the wrong repo or does not belong in modular9 memory: drop it or re-scope it to the repo that owns it (with that repo's own anchor). Nothing in modular9 should depend on an un-anchored memory claim. Example of the failure this prevents: on 2026-06-15 a resume note asserted "no `packages/` dir exists" and "the cli/mcp fork fact is not verifiable in modular9" — both false; `packages/cli` and `packages/mcp` are vendored workspace forks right here. The anchors in `project_logic_md_core_at_parity.md` re-derive the truth in one command each.

## Tools

**Prefer the jcodemunch MCP** for broad codebase exploration and symbol search.
Use Grep/Read/Glob for targeted lookups when exact paths are already known.

**GSD slash commands use colon form** — `/gsd:plan-phase`, `/gsd:execute-phase`, `/gsd:discuss-phase`, etc. Never `/gsd-plan-phase` (hyphen form) — that returns `Unknown command`. Auto-correct any `/gsd-X` typing to `/gsd:X` before invoking.

## Project

Next.js 15 + Tailwind v4 (OKLCH dark theme) + shadcn/ui + React Flow + Zustand.

Plugin system: filesystem-based in `src/plugins/`, Zod-validated `plugin.json`,
skill `.md` files.

## Key Paths

- Canvas store: `src/lib/canvas/store.ts`
- Specialist node: `src/components/canvas/nodes/specialist-node.tsx`
- Plugin registry: `src/lib/plugins/registry.ts`
- Canvas shell: `src/components/canvas/canvas-shell.tsx`
- LLM gateway: `src/lib/execution/llm-gateway.ts`
- Execution worker: `src/workers/execution.worker.ts`
- Agent runner: `src/lib/execution/agent-runner.ts`
- Default models (SSOT): `src/lib/execution/default-model.ts`
- Error normalizer: `src/lib/execution/error-normalizer.ts`
- Credential errors: `src/lib/execution/errors.ts`
- Plugin packs: `src/lib/plugins/packs.ts`
- Connector executor: `src/lib/execution/connector-executor.ts`
- Templates: `src/lib/templates/index.ts`

## Gotchas

- **NEVER hardcode LLM model strings** — all default model values live in `src/lib/execution/default-model.ts`. Import `DEFAULT_MODEL`, `DEFAULT_NVIDIA_MODEL`, etc. from there. Hardcoded strings across 8 files caused a multi-day debugging saga.
- **Model resolution is a simple fallback chain** — `selectedModel ?? user.defaultModel ?? DEFAULT_MODEL`. There is NO migration logic, NO validation lists, NO sanitization layers. When a model is deprecated, change it in `default-model.ts` and remove it from the UI dropdown. Orphaned per-node values self-heal via `VALID_MODEL_VALUES` in `specialist-node.tsx` on mount. Manual cleanup via UI is the policy.
- **Error normalizer classifies by HTTP status, not response text** — `error-normalizer.ts` maps 401/403/404/429/5xx per provider. `MissingCredentialError` and `CredentialDecryptionError` (from `errors.ts`) bypass provider mapping entirely. NEVER pattern-match on response body to classify errors.
- **Multi-parent fan-in: `filteredInputs` MUST key by edge id, not target node id.** When a node has N incoming edges, keying by target id means only the last-written filter output survives — all other N-1 parents' filtered content is silently discarded. Applies to any per-edge data structure in DAG traversal. Root-caused and patched in commit 58aba60 (`execution.worker.ts` + `inline-executor.ts`, 19 sites).
