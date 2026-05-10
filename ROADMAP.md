# Roadmap

> Last updated: 2026-05-10

## Now (Active)

- [ ] **Phase 28 — Canvas Integration + Settings UI** — KB node first-class on canvas; Settings → Knowledge Bases CRUD; consumes Phase 27 REST API + SSE

## Next

- [ ] **Phase 29 — Template + Hardening + Launch** — v1.5 closure; templates, observability, dogfood → global rollout via `ENABLE_KNOWLEDGE_BASE` flag
- [ ] **Phase 30 — `@logic-md/mcp` npm publish** — parallel track, non-blocking

## Later

- [ ] **v1.5 backlog: thin integration test layer for KB pipeline** — exercise real schema-write path for at least one happy-path roundtrip per route × consumer pair (filed in D-30 post-mortem; would have caught all 3 contract bugs UAT just surfaced)
- [ ] **Stale UAT KB cleanup** — 10 `UAT-Phase26-*` + ≥1 Phase-27 UAT KB left in prod; batch DELETE at end of v1.5
- [ ] **SEED-001: Token-aware chunker with HF tokenizer for nv-embedqa-e5-v5** — proper fix for KB chunking on non-English / dense markdown; deferred (`8f9e54d`); auto-surfaces on `/gsd:new-milestone` matching i18n / KB quality / embedding-model triggers
- [ ] **Backlog 999.1** — Composer escalation hint on conversational replies ("Want me to build a workflow for this?")
- [ ] **Backlog 999.2** — "AI response formatting error." prefix cleanup on intentional conversational replies
- [ ] **Backlog 999.3** — Sync awesome-design-md to upstream 70+ entries + `pnpm refresh:design-md` script
- [ ] **`knowledge-base` plugin Zod validation** — `src/lib/plugins/registry.ts:154` throws on every plugin load
- [ ] **ESLint rule for `import 'server-only'` in worker import chain** — prevents the server-only re-regression class
- [ ] **GSD agent worktree GC** — stale locked worktrees in `.claude/worktrees/` (now `.gitignore`d but disk-bloat persists)
- [ ] **Sidebar output white block regression watch** — has regressed twice
- [ ] **Optimize `public/logo.png`** — 713 KB → 256×256 or 32×32 variant
- [ ] **Vercel Pro plan** — unlocks sub-daily cron for reaper
