# Modular9 — Project Status

> Single source of truth. Plain English, no framework. Replaces split GSD `.planning/STATE.md` + `.planning/ROADMAP.md` as of 2026-05-24.

**Updated:** 2026-05-24
**Active workflow:** Superpowers (`brainstorming` → `writing-plans` → `executing-plans` / `subagent-driven-development`). GSD soft-deprecated; `.planning/` is historical archive. See `~/.claude/projects/-Users-rainierpotgieter-development-modular9/memory/feedback_gsd_soft_deprecated.md`.

## ▶ Next action (user-approved, pending session resume)

Spec is **approved for planning**. Resume sequence after `/clear`:

1. Read this `STATUS.md` + `~/.claude/projects/-Users-rainierpotgieter-development-modular9/memory/brain.md` "WAKE-UP" section
2. Read `docs/superpowers/specs/2026-05-24-logicmd-visibility-surface-design.md`
3. Invoke `superpowers:writing-plans` with the spec as input — build implementation plan
4. Then `superpowers:executing-plans` or `subagent-driven-development`

Do not re-run brainstorming; design is locked.

---

## Where we are

**v1.5 Knowledge Base** is implementation-complete and shipping behind `ENABLE_KNOWLEDGE_BASE` flag (off in prod). **v1.6 work** (workflow-summary, design-systems, composer skill-aware DAG) is mostly shipped. **LogicMD product surface** spec is **written and awaiting user review** at `docs/superpowers/specs/2026-05-24-logicmd-visibility-surface-design.md`; all 3 design caveats resolved upstream (5 strategies compile, TraceInspector already exists, Vitest instead of Playwright). Next: user reviews spec → `superpowers:writing-plans` builds the implementation plan.

Two milestone-PASS human UATs are deferred (29-07 rollout, 31-04 workflow-summary verification) — implementation is done, gates are advisory not blocking now that GSD is deprecated.

## Recently shipped

- **2026-05-19** — Phase 28.1 closed (SSE polling efficiency, worker quota cleanup, autonomous gap-closure plan 28.1-05). `cleanup-uat-phase26-kbs.sql` idempotent re-run confirmed prod state intact
- **2026-05-18** — Localhost Improve-Prompt routes through `claude` CLI behind `NEXT_PUBLIC_LOCAL_CLAUDE_IMPROVE=true` (`75f541c`). NVIDIA default model untouched on cloud
- **2026-05-17** — In-process event bus for localhost-inline SSE (`6860de9`). `@logic-md/core` swapped vendored → npm `^1.5.0` (`875cfe1`, −11,494 lines)
- **2026-05-16** — Modular9 MCP key rotated; `~/.claude.json` line 3234. Local services adopted via `.env.local` overrides (`REDIS_URL=redis://localhost:6379` + `FORCE_INLINE_EXECUTION=true`)
- **2026-05-14** — Phase 29 implementation closed (PR #1, `3056e45`): `isKnowledgeBaseEnabled()` + worker/inline-executor guards, `kb.retrieve` observability log, ingest rate limits (20/h, 100/d), 9 API routes + 2 RSC pages + MCP tools gated, two KB-grounded templates, operator doc, rollout runbook. EVIDENCE_5 captured (`84ac14d`). Forensic recovery of 5 Wave-1 source files clobbered by stale-base worktree merge (`bc85b21` + `9e8ea54`). Post-worktree-merge stealth-revert spot-check rule added to CLAUDE.md
- **2026-05-13** — Phase 28 closed (KB canvas node, Settings UI, chunk drawer, inline rename, SSE status badges)
- **2026-05-10** — Phase 27 closed (REST API, MCP tools, slash command, UAT PASS)

## Next

- **LogicMD product surface** — Spec written at `docs/superpowers/specs/2026-05-24-logicmd-visibility-surface-design.md`. Production-grade Option 2: `LogicBadge` on `specialist-node.tsx` (4-state, a11y-complete) + `LoadExampleDropdown` in Logic tab (5 bundled `.logic.md` examples, one per shipped reasoning strategy, preview + diff). New topic folders `src/lib/logic/` + `src/components/logic/`. Vitest unit + integration tests, `docs/logic.md`, README mention. **All 3 caveats resolved 2026-05-24:** (1) ✅ all 5 strategies compile in `@logic-md/core@1.5.0` (runtime spike confirmed); (2) ✅ `TraceInspector` already exists at `src/components/canvas/trace-inspector.tsx:63` mounted in `execution-card.tsx:253` — no new trace UI needed; (3) ✅ no Playwright infra → Vitest integration instead. Estimate revised to ~5-7 days (down from 8-10). **Next:** user reviews spec → `superpowers:writing-plans` → `executing-plans`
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
- **2026-05-24** — **LogicMD spec written** at `docs/superpowers/specs/2026-05-24-logicmd-visibility-surface-design.md`. All 3 caveats resolved (5 strategies compile, TraceInspector exists, Vitest > Playwright). Awaiting user review → `superpowers:writing-plans`
- **2026-05-21** — **LogicMD product surface scope: production-grade Option 2** (badge + bundled examples). Awaiting fresh-session execution via Superpowers
- **2026-05-19** — Phase 28.1 closeout: T5 deferred to HUMAN-UAT, autonomous gap plan 28.1-05 closed remaining work
- **2026-05-16** — Localhost services adopted (`.env.local` override-only, app code untouched). Claude Code connector + trigger validated. Modular9 MCP key rotated. Hermes + OpenClaw paused

## How to read this file

If `STATUS.md` and `.planning/STATE.md` ever disagree, **`STATUS.md` is canonical**. `.planning/*` files are frozen as of 2026-05-24. To audit shipped work: `git log --since="2026-04-19" --no-merges --oneline`.
