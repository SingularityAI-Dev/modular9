# Roadmap

> Last updated: 2026-04-20

## Now (Active)

- [ ] **Phase 25 close-out** — approve 2 deferred UAT items (live NIM smoke + live-DB E2E), both scoped to Phase 26/27
- [ ] **Phase 26: Worker** — BullMQ `kb-ingest` queue, wires `ingestDocument()` behind a worker job

## Next

- [ ] **Phase 27: HTTP route** — rewrite `/api/knowledge-base/ingest/route.ts` to call `ingestDocument()` directly; delete `embedTexts` + `extractTextFromFile` shims
- [ ] **Phase 28** — next v1.5 phase in linear track
- [ ] **Phase 29** — v1.5 milestone closure
- [ ] **Phase 30: `@logic-md/mcp` npm publish** — parallel track, non-blocking

## Later

- [ ] **CONTEXT.md D-14 wording fix** — command says `pnpm test src/lib/knowledge-base` but vitest include only matches `src/__tests__/**/*.test.ts`
- [ ] **Apply code-review WR-01..03** — length assertion, AbortController timeout, dimension check on returned vectors
- [ ] **Delete orphaned Render env vars** — `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `STORYFORGE_API_KEY`
- [ ] **Upgrade Vercel CLI** — 50.41.0 → 51.7.0
- [ ] **Vercel Pro plan** — unlocks sub-daily cron for reaper
- [ ] **v1.6: multi-dim vector support** — parameterize Drizzle `vector()` custom type, token-aware chunking via tiktoken
- [ ] **Sidebar output white block** — monitor for regression (has regressed twice)
