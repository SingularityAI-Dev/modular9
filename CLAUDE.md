# CLAUDE.md: Modular9

## Workflow Rules

**ALWAYS commit AND push immediately after every code change** (fix, feature, edit), do not wait for the user to ask. Exception: user has said "don't commit yet", or the change is mid-implementation (partial work in progress).

**When the user describes a problem or idea, DIAGNOSE first**, do not start coding until the user confirms the approach or explicitly asks for a fix. Present analysis, then wait. Feature suggestions embedded in bug reports ("it would be great if...") are NOT requests to implement, acknowledge and move on.

**After any worktree-merge commit, spot-check for stealth reverts.** A worktree on a stale base merged with `git reset --soft` preserves the stale tree, so the next commit can silently revert work already merged on main. Run `git show <merge-sha> --stat` after any worktree-merge commit and inspect for `-` lines on source files the merge is meant to modify. If any show unexpected deletions, recover from the original commit SHAs, which remain in the object database and reflog (find them via `git log --all --oneline --grep="<plan-id>"` or `git reflog`). See memory `project_worktree_reflog_recovery.md`.

## Verification Protocol

**NEVER declare a phase PASS based on green unit tests alone.** Before marking any phase verified, run the same curl/browser checks the user would against the deployed URL, include the exact commands + status codes in SUMMARY.md's verification section. Why: on 2026-04-17 three UAT failures (auth middleware not applied, key revocation broken, /settings 500 after migration) passed unit tests but broke in deployed envs, the user caught all three, not me.

## Memory Policy

**Memory is advisory; the repo is authoritative.** Every durable memory claim about modular9 must carry a verification anchor: a file path plus the exact command that re-derives the claim from current repo state (e.g. `grep -n '@logic-md/core' package.json` shows `^1.5.0`). When editing a memory, re-run its anchors against the repo and trust the output over the stored prose; the prose reflects what was true when written. A claim that cannot be anchored to this repo's tree either names the wrong repo or does not belong in modular9 memory: drop it or re-scope it to the repo that owns it (with that repo's own anchor). Nothing in modular9 should depend on an un-anchored memory claim. Example of the failure this prevents: on 2026-06-15 a resume note asserted "no `packages/` dir exists" and "the cli/mcp fork fact is not verifiable in modular9", both false; `packages/cli` and `packages/mcp` are vendored workspace forks right here. The anchors in `project_logic_md_core_at_parity.md` re-derive the truth in one command each.

## Tools

**Prefer the jcodemunch MCP** for broad codebase exploration and symbol search.
Use Grep/Read/Glob for targeted lookups when exact paths are already known.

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
- Tests: `pnpm test` (vitest). Last verified run (2026-08-20): 577 passed, 2
  todo across 66 files (redis-budget flake fixed; sse timer flake documented).
  `pnpm lint` is a zero-warning gate, errors are zero.
- Gates: `pnpm lint` (eslint, zero-warning, green since 2026-08-01), `pnpm
  typecheck` (`tsc --noEmit`, 0 errors including tests), `pnpm test:coverage`
  (threshold-enforced), `pnpm build`. **GitHub Actions is DISABLED account-wide
  (2026-08-22, operator decision, billing); CI never runs remotely.** Run all
  four gates locally before declaring green. `.github/workflows/ci.yml` stays
  committed and runs unchanged if Actions is ever re-enabled.

## Key Paths

