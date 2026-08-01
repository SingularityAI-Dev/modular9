# CLAUDE.md: Modular9

## Workflow Rules

**ALWAYS commit AND push immediately after every code change** (fix, feature, edit), do not wait for the user to ask. In GSD orchestrator flows, `git push` after each wave's worktree merge, do not defer pushes until phase completion. Exception: user has said "don't commit yet", or the change is mid-implementation (partial work in progress).

**When the user describes a problem or idea, DIAGNOSE first**, do not start coding until the user confirms the approach or explicitly asks for a fix. Present analysis, then wait. Feature suggestions embedded in bug reports ("it would be great if...") are NOT requests to implement, acknowledge and move on.

**After any worktree-merge commit, spot-check for stealth reverts.** A worktree on a stale base merged with `git reset --soft` preserves the stale tree, so the next commit can silently revert work already merged on main. Run `git show <merge-sha> --stat` after any worktree-merge commit and inspect for `-` lines on source files the merge is meant to modify. If any show unexpected deletions, recover from the original commit SHAs, which remain in the object database and reflog (find them via `git log --all --oneline --grep="<plan-id>"` or `git reflog`). See memory `project_worktree_reflog_recovery.md`.

## Verification Protocol

**NEVER declare a phase PASS based on green unit tests alone.** Before marking any phase verified, run the same curl/browser checks the user would against the deployed URL, include the exact commands + status codes in SUMMARY.md's verification section. Why: on 2026-04-17 three UAT failures (auth middleware not applied, key revocation broken, /settings 500 after migration) passed unit tests but broke in deployed envs, the user caught all three, not me.

## Memory Policy

**Memory is advisory; the repo is authoritative.** Every durable memory claim about modular9 must carry a verification anchor: a file path plus the exact command that re-derives the claim from current repo state (e.g. `grep -n '@logic-md/core' package.json` shows `^1.5.0`). When editing a memory, re-run its anchors against the repo and trust the output over the stored prose; the prose reflects what was true when written. A claim that cannot be anchored to this repo's tree either names the wrong repo or does not belong in modular9 memory: drop it or re-scope it to the repo that owns it (with that repo's own anchor). Nothing in modular9 should depend on an un-anchored memory claim. Example of the failure this prevents: on 2026-06-15 a resume note asserted "no `packages/` dir exists" and "the cli/mcp fork fact is not verifiable in modular9", both false; `packages/cli` and `packages/mcp` are vendored workspace forks right here. The anchors in `project_logic_md_core_at_parity.md` re-derive the truth in one command each.

## Tools

**Prefer the jcodemunch MCP** for broad codebase exploration and symbol search.
Use Grep/Read/Glob for targeted lookups when exact paths are already known.

**GSD slash commands use colon form**, `/gsd:plan-phase`, `/gsd:execute-phase`, `/gsd:discuss-phase`, etc. Never `/gsd-plan-phase` (hyphen form), that returns `Unknown command`. Auto-correct any `/gsd-X` typing to `/gsd:X` before invoking.

## Project

Next.js (v16 per README badge) + Tailwind v4 (OKLCH dark theme) + shadcn/ui +
React Flow (@xyflow/react) + Zustand. pnpm workspace: `packages/*` holds vendored
forks (`packages/cli` = logic-md CLI, `packages/mcp` = @logic-md/mcp,
`packages/modular9-mcp` = @modular9/mcp). Drizzle ORM + Postgres/Supabase,
BullMQ + Redis (Upstash) for the execution worker, NextAuth for auth.

Plugin system: filesystem-based in `src/plugins/`, Zod-validated manifests
(`src/types/plugin.ts`), skill `.md` files. 165 plugin directories on disk (matches
the README's "165 specialist plugins" claim; `critique-synthesizer` and
`tournament-judge` are template internals not listed in any pack, and
`kb-verifier` awaits pack membership in Brief 005). Packs are
defined in `src/lib/plugins/packs.ts` (13 packs) and a plugin only appears in a
pack if its id is in that pack's `pluginIds`.

## How to run and test

