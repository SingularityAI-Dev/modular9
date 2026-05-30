# Modular9 — Project Status

> Single source of truth. Plain English, no framework. Replaces split GSD `.planning/STATE.md` + `.planning/ROADMAP.md` as of 2026-05-24.

**Updated:** 2026-05-30
**Active workflow:** Superpowers (`brainstorming` → `writing-plans` → `executing-plans` / `subagent-driven-development`). GSD soft-deprecated; `.planning/` is historical archive. See `feedback_gsd_soft_deprecated.md`.

## Where we are

**Localhost demo stack (2026-05-30), fully off-cloud, on port 3001.** Local dev now runs decoupled from Upstash rate limits and Neon us-east-1 latency: Postgres via `docker compose up -d postgres` (`pgvector/pgvector:pg16`) + host brew Redis on `localhost:6379`; `.env.local` overrides `DATABASE_URL` (local), `REDIS_URL` (local), `FORCE_INLINE_EXECUTION=true`, `ENABLE_KNOWLEDGE_BASE=true`, `AUTH_URL=http://localhost:3001`. Cloud (Vercel → Neon + Upstash) is bit-for-bit untouched; revert is one `.env.local` line. `pnpm dev` is pinned to **port 3001** (`next dev -p 3001`, committed) because another project owns :3000. `/canvas` warm-loads ~47ms (was 25-47s on Neon). Demo verified live: GitHub session carried over to :3001 with no re-login, and Composer example cards generate DAGs end-to-end.

**The old port-3004 caveat is dead** — that was a pre-cutover artifact. Current port is 3001, `AUTH_URL=3001`, MCP `MODULAR9_BASE_URL=3001`.

**Known issue — agent latency, not fully fixed.** DAG generation now uses `DEFAULT_SUMMARIZER_MODEL` (meta/llama-3.3-70b-instruct, non-reasoning) instead of the reasoning nemotron that always timed out. It completes (observed 18.4s, 24.2s) but still hits 54-90s with intermittent 90s `AbortError` timeouts. Root cause is not reasoning tokens: it's the 71.6KB / 162-plugin system prompt rebuilt every call + `stream:false` + NIM shared-tier load variance. **Real lever: trim the plugin catalog sent to the agent** (not yet done; user-scoped decision).

**Post-cutover re-seed:** local DB started fresh. NIM key re-entered (BYOK, in local DB). Modular9 MCP key regenerated against local DB and `~/.claude.json` repointed to :3001 — **needs a Claude Code restart** to take effect (MCP env is spawn-time). Workflows/KB docs are empty until re-created.

**covenant-md Phase 1 (federation foundation) CLOSED 2026-05-29 (`76f8ed6`)** on a local-gates basis. 162 plugins carry a validated `COVENANT.md`; `pnpm covenant:validate`/`covenant:test` gate via scripts importing `@covenant-md/core` directly (the upstream CLI never sets a failure exit code), Husky pre-commit, CI workflow, `docs/covenant.md`, ADR 0001. Task 13 (CI proof) deferred: GitHub Actions billing blocks all runs on this private repo (confirmed environmental). **covenant Phase 2 (Specialist-node surface): plan NOT started.**

**v1.5 Knowledge Base** ships behind `ENABLE_KNOWLEDGE_BASE` (now ON locally, off in prod). **LogicMD visibility surface SHIPPED 2026-05-24**, UAT-fixed 2026-05-26 (`d934e23`). Full browser smoke (badge transitions through `running`/`failed`, badge-click scroll) still pending.

## Recently shipped

