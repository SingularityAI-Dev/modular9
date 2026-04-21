# Roadmap

> Last updated: 2026-04-21

## Now (Active)

- [ ] **Confirm Render worker boots cleanly** after `bcbd160` — watch deploy logs for new Redis host + "Execution worker started"
- [ ] **E2E workflow test on modular9.vercel.app** — once worker is healthy, run an end-to-end execution through the deployed stack
- [ ] **Phase 25 close-out** — approve 2 deferred UAT items (live NIM smoke + live-DB ingest E2E), both scoped to Phase 26/27

## Next

- [ ] **Phase 26: Worker** — BullMQ `kb-ingest` queue wires `ingestDocument()` behind a worker job
- [ ] **Phase 27: HTTP route** — rewrite `/api/knowledge-base/ingest/route.ts` to call `ingestDocument()` directly; delete `embedTexts` + `extractTextFromFile` shims
- [ ] **Phase 28** — Canvas Integration + Settings UI
- [ ] **Phase 29** — Template + Hardening + Launch (v1.5 closure)
- [ ] **Phase 30: `@logic-md/mcp` npm publish** — parallel track, non-blocking

## Later

- [ ] **Apply code-review WR-01..03** — length assertion, AbortController timeout, dimension check on returned vectors
- [ ] **Delete orphaned Render env vars** — `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `STORYFORGE_API_KEY`
- [ ] **Upgrade Vercel CLI** — 50.41.0 → 51.8.0
- [ ] **Vercel Pro plan** — unlocks sub-daily cron for reaper
- [ ] **CONTEXT.md D-14 wording fix** — `pnpm test src/lib/knowledge-base` path doesn't match vitest include
- [ ] **v1.6: multi-dim vector support** — parameterize Drizzle `vector()` custom type, token-aware chunking via tiktoken
- [ ] **Sidebar output white block** — monitor for regression (has regressed twice)