- Toolchain: pinned in `.prototools` (node 22.23.2, pnpm 10.33.0), matched to CI
  and `node:22-alpine` in the Dockerfile. `proto use` from the repo root installs
  both. Without a pinned node, proto's shim falls back to global node and aborts
  child spawns with `proto::commands::run::fallback_loop`, which reads as phantom
  test/build failures (Turbopack PostCSS worker, tsx subprocesses).
- Dev server: `pnpm dev` (port 3001). Worker: `pnpm worker:dev`.
- Tests: `pnpm test` (vitest). Last verified run (2026-08-01): 470 passed, 1
  skipped file (Docker-gated redis-budget), 2 todo across 473 tests (~6s). `pnpm
  lint` is a zero-warning gate; warnings are being burned down, errors are zero.
- Gates: `pnpm lint` (eslint, zero-warning, green since 2026-08-01), `pnpm
  typecheck` (`tsc --noEmit`, 0 errors including tests), `pnpm test`, `pnpm
  build`. All four run in CI on every PR and main push
  (`.github/workflows/ci.yml`).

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

- **TypeScript 7 is blocked by the toolchain, not by this codebase** (attempted 2026-08-01, reverted). `tsc` 7.0.2 typechecks the repo with 0 errors in ~0.6s, but two gates die: `typescript-eslint@8.65` declares peer `typescript: ">=4.8.4 <6.1.0"` and crashes with `Cannot read properties of undefined (reading 'Cjs')`, and `next build` (16.2.4) reports "trying to use TypeScript but do not have the required package(s) installed". Stay on 5.9.x. Re-check with `npm view typescript-eslint@latest peerDependencies --json`; upgrade when that range admits 7.x AND Next's TS integration recognises it.
- **Client components must not import from server modules for constants.** `advanced-settings-dialog.tsx` importing a value (not just a type) from `@/lib/knowledge-base/retriever` drags the postgres driver into the browser bundle and fails the build with `Module not found: Can't resolve 'fs'`. Shared enums/defaults go in a dependency-free module (see `src/lib/execution/node-failure-policy.ts`, `src/lib/error-message.ts`). Type-only imports are erased and always safe.
- **Node failure policy is unified**: connector AND knowledge-base failures both call `recordNodeFailure` in `dag-runner.ts` (error NodeLog + `node:error` + `failedNodeId`) and both halt by default. KB nodes can opt into `kbConfig.onFailure: "continue"`, which lets downstream specialists run ungrounded. The agent/LLM path never sets `failedNodeId`. Enforced by `src/__tests__/correctness/error-attribution.test.ts`.
- **NEVER hardcode LLM model strings**, all default model values live in `src/lib/execution/default-model.ts`. Import `DEFAULT_MODEL`, `DEFAULT_NVIDIA_MODEL`, etc. from there. Hardcoded strings across 8 files caused a multi-day debugging saga.
- **Model resolution is a simple fallback chain**, `selectedModel ?? user.defaultModel ?? DEFAULT_MODEL`. There is NO migration logic, NO validation lists, NO sanitization layers. When a model is deprecated, change it in `default-model.ts` and remove it from the UI dropdown. Orphaned per-node values self-heal via `VALID_MODEL_VALUES` in `specialist-node.tsx` on mount. Manual cleanup via UI is the policy.
- **Error normalizer classifies by HTTP status, not response text**, `error-normalizer.ts` maps 401/403/404/429/5xx per provider. `MissingCredentialError` and `CredentialDecryptionError` (from `errors.ts`) bypass provider mapping entirely. NEVER pattern-match on response body to classify errors.
- **Execution logic lives in `src/lib/execution/dag-runner.ts` (`runWorkflowDag`), never in a transport file.** Since `85b2937` (2026-07-23) the worker (`execution.worker.ts`, BullMQ/Redis/health/KB-ingest infra) and the inline executor (`inline-executor.ts`, SSE adapter) are thin transports delegating to the shared engine. Adding execution behavior to either transport recreates the parity-drift problem the extraction killed. Engine tests: `src/__tests__/execution/dag-runner.test.ts`.
- **Multi-parent fan-in: `filteredInputs` MUST key by edge id, not target node id.** When a node has N incoming edges, keying by target id means only the last-written filter output survives, all other N-1 parents' filtered content is silently discarded. Applies to any per-edge data structure in DAG traversal. Root-caused in commit 58aba60; now enforced in `dag-runner.ts` with a regression test.
- **The access-control test matcher is current (fixed 2026-07-22).** `src/__tests__/security/access-control.test.ts` accepts `resolveAuthenticatedUserId`/`resolveSessionUserId`/`getSessionUserId`/`auth()` plus documented special gates (`NODE_ENV` for dev routes, `CRON_SECRET` for cron, `verifyWebhookRequest` for the webhook). If it fails, believe it: a route is actually ungated.
- **The formerly flaky/stale test set is fixed, not skipped** (2026-07-22): `token-limit` asserts locale-independently, `covenant-validate-script` spawns the workspace-local tsx (bare `pnpm` is not on every PATH), `knowledge-bases/sse` timer blocks carry `retry: 3` for a real scheduler-interleaving flake and can still rarely exhaust retries under full-suite load; they pass in isolation. Suite at HEAD is green.
- **Abort classification is reason-based** (Phase 3, 2026-07-23): a cancel carries the reason "Execution cancelled by user" through `mergedSignal`, the gateway retry sleep, and connector calls; timeouts carry a `TimeoutError` DOMException. `error-normalizer.ts` distinguishes them by reason, never by response text. `mergedSignal` returns `{ signal, cleanup }`; every call site must call `cleanup()` in `finally` or it leaks abort listeners.
- **Connector node failure HALTS the run** (policy unified 2026-07-23) with `failedNodeId` attribution; only KB-node failures still soft-continue (known inconsistency, open item).
- **Upstream LLM output never executes as a command by default**: Neon `sql_query` and Upstash `redis_command` prefer `config.params`, and upstream text only runs with `allow_upstream_command: "true"` (prompt-injection containment, `785a4fd`).
- **Connector CLI executors: NotebookLM shell injection is CLOSED (Brief 003, `e7e797a`).** The `notebooklm` executor now spawns via argv `execFile` (`runNb`/`selectThen`), never `/bin/sh -c`; `notebook_id` is validated by `/^[A-Za-z0-9][A-Za-z0-9_-]*$/` and `style`/`difficulty` are allow-listed before any spawn, so shell metacharacters and leading-dash flags cannot reach the CLI. The `claude-code` executor already used argv `execFile` (not injectable); it now scopes the child env via `buildClaudeEnv()` (drops all server secrets and `NODE_OPTIONS`, keeps PATH/HOME/proxy/locale + `ANTHROPIC_*`/`CLAUDE_*`), allow-lists `--permission-mode` to `plan`/`acceptEdits` (rejects `bypassPermissions`), and gates `--add-dir` to `CLAUDE_CODE_WORKSPACE_ROOT` (dropped when unset). `whatsapp` is NOT a subprocess (Baileys library, in-process socket). Tests: `src/__tests__/execution/connector-executor.test.ts`. Still true: these run server-side with host privileges; any NEW CLI-spawning connector must use argv `execFile` and validate params, never `exec()` with interpolation.

## Scaffolding

- `.claude/skills/modular9/`, natural-language interface to the Modular9 MCP
  runtime tools (list/run workflows, templates, packs). Runtime, not authoring.
- `.claude/skills/plugin-authoring/`, added by audit. Single discovery entry
  point for writing/validating/registering a plugin under `src/plugins/`:
  the two manifest formats, the `packs.ts` registration step, COVENANT.md, and
  the validation commands. Points at `docs/plugins/*` rather than duplicating them.
- `.claude/commands/logic/` and `.claude/commands/modular9/`, thin slash-command
  wrappers over the LOGIC.md CLI and the Modular9 MCP tools.

## Agent skills

### Issue tracker

Issues live in GitHub Issues on `SingleSourceStudios/modular9` (via the `gh` CLI). See `docs/agents/issue-tracker.md`.

### Triage labels

The five canonical triage roles, label strings unchanged. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `CONTEXT.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.