- **2026-05-30** — Local Postgres cutover for offline dev (`6621713`) + Composer card race fix (`1c399f4`) + agent model swap (`c89588c`) + dev pinned to port 3001 (`75a3145`). Composer cards now reliably generate DAGs on a fully-local stack. See CHANGELOG for details.
- **2026-05-29** — covenant-md Phase 1 closed (`76f8ed6`, local-gates basis). Optional `covenant` field on the plugin manifest; scaffold/validate/test scripts; Husky pre-commit; CI workflow; `docs/covenant.md`; ADR 0001. Two upstream covenant-md bugs worked around (validate CLI exit code; fixture `expect` never compared, `test.js:377`). See `project_covenant_md_upstream_bugs.md`.
- **2026-05-26** — LogicMD UAT fix (`d934e23`): `AdvancedSettingsDialog` auto-commits `logicConfig` to the canvas store so the on-node `LogicBadge` reflects loaded examples immediately. See `project_settings_dialog_save_model.md`.
- **2026-05-24** — LogicMD visibility surface shipped (`b0c99b4..9b1fa18`, 17 commits via Superpowers). 4-state `LogicBadge`, `LoadExampleDropdown` (5 bundled `.logic.md` scaffolds), `lastGateFailures` slice, real `userId` via `UserIdContext`, build-time pre-parsed examples, 47 tests. `docs/logic.md`.

## Next

- **Agent latency lever (if pursued)** — trim the 71.6KB/162-plugin system prompt sent to `chatWithAgent` (send relevant subset, not the full catalog). Biggest controllable win; touches the agent prompt, so confirm scope first. `stream:true` is a separate, larger change.
- **MCP local validation** — after a Claude Code restart, call `mcp__modular9__list_workflows` against :3001 (expect `[]`, no 401). Key hash already verified to match the local DB row.
- **KB ingest end-to-end on local pgvector** — re-upload a doc, confirm embeddings write to `vector(1024)` with no extension error.
- **LogicMD browser smoke** — badge shows strategy text after load, diff banner reappears on reopen, badge transitions through `running`/`failed` during execution.

## Deferred (implementation done, advisory gates only)

- **Phase 29 production rollout (29-07)** — flag-gated off in prod; flip `ENABLE_KNOWLEDGE_BASE=true` in Vercel env to enable.
- **Phase 31 workflow-summary human UAT (31-04)** — shipped; needs human verification post-execution.
- **covenant Phase 1 Task 13 (CI proof)** — blocked on GitHub Actions billing (private repo). No code change to enable later.

## Backlog (tracked decisions, not wishes)

- **Composer/chat polish** — agent prompt-trim (see Next); escalation hint on conversational replies; sidebar white-block regression watch.
- **Vercel build as pre-merge gate** — CI check or pre-push hook for `pnpm build`; current tool battery misses RSC boundary breaks.
- **ESLint rule** for `import 'server-only'` in worker/client import chain.
- **Hermes connector + trigger / OpenClaw trigger** — paused per user.
- **999.x** KB list/detail filter divergence; intermittent 503s on `_rsc=*`; 12 stale `UAT-Phase26-*` KBs in prod; `/api/plugins` unescaped control chars. **SEED-001** token-aware chunker for `nv-embedqa-e5-v5`.

## Decisions log

- **2026-05-30** — **Local-infra cutover: one codebase, env-override only.** DB + Redis run locally for local dev; cloud untouched; reversible via `.env.local`. pgvector enabled by a compose init script (no migration does it). modular9 pinned to :3001. See `project_localhost_local_services.md`.
- **2026-05-30** — **Agent model swap helped but did not fix latency** — the 162-plugin system-prompt bloat + `stream:false` is the dominant cost, not reasoning. Prompt-trim is the next lever, scoped pending user confirm.
- **2026-05-29** — covenant Phase 1 closed on local-gates basis; CI proof deferred (Actions billing). Phase 2 stood down.
- **2026-05-24** — GSD soft-deprecated; Superpowers default. `.planning/` is historical archive. See `feedback_gsd_soft_deprecated.md`.

## How to read this file

If `STATUS.md` and `.planning/STATE.md` ever disagree, **`STATUS.md` is canonical**. `.planning/*` files are frozen as of 2026-05-24.
