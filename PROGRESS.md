# Progress

> Last updated: 2026-05-10

## Current Status

Phase 27 (REST API + MCP + Slash Command) **closed** — UAT PASS, all 6 success criteria verified end-to-end on prod (`https://modular9.vercel.app`). Three cross-module contract bugs were caught and patched mid-UAT before any user could hit them. v1.5 critical path now moves to Phase 28 (Canvas Integration + Settings UI).

## Recently Completed

- **Phase 27 UAT — 6/6 PASS** — full lifecycle, URL ingest+reindex, 11-route 401 sweep, MCP build+slash command wired, 5MB→413 + .exe→415 upload gates, SSE+RPUSH+TTL+per-doc cascade. Evidence in `27-UAT.md`; executive summary in `27-UAT-RESULTS.md` (`6bb5036`)
- **Mid-UAT contract fixes (3)** — Firecrawl credential whitelist + UI row (`51aeb6c`); chunker char budget 2048→1400 + embed-side truncation guard (`0b2bc3e`); URL ingest `source_type='url'` + actual URL stored as `source_ref` (`bf2a21d`)
- **SEED-001 planted** — token-aware chunker with HF tokenizer for nv-embedqa-e5-v5; deferred proper fix surfaces on `/gsd:new-milestone` (`8f9e54d`)
- **D-30 post-mortem** in `27-CONTEXT.md` — pattern across 3 UAT-caught bugs: isolation-mocked unit tests passed, cross-module schema-write contracts went unverified; remediation filed as v1.5 backlog
- **Phase 27 Waves 1–3** (pre-UAT) — full plural `/api/knowledge-bases` surface, migration 0010 cascade FK, MCP tools, slash command, auth matrix regression guard

## In Progress

- (transitioning between phases — none)

## Up Next

- **Phase 28 — Canvas Integration + Settings UI** — KB node first-class on canvas; Settings → Knowledge Bases CRUD; consumes the REST API + SSE built in Phase 27
- Post-UAT housekeeping: Claude Code restart to pick up freshly-built `@modular9/mcp` dist (Test 4b/4c live evidence)

## Blocked

- (none)
