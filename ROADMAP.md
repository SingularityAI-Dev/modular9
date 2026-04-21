# Roadmap

> Last updated: 2026-04-22

## Now (Active)

- [ ] **Nemotron empty-content fix** — approve Fix A (reasoning_content fallback in NVIDIA branch of `llm-gateway.ts`) + Fix B (swap `DEFAULT_NVIDIA_MODEL` from Nemotron to `meta/llama-3.3-70b-instruct`); blocks every default-model agent node
- [ ] **E2E workflow test on modular9.vercel.app** — run full execution through deployed stack once Nemotron fix lands
- [ ] **Phase 25 close-out** — approve 2 deferred UAT items (live NIM smoke + live-DB ingest E2E), scoped to Phase 26/27

## Next

- [ ] **Phase 26: Worker** — BullMQ `kb-ingest` queue wires `ingestDocument()` behind a worker job
- [ ] **Phase 27: HTTP route** — rewrite `/api/knowledge-base/ingest/route.ts` to call `ingestDocument()` directly; delete `embedTexts` + `extractTextFromFile` shims
- [ ] **Phase 28** — Canvas Integration + Settings UI
- [ ] **Phase 29** — Template + Hardening + Launch (v1.5 closure)
- [ ] **Phase 30: `@logic-md/mcp` npm publish** — parallel track, non-blocking

## Later

- [ ] **Apply code-review WR-01..03** — length assertion, AbortController timeout, dimension check on returned vectors
- [ ] **Delete orphaned Render env vars** — `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `STORYFORGE_API_KEY`
- [ ] **Optimize `public/logo.png`** — currently 713KB; resize to 256×256 or add 32×32 variant for faster first-load
- [ ] **Remove duplicate `assets/favicon.png`** — superseded by `public/logo.png`
- [ ] **Upgrade Vercel CLI** — 50.41.0 → 51.8.0
- [ ] **Vercel Pro plan** — unlocks sub-daily cron for reaper
- [ ] **v1.6: multi-dim vector support** — parameterize Drizzle `vector()` custom type, token-aware chunking via tiktoken
- [ ] **Sidebar output white block** — monitor for regression (has regressed twice)
