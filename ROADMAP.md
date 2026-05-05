# Roadmap

> Last updated: 2026-05-05

## Now (Active)

- [ ] **Phase 32 retry/pin UAT completion** — only improve-prompt path validated end-to-end; full UAT pending (small, closes a known prior-phase obligation before Phase 26 exec)
- [ ] **Phase 26 — Document Ingestion Queue + Worker Handler** — execute the 3 drafted wave plans (migration 0009, worker handler with idempotent retry, enqueue API + UAT wiring)

## Next

- [ ] **Phase 27 — REST API + MCP + Slash Command** — rewrite `/api/knowledge-base/ingest/route.ts` to call `ingestDocument()` directly; expose KB via REST + MCP tool
- [ ] **Phase 28 — Canvas Integration + Settings UI** — KB node first-class on canvas; Settings → Knowledge Bases CRUD
- [ ] **Phase 29 — Template + Hardening + Launch** — v1.5 closure; templates, observability, dogfood → global rollout via `ENABLE_KNOWLEDGE_BASE` flag
- [ ] **Phase 30 — `@logic-md/mcp` npm publish** — parallel track, non-blocking

## Later

- [ ] **Backlog 999.1** — Composer escalation hint on conversational replies ("Want me to build a workflow for this?")
- [ ] **Backlog 999.2** — "AI response formatting error." prefix cleanup on intentional conversational replies
- [ ] **Backlog 999.3** — Sync awesome-design-md to upstream 70+ entries (Revolut, Coinbase, BMW, Tesla, Airbnb, Shopify…) + `pnpm refresh:design-md` script
- [ ] **`knowledge-base` plugin Zod validation** — `src/lib/plugins/registry.ts:154` throws on every plugin load (pre-existing log noise)
- [ ] **ESLint rule for `import 'server-only'` in worker import chain** — second recurrence; lint-time guard would prevent next one
- [ ] **GSD agent worktree GC** — 10+ stale locked worktrees in `.claude/worktrees/` from prior sessions
- [ ] **Sidebar output white block regression watch** — has regressed twice
- [ ] **Optimize `public/logo.png`** — 713 KB; resize to 256×256 or add 32×32 variant
- [ ] **Vercel Pro plan** — unlocks sub-daily cron for reaper
- [ ] **v1.6: multi-dim vector support** — parameterize Drizzle `vector()` custom type, token-aware chunking via tiktoken
