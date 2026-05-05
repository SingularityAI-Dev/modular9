# Changelog

> Rolling log of last 20 notable changes. Full history in git.

## [Unreleased] — Phase 33 shipped, v1.5 Phase 26 next

### Added
- **Phase 33 — Composer Catalog & Skill-Aware DAG** — full `CUSTOM_SKILLS` catalog (90 skills) injected into Composer system prompt at request time; principle-based plugin-selection heuristics; `activeCustomSkills` field in CompressedNode + NODE STRUCTURES schema; refinement-mode `nodesSummary` surfaces stacked skills; permanent D-11 observability log `[Agent] System prompt: N plugins, N custom skills, N bytes` (`c69d2da`)
- **Phase 33 client-side** — `compressedNodes()` preserves `activeCustomSkills` through round-trip; sanitization defaults to `[]` instead of dropping (`7286423`)
- **Phase 33 UAT** — dev-only bridge route `/api/dev-uat-composer` (production returns 404), driver script, 4 captured prompts with verbatim AgentResponse JSON, UAT-RESULTS.md with per-prompt PASS/FAIL evidence (`5180784`, `b2b89df`, `84c0d12`)
- **Backlog items 999.1 / 999.2 / 999.3** — Composer escalation hint on conversational replies, "AI response formatting error." prefix cleanup, awesome-design-md upstream sync to 70+ entries (`c3de0ab`, `d85fe65`, `0be2e12`)
- **Phase 32.1 UAT live evidence** — replaced template excerpts in `32.1-02-UAT.md` with verbatim Linear tokens (Check B) and Stitch 6-rule structural compliance (Check C) (`5aec625`)
- **Phase 26 plan stack drafted** — CONTEXT/RESEARCH/VALIDATION + 3 wave PLAN.md files for KB ingestion queue + worker handler (`46077e2`, `315864b`, `780bf9d`, `5fe10f7`)

### Fixed
- **Next.js App Router private-folder collision** — `src/app/api/__uat-composer/` was silently excluded from routing (`_`-prefix convention); renamed to `src/app/api/dev-uat-composer/` (`52bdcab`)
- **UAT driver cookie name doc** — corrected example to `authjs.session-token` (Auth.js v5 default); previous `next-auth.session-token` (v4) misled re-runs through guest fallback (`c9c84f0`)
- **Stitch connector runtime auth** — phantom `/v1/projects` endpoint replaced with `stitch.googleapis.com/mcp` (JSON-RPC 2.0 over MCP); `X-Goog-Api-Key` for Stitch keys, `Bearer` for `ya29.*` OAuth tokens (`1e8f310`)
- **Worker `server-only` re-regression** — removed `import 'server-only'` from `custom-skills.server.ts` (Render `tsx` runtime crashed on the throw); same class as `2454980` (`6e8bf8b`)
- **EOL'd NVIDIA model `deepseek-ai/deepseek-r1`** — removed from specialist-node dropdown, settings dropdown, and `saveDefaultModel` allowlist; orphan self-heal in `VALID_MODEL_VALUES` now fires (`1631471`)

## [v1.5.0] — 2026-04-22

### Added
- **Phase 25.1 Redis burn hotfix** — replaced 2s cancel polling with Redis pub/sub; tuned BullMQ idle-polling knobs; reconnect hardening; heartbeat 30s→60s; regression test + `KNOWN-BURN-SOURCES.md`
- **Migration 0007** — `knowledge_chunks.embedding` `vector(1536)` → `vector(1024)`; adds `documentCount` + `lastIngestedAt` on `knowledge_bases`
- **`embed(texts, userId)` + `embedQuery(text, userId)`** — embedder resolves NVIDIA credentials internally, 429 retry 1s/2s/4s × 3
- **`ingestDocument()`** — transactional composer in `src/lib/knowledge-base/ingest.ts`; first `db.transaction` call site; IDOR guard inside tx
- **KB extractors** — `extract/{pdf,docx,markdown,text,index,errors}.ts` via `pdf-parse@^2` + `mammoth@^1.12`

### Fixed
- **Look-ahead filter masking upstream failures** — empty/whitespace `upstreamOutput` now short-circuits to passthrough with `warning: "upstream-empty"` (`54cd456`)
- **`filterEnabled` half-honored** — schema loading in worker + inline-executor gated on `edgeData?.filterEnabled` (`54cd456`)
