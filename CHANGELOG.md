# Changelog

> Rolling log of last 20 notable changes. Full history in git.

## [Unreleased] — Phase 27 closed (UAT PASS), Phase 28 next

### Added
- **Phase 27 closed — REST API + MCP + Slash Command shipped + UAT PASS** — all 6 success criteria verified end-to-end on prod; 11-route surface (`GET/POST/PATCH/DELETE /api/knowledge-bases`, multipart upload with 4MB cap + mime whitelist, Firecrawl URL ingest with SSRF guard, per-doc delete/status/reindex, SSE events stream, auth matrix), `modular9_list_knowledge_bases`/`modular9_get_knowledge_base` MCP tools, `/modular9:knowledge-bases` slash command (`6bb5036`)
- **Firecrawl credential UX** — `firecrawl` added to `SUPPORTED_PROVIDERS` whitelist + Settings UI provider list + `testConnection` branch hitting `/v1/team/credit-usage` (`51aeb6c`)
- **SEED-001 planted** — token-aware chunker with HF tokenizer for nv-embedqa-e5-v5; deferred proper fix surfaces on `/gsd:new-milestone` (`8f9e54d`)
- **D-30 post-mortem** added to `27-CONTEXT.md` — pattern across 3 UAT-caught bugs: isolation-mocked unit tests passed, cross-module schema-write contracts went unverified; v1.5 backlog: thin integration test layer for KB pipeline

### Fixed
- **URL ingest source_type taxonomy** — `enqueueIngest` accepts explicit `sourceType` override; URL ingest passes `'url'` (was MIME-derived `'md'` so reindex rejected every URL doc); `body.sourceRef` user-label dropped (was overwriting the actual URL needed for reindex re-fetch); 2 contract-pin tests added (`bf2a21d`)
- **Chunker char budget for dense markdown** — `CHUNK_SIZE_CHARS` 2048→1400, `OVERLAP_CHARS` 200→140 (markdown w/ code/URLs tokenizes denser than 4 chars/token, hit nv-embedqa 512-token ceiling); embed-side truncation guard at 1800 chars; 2 regression tests (`0b2bc3e`)
- **D-07 auth-helper miss** (mid-UAT pre-close) — Phase 27 KB API routes shipped with `resolveSessionUserId` (session-only) which silently rejected Bearer tokens; replaced across 8 routes with `resolveAuthenticatedUserId` + structural regression guard in `auth-matrix.test.ts` (`783f588`)

## [v1.5.0] — 2026-04-22

### Added
- **Phase 26 — Document Ingestion Queue + Worker Handler** — migration 0009 (`kb_documents` table), Render worker handler with idempotent retry, enqueue API; UAT 4/4 PASS against deployed env
- **Phase 25.1 Redis burn hotfix** — replaced 2s cancel polling with Redis pub/sub; tuned BullMQ idle-polling knobs; reconnect hardening; heartbeat 30s→60s; regression test + `KNOWN-BURN-SOURCES.md`
- **Phase 25 — Embedding + Ingestion Engine** — `embed(texts, userId)` + `embedQuery(text, userId)` with NVIDIA credential resolution + 429 retry; `ingestDocument()` transactional composer with IDOR guard inside tx; KB extractors for pdf/docx/markdown/text; migration 0007 `vector(1536)` → `vector(1024)`
- **Phase 33 — Composer Catalog & Skill-Aware DAG** — full `CUSTOM_SKILLS` catalog injected into Composer system prompt; principle-based plugin selection; `activeCustomSkills` schema; D-11 observability log
- **Phase 32 — Design Systems Skill Pack** — 31 vendored DESIGN.md skills + Stitch AI SDK prompt-authoring skill; design-keyword regex applicability
- **Phase 32.1 — Server-Only DESIGN_MD Strings** — 534 KB of design-md/Stitch prose moved out of client bundle

### Fixed
- **Next.js App Router private-folder collision** — `__uat-composer` (silently excluded) → `dev-uat-composer` (`52bdcab`)
- **Stitch connector runtime auth** — phantom `/v1/projects` replaced with `stitch.googleapis.com/mcp` (JSON-RPC 2.0); `X-Goog-Api-Key` for Stitch keys, `Bearer` for `ya29.*` OAuth (`1e8f310`)
- **Worker `server-only` re-regression** — removed `import 'server-only'` from `custom-skills.server.ts` (Render `tsx` runtime crashed on the throw) (`6e8bf8b`)
- **EOL'd NVIDIA `deepseek-ai/deepseek-r1`** — removed from dropdowns + allowlist; orphan self-heal in `VALID_MODEL_VALUES` fires (`1631471`)
- **Look-ahead filter masking upstream failures** — empty/whitespace `upstreamOutput` short-circuits to passthrough with `warning: "upstream-empty"` (`54cd456`)
