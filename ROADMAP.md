# Roadmap

> Last updated: 2026-05-13

## Now (Active)

- [ ] **Phase 28 live UAT re-verify** — 12 items in `28-HUMAN-UAT.md`; #3, #4, #11 should flip green post-deploy after the GAP-28-01/02 fixes; #1, #2, #5–#10, #12 still need first-touch browser/worker testing on prod (KB create/delete, file upload + SSE, URL ingest, chunk drawer, rename, composer chip, D-06 worker queryOverride)

## Next

- [ ] **Phase 29 — Template + Hardening + Launch** — v1.5 closure; KB-grounded templates, rate limits, observability, `ENABLE_KNOWLEDGE_BASE` staged rollout (own account → 48h dogfood → global)
- [ ] **Phase 30 — `@logic-md/mcp` npm publish** — parallel track, non-blocking on v1.5

## Later

- [ ] **999.5 — KB doc-count list/detail divergence** — list card counts e.g. "3 docs · 21 chunks" but detail shows "Documents (1)" with 7 chunks; reconcile filter contract between `list.ts` and `detail.ts`
- [ ] **999.6 — Intermittent 503s on RSC prefetches** — ~25% on `_rsc=*` GETs; Render service health, not phase-scoped
- [ ] **999.7 — Clean up 12 stale `UAT-Phase26-*` KBs** in prod DB (amplifying RSC load)
- [ ] **v1.5 backlog: thin integration test layer for KB pipeline** — happy-path roundtrip per route × consumer pair (filed in D-30; would have caught the 3 contract bugs Phase 27 UAT surfaced)
- [ ] **SEED-001: Token-aware chunker with HF tokenizer** for nv-embedqa-e5-v5 (proper fix for dense-markdown/non-English chunking; auto-surfaces on `/gsd:new-milestone`)
- [ ] **Backlog 999.1** — Composer escalation hint on conversational replies
- [ ] **Backlog 999.2** — "AI response formatting error." prefix cleanup on intentional conversational replies
- [ ] **Backlog 999.3** — Sync awesome-design-md to upstream 70+ entries
- [ ] **Backlog 999.4** — BullMQ + Upstash worker connection stability (drainDelay, keepalive, idle-timeout)
- [ ] **ESLint rule for `import 'server-only'` in worker import chain** — prevents the server-only re-regression class
- [ ] **GSD agent worktree GC** — stale locked worktrees in `.claude/worktrees/`
- [ ] **Sidebar output white block regression watch** — has regressed twice
- [ ] **Optimize `public/logo.png`** — 713 KB → 256×256 or 32×32 variant
- [ ] **Vercel Pro plan** — unlocks sub-daily cron for reaper