- Canvas store: `src/lib/canvas/store.ts`
- Specialist node: `src/components/canvas/nodes/specialist-node.tsx`
- Plugin registry: `src/lib/plugins/registry.ts`
- Canvas shell: `src/components/canvas/canvas-shell.tsx`
- LLM gateway: `src/lib/execution/llm-gateway.ts`
- Execution worker: `src/workers/execution.worker.ts`
- Agent runner: `src/lib/execution/agent-runner.ts`
- Default models (SSOT): `src/lib/execution/default-model.ts`
- Provider registry + model refs (client-safe): `src/lib/models/providers.ts`
- Live per-tenant model catalog (server-only): `src/lib/models/catalog.ts`, served by `src/app/api/models/route.ts`, consumed via `src/lib/models/use-model-catalog.ts`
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
- **Model resolution is a simple fallback chain**, `selectedModel ?? user.defaultModel ?? DEFAULT_MODEL`. There is NO migration logic, NO sanitization layer. Since 2026-09-02 there is also NO hardcoded model list anywhere in the pickers: both the settings selector and the per-node picker read the tenant's LIVE catalog from `/api/models` (one group per provider the tenant holds a key for, populated from that provider's own model-list endpoint). A stored model value is QUALIFIED as `<provider>:<wire id>` (e.g. `openrouter:anthropic/claude-sonnet-4.6`); `parseModelRef` in `src/lib/models/providers.ts` splits it, and bare legacy values fall back to the old prefix heuristic. `saveDefaultModel` validates against the live catalog, not a static set. Orphaned per-node values self-heal on mount only once the catalog has loaded non-empty (never on a failed fetch). No provider is available without a tenant key: the gateway has no platform key, so the old always-on "NVIDIA (Free)" group was offering models that failed with MissingCredentialError.
- **The catalog cache is keyed on a credential fingerprint, not invalidated.** `getUserModelCatalog` caches provider fetches under `userId::<provider@updatedAt|...>` on `globalThis`. An `invalidate()` from a server action does NOT reach the Map a route handler reads (Next bundles them separately; verified 2026-09-02, the route kept answering from cache after a key save), and on Vercel no instance shares memory with another. A key save/rotate/delete changes the fingerprint, so every instance misses on its next read. Do not reintroduce an invalidate call.
- **RLS reads the scope NULL-safely** (`NULLIF(current_setting('app.user_id', true), '')::uuid`, migration 0015). `set_config(..., true)` is transaction-local but the GUC persists on the pooled connection as `''` after commit, so 0013's bare `::uuid` cast raised 22P02 on any unscoped query over a reused connection instead of filtering to zero rows. Every script that touches an RLS table must run inside `withUserScope` or a `set_config` transaction (see `scripts/seed-guest-nvidia-key.ts`).
- **OpenRouter's `/api/v1/models` is public** (200 for any key, verified 2026-09-02). Key tests and catalog fetches for OpenRouter must go through the authenticated `/api/v1/key` first, or a bad key passes the test and fills the picker.
- **Dev session ids are reconciled by email.** A JWT minted against Neon carries a user id the local Postgres has never seen. `getSessionUserId` (dev only) resolves by id, then by email (returning the LOCAL row's id), then inserts. The previous `onConflictDoNothing()` with no target swallowed the email-unique collision and left a dangling id that failed every FK.
- **NVIDIA is demoted to last, and its list does not equal its invoke.** NVIDIA's `/v1/models` is public (a bogus key lists 82 models) AND listing a model is a separate authorization from invoking it: a real key lists fine but returns 403 "Authorization failed" or 404 "function not found for account" at inference for models the account is not provisioned to run (verified 2026-09-02). Every other provider gates listing and invocation together, so a key that appears in the picker can actually run. NVIDIA therefore sits last in `PROVIDER_IDS` and last in `COMPOSER_MODEL_PREFERENCES`; the composer/utility/filter resolvers all prefer any other provider first. NVIDIA use is best-effort; the error-normalizer maps its 403/404 to "your account is not provisioned, pick another model or provider" rather than blaming the key.
- **Gemini has no OpenAI-compatible model list, so its catalog over-lists, and the list metadata cannot tell you which entries are dead.** `.../v1beta/openai/models` 404s; the catalog lists Gemini from the native `.../v1beta/models` endpoint while execution goes through `.../v1beta/openai/`. Verified 2026-09-03 against a live key: the native list returned 40 chat models including `gemini-2.5-flash`, whose row is structurally IDENTICAL to the live `gemini-3.6-flash` row (same `supportedGenerationMethods`, same limits, same `thinking: true`) while the compat endpoint answers `404 "This model models/gemini-2.5-flash is no longer available to new users. Please update your code to use models/gemini-3.6-flash"`. There is no deprecation field to filter on, so **do not try to filter the picker** — the normalizer instead surfaces the replacement id Google names in the 404 body (`suggestedReplacementModel`, anchored on `use models/` because the DEAD id appears in the same sentence). Separately, a Google Cloud project can be denied access, in which case EVERY 3.x model returns `403 PERMISSION_DENIED "Your project has been denied access"` while the key still passes the key test and lists 40 models; the gemini 403 message names the project as a cause so the user does not rotate a working key. A second key on the same code path returning 200 is the control that proves it is the project, not the code.
- **Card and message headings classify by error CLASS and STATUS, never by the normalized text.** `composerLlmErrorCard` used `/api key|credential/i.test(message)` to pick its heading, so any message merely pointing the user at "Settings → API Keys" (NVIDIA's not-provisioned 403, Gemini's retired-model 404) came back headed "API Key Problem" and sent the user to rotate a key that was fine. It now keys off `MissingCredentialError`/`CredentialDecryptionError`/HTTP 401. Same body-sniffing trap the error-normalizer header warns about, one module over.
- **The AI SDK path stamps `provider` AND `model` on thrown errors** (`llm-gateway.ts` catch). It stamped only `provider` until 2026-09-03, so `getErrorModel` returned undefined for every non-NVIDIA provider and the `{model}` slot in each "model not found" message rendered empty — the message named a provider but never the model that actually failed.
- **The composer respects the user's default model** (since 2026-09-02). `resolveComposerModel` in `agent.ts` uses `users.default_model` when the live catalog can run it AND it is not a `COMPOSER_EXCLUDED_MODEL_PATTERN` match (reasoning / `:free` / preview corrupt one-shot JSON), else falls back to the curated `pickComposerModelFromCatalog`. It used to always pick its own model and ignore the user, so changing the model in Settings did nothing. The auto-pick excludes `:free` and preview/experimental variants (gated/unreliable) and prefers current versioned Gemini (`gemini-[23].x`) over deprecated bare `pro`/`flash` ids that 404 on the compat endpoint.
- **The composer error card delegates to the shared normalizer.** `composerLlmErrorCard` used to classify only messages containing "NVIDIA API Error"; a 404 from Gemini/OpenRouter fell through to a generic card that dumped a raw "Not Found" and told the user to check their API key. It now calls `normalizeError` (the execution normalizer) so every provider's status errors read the same, provider-named way. Keep new composer-error logic in the normalizer, not the card.
- **Pinned model constants rot; execution validates against the live catalog.** NIM retires models without warning and returns HTTP 410 "end of life" (nemotron-super-49b-v1 on 2026-08-26; llama-3.3-70b, llama-4-maverick/scout, qwen3-coder-480b all gone by 2026-09-02). The browser self-heal only runs with the canvas open, never for a webhook/cron/API run, and a saved `users.default_model` or per-node `selectedModel` can name a corpse. `resolveNodeModel` in `agent-runner.ts` now re-checks the selection against `getUserModelCatalog` and swaps in `pickDefaultModelFromCatalog` when the provider no longer serves it. `DEFAULT_*_MODEL` in `default-model.ts` are last-resort only (reached when the catalog is empty), and `users.default_model` lost its column default in migration 0016 (NULL = resolve from catalog). Composer excludes reasoning-mandatory NIM families BY NAME (`nemotron-3-super`, `nemotron-3-ultra`) because their ids carry no "reasoning" marker.
- **The gateway reaches eleven providers**: anthropic and openai (native AI SDK), nvidia (direct fetch), and gemini, openrouter, huggingface, groq, mistral, cerebras, together, deepinfra (all via their OpenAI-compatible endpoints through `createOpenAI({ baseURL })`, base URLs in `OPENAI_COMPATIBLE_BASE_URLS` in `llm-gateway.ts`). Provider priority order lives in `PROVIDER_IDS` (`src/lib/models/providers.ts`) and drives picker group order AND every resolver's preference. NVIDIA is LAST on purpose (see the demotion gotcha below).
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

Single-context: `docs/adr/` at the repo root (no `CONTEXT.md` exists yet). See `docs/agents/domain.md`.
