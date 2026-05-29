# Modular9 — Project Status

> Single source of truth. Plain English, no framework. Replaces split GSD `.planning/STATE.md` + `.planning/ROADMAP.md` as of 2026-05-24.

**Updated:** 2026-05-29
**Active workflow:** Superpowers (`brainstorming` → `writing-plans` → `executing-plans` / `subagent-driven-development`). GSD soft-deprecated; `.planning/` is historical archive. See `~/.claude/projects/-Users-rainierpotgieter-development-modular9/memory/feedback_gsd_soft_deprecated.md`.

## Where we are

**DEMO TODAY (2026-05-29):** localhost video walkthrough showing production-grade capability, recorded via Cowork (Claude in Chrome). Localhost path pre-flight passed this session: `pnpm dev` boots clean (Next 16.2.4 Turbopack, ready ~0.5s, `.env.local` with `REDIS_URL=redis://localhost:6379` + `FORCE_INLINE_EXECUTION=true`), `/canvas` renders HTTP 200, plugin registry loads with zero Zod failures, all 5 bundled LogicMD examples present in `specs.generated.ts`. `ENABLE_KNOWLEDGE_BASE` is NOT set in any local `.env` (KB off locally) — add `ENABLE_KNOWLEDGE_BASE=true` to `.env.local` if KB features are in the demo. A live inline-execution run was not exercised headlessly (auth-gated) — smoke one workflow in the UI before recording. **Port caveat:** `.env.local` sets `AUTH_URL=http://localhost:3004` but `pnpm dev` (no `-p` flag) binds 3000; auth login on 3000 redirects to a dead 3004. Run `pnpm dev -p 3004` and use `localhost:3004` for the demo.

**covenant-md Phase 1 (federation foundation) CLOSED 2026-05-29 (`76f8ed6`)** on a local-gates basis via Superpowers subagent-driven-development. 162 plugins carry a validated `COVENANT.md`; gating `pnpm covenant:validate`/`covenant:test`, Husky pre-commit hook, CI workflow (`.github/workflows/covenant.yml`), author guide (`docs/covenant.md`), ADR 0001. Task 13 (CI proof + demo PRs) deferred: GitHub Actions billing on this private repo blocks all runs (confirmed environmental — a minimal echo-only workflow also startup_failed). **covenant Phase 2 (Specialist-node surface): plan NOT started.** Plan + SUMMARY at `docs/superpowers/plans/2026-05-28-covenant-phase-1-*`.

**v1.5 Knowledge Base** is implementation-complete and shipping behind `ENABLE_KNOWLEDGE_BASE` flag (off in prod). **v1.6 work** (workflow-summary, design-systems, composer skill-aware DAG) is mostly shipped. **LogicMD visibility surface SHIPPED 2026-05-24** via Superpowers subagent-driven-development: 17 commits in a clean train on `main` from `b0c99b4` to `4e5bffe`. **2026-05-26 UAT pass 1** caught two state-layering bugs (badge dim after example load, diff banner missing on reopen); fixed at `d934e23` by auto-committing `logicConfig` from the dialog to the canvas store. Full smoke (badge transitions through `running`/`failed` during execution; badge-click scroll) still pending.

Two milestone-PASS human UATs are deferred (29-07 rollout, 31-04 workflow-summary verification) — implementation is done, gates are advisory not blocking now that GSD is deprecated.

## Recently shipped

