# Roadmap

> Last updated: 2026-05-14

## Now (Active)

- [ ] **Phase 29 staged rollout** — User flips `ENABLE_KNOWLEDGE_BASE=true` in Vercel → EVIDENCE_1 (own-account smoke of both KB templates), EVIDENCE_2 (21-upload 429), EVIDENCE_3 (`kb.retrieve` log grep). 48h dogfood window for EVIDENCE_4 regression UAT + D-27.2 rollback-signal watch. T0+48h → EVIDENCE_6 sign-off in `29-UAT.md`, then `/gsd:execute-phase 29` for `29-07-SUMMARY.md` and v1.5 milestone gate
- [ ] **Phase 28 live UAT re-verify** — 12 items in `28-HUMAN-UAT.md`; #3, #4, #11 should flip green post-deploy after GAP-28-01/02 fixes (now live on prod since 3056e45); #1, #2, #5–#10, #12 still need first-touch browser/worker testing (KB create/delete, file upload + SSE, URL ingest, chunk drawer, rename, composer chip, D-06 worker queryOverride)

## Next

- [ ] **Phase 30 — `@logic-md/mcp` npm publish** — parallel track, non-blocking on v1.5
- [ ] **v1.6 Workflow Summary — Phase 31** — planned

## Later

- [ ] **GSD framework bug: `worktree_branch_check` stealth revert** — `git reset --soft` preserves stale tree → next commit reverts work already on main. Hit twice in Phase 29 (`bc85b21`, `9e8ea54`). Fix: replace `--soft` with `--hard` + re-apply, or hard-fail and re-spawn from correct base. Memory: `project_gsd_worktree_soft_reset_stealth_revert.md`
- [ ] **Post-wave SUMMARY ↔ HEAD spot-check** — verify SUMMARY.md's claimed identifiers (e.g. `checkKBRateLimit` call site) still exist in HEAD's files; fail wave if absent. Would have caught the Phase 29 stealth-revert before code review
- [ ] **Vercel build as a pre-merge gate** — local `pnpm build` catches `server-only` RSC boundary breaks that `tsc`/`vitest`/`eslint` miss. Add as CI check or pre-push hook
- [ ] **MCP tool live UAT** — `modular9_list_knowledge_bases` flag-OFF curl-verify still pending (needs Claude Desktop session with `MODULAR9_API_KEY`)
- [ ] **999.5 — KB doc-count list/detail divergence** — list card vs detail page query divergence; reconcile filter contract between `list.ts` and `detail.ts`
- [ ] **999.6 — Intermittent 503s on RSC prefetches** — ~25% on `_rsc=*` GETs; Render service health, not phase-scoped
- [ ] **999.7 — Clean up 12 stale `UAT-Phase26-*` KBs** in prod DB
- [ ] **999.8 — `/api/plugins` unescaped control chars** — plugin description contains raw `\n`, breaks strict JSON parse; cosmetic but observed during EVIDENCE_5
- [ ] **v1.5 backlog: thin integration test layer for KB pipeline** — happy-path roundtrip per route × consumer pair (would have caught Phase 27's 3 contract bugs)
- [ ] **SEED-001: Token-aware chunker with HF tokenizer** for nv-embedqa-e5-v5 (proper fix for dense-markdown/non-English chunking)
- [ ] **ESLint rule for `import 'server-only'` in worker/client import chain** — prevents the regression class that caused `d209764`
- [ ] **GSD agent worktree GC** — stale locked worktrees in `.claude/worktrees/`
- [ ] **Sidebar output white block regression watch** — has regressed twice
- [ ] **Optimize `public/logo.png`** — 713 KB → 256×256 or 32×32 variant
- [ ] **Vercel Pro plan** — unlocks sub-daily cron for reaper