- **2026-05-29** — **covenant-md Phase 1 (federation foundation) closed** (`76f8ed6`, local-gates basis). Optional `covenant` field on the plugin manifest; `scripts/covenant-validate.ts` (imports `@covenant-md/core` directly — the upstream `covenant validate` CLI never sets a failure exit code), `scripts/covenant-scaffold.ts` (162 minimal covenants from `plugin.json`), `scripts/covenant-test.ts` (fixture gate); Husky pre-commit; CI workflow; `docs/covenant.md`; ADR 0001. Two upstream covenant-md bugs found + worked around (validate CLI exit code; fixture `expect` never compared — `test.js:377`). Task 13 CI proof deferred (Actions billing on private repo). Phase 2 not started.
- **2026-05-26** — **LogicMD UAT fix** (`d934e23`): `AdvancedSettingsDialog.LogicTab.onConfigChange` auto-commits `logicConfig` to the canvas store via `updateNodeData` so the on-node `LogicBadge` reflects loaded examples immediately and close-without-Save no longer discards them. Other dialog fields keep the Save-button persist model. See `project_settings_dialog_save_model.md` for the rationale.
- **2026-05-24** — **LogicMD visibility surface shipped.** 4-state `LogicBadge` on every Specialist node, `LoadExampleDropdown` (5 bundled `.logic.md` scaffolds, one per reasoning strategy) in the Advanced Settings Logic Configuration section, `lastGateFailures` Zustand slice + canvas-shell wiring for the badge's `failed` state, real `userId` threaded from the Server Component page through a `UserIdContext` to all telemetry call sites, build-time pre-parsed examples (no `node:fs` in client bundle), 47 new tests passing (5+5+5+25 logic + 7 badge + 3 dropdown + 2 telemetry pipeline). Operator guide at `docs/logic.md`. Plan at `docs/superpowers/plans/2026-05-24-logicmd-visibility-surface.md`. **Surface 3 (TraceInspector deep-link) cut** — TraceInspector is stateless/always-expanded, no meaningful deep-link target. Browser smoke test pending.
- **2026-05-19** — Phase 28.1 closed (SSE polling efficiency, worker quota cleanup, autonomous gap-closure plan 28.1-05). `cleanup-uat-phase26-kbs.sql` idempotent re-run confirmed prod state intact
- **2026-05-18** — Localhost Improve-Prompt routes through `claude` CLI behind `NEXT_PUBLIC_LOCAL_CLAUDE_IMPROVE=true` (`75f541c`). NVIDIA default model untouched on cloud
- **2026-05-17** — In-process event bus for localhost-inline SSE (`6860de9`). `@logic-md/core` swapped vendored → npm `^1.5.0` (`875cfe1`, −11,494 lines)
- **2026-05-16** — Modular9 MCP key rotated; `~/.claude.json` line 3234. Local services adopted via `.env.local` overrides (`REDIS_URL=redis://localhost:6379` + `FORCE_INLINE_EXECUTION=true`)
- **2026-05-14** — Phase 29 implementation closed (PR #1, `3056e45`): `isKnowledgeBaseEnabled()` + worker/inline-executor guards, `kb.retrieve` observability log, ingest rate limits (20/h, 100/d), 9 API routes + 2 RSC pages + MCP tools gated, two KB-grounded templates, operator doc, rollout runbook. EVIDENCE_5 captured (`84ac14d`). Forensic recovery of 5 Wave-1 source files clobbered by stale-base worktree merge (`bc85b21` + `9e8ea54`). Post-worktree-merge stealth-revert spot-check rule added to CLAUDE.md
- **2026-05-13** — Phase 28 closed (KB canvas node, Settings UI, chunk drawer, inline rename, SSE status badges)
- **2026-05-10** — Phase 27 closed (REST API, MCP tools, slash command, UAT PASS)

## Next

- **LogicMD browser smoke test (continue)** — UAT pass 1 (2026-05-26) verified dropdown + diff banner + apply, found and fixed two state-layering bugs. Still to verify post-`d934e23`: badge now shows strategy text after example load, diff banner reappears on reopen (no Save required), badge-click reopens dialog scrolled to Logic Configuration, badge transitions through `running` + `failed` during execution.
- **LogicMD walkthrough screenshots** — `docs/logic.md` has a "Walkthrough screenshots" placeholder; capture badge in each of the 4 states, dropdown open, preview/diff prompt, TraceInspector expanded.
- **Phase 28 live UAT re-verify** — 12 items in `28-HUMAN-UAT.md`; #3, #4, #11 should flip green post-deploy after GAP-28-01/02 fixes (now live); remainder still need first-touch browser/worker testing
- **MCP tool live UAT** — `modular9_list_knowledge_bases` flag-OFF curl-verify pending (needs Claude Desktop session with `MODULAR9_API_KEY`)

## Deferred (implementation done, advisory gates only)

- **Phase 29 production rollout (29-07)** — Feature flag-gated off in prod. Flip `ENABLE_KNOWLEDGE_BASE=true` in Vercel env to enable. Runbook lives at `.planning/phases/29-template-hardening-launch/29-ROLLOUT-RUNBOOK.md` with EVIDENCE_1..6 capture template
- **Phase 31 workflow-summary human UAT (31-04)** — Implementation shipped (migration 0008, summarizer, worker hook, API, UI card); needs human verification of the summary appearing post-execution

## Backlog (tracked decisions, not wishes)

- **Hermes connector + trigger** — paused per user; CLI installed at `~/.local/bin/hermes` (v0.7.0, has `chat -q` + built-in `mcp serve/add`). Connector is a one-case mirror of `claude-code` in `connector-executor.ts`; trigger is config-only if Hermes registers `@modular9/mcp` via `hermes mcp add`
- **OpenClaw trigger** — deferred (`hermes claw` migration tooling exists). Plan when production scope opens
- **GSD framework bug** — `worktree_branch_check` stealth revert (`git reset --soft` preserves stale tree). Fix: replace `--soft` with `--hard` + re-apply, or hard-fail and re-spawn from correct base. (Lower priority now — GSD soft-deprecated for this project, but useful if any GSD project re-engages)
- **Post-wave SUMMARY ↔ HEAD spot-check** — verify SUMMARY.md's claimed identifiers still exist in HEAD's files; would have caught Phase 29 stealth-revert pre-review. (Same GSD-tooling caveat as above)
- **Vercel build as pre-merge gate** — CI check or pre-push hook for `pnpm build`; current 4-tool battery misses RSC boundary breaks
- **ESLint rule** for `import 'server-only'` in worker/client import chain — prevents the `d209764` regression class
- **999.5** KB doc-count list/detail divergence (`list.ts` vs `detail.ts` filter contract)
- **999.6** Intermittent ~25% 503s on `_rsc=*` GETs (Render service health, not phase-scoped)
- **999.7** Clean up 12 stale `UAT-Phase26-*` KBs in prod DB
- **999.8** `/api/plugins` unescaped control chars (plugin description has raw `\n`)
- **SEED-001** Token-aware chunker with HF tokenizer for `nv-embedqa-e5-v5`
- **Composer/chat polish** — Escalation hint on conversational replies; "AI response formatting error." prefix; sync `awesome-design-md` repo to upstream 70+ entries; BullMQ + Upstash worker connection stability
- **Test coverage** — thin integration test layer for KB pipeline (happy-path roundtrip per route × consumer)
- **Misc** — GSD agent worktree GC, sidebar white-block regression watch, optimize `public/logo.png` (713 KB), Vercel Pro for sub-daily cron

## Decisions log

- **2026-05-24** — **GSD soft-deprecated for modular9.** Superpowers default for new work. `.planning/` is historical archive. STATE.md was rewound this session by `/gsd:execute-phase 29` → restored to truth + deprecation banner added. See `feedback_gsd_soft_deprecated.md`
- **2026-05-24** — **Push back harder rule adopted** — voice doubt with reasoning even past pushback. See `feedback_push_back_harder.md`
- **2026-05-24** — **LogicMD visibility surface executed via Superpowers subagent-driven-development.** Plan at `docs/superpowers/plans/2026-05-24-logicmd-visibility-surface.md`, 17 commits on `main`, two-stage review after each task, 4 rework rounds (Task 1 client/server boundary + quality, Task 2 minor, Task 3 reset bug, Task 4 a11y polish, Task 5 exhaustiveness, Task 7 real userId, Task 8 em-dash scrub). Surface 3 (TraceInspector deep-link) cut with rationale in plan Appendix A. Lint has 5 pre-existing errors at the plan baseline; not introduced or fixed by this work (out of scope per spec's "zero execution-engine changes" cut list).
- **2026-05-24** — **LogicMD spec written** at `docs/superpowers/specs/2026-05-24-logicmd-visibility-surface-design.md`. All 3 caveats resolved (5 strategies compile, TraceInspector exists, Vitest > Playwright).
- **2026-05-21** — **LogicMD product surface scope: production-grade Option 2** (badge + bundled examples). Awaiting fresh-session execution via Superpowers
- **2026-05-19** — Phase 28.1 closeout: T5 deferred to HUMAN-UAT, autonomous gap plan 28.1-05 closed remaining work
- **2026-05-16** — Localhost services adopted (`.env.local` override-only, app code untouched). Claude Code connector + trigger validated. Modular9 MCP key rotated. Hermes + OpenClaw paused

## How to read this file

If `STATUS.md` and `.planning/STATE.md` ever disagree, **`STATUS.md` is canonical**. `.planning/*` files are frozen as of 2026-05-24. To audit shipped work: `git log --since="2026-04-19" --no-merges --oneline`.
