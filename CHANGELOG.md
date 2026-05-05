# Changelog

> Rolling log of last 20 notable changes. Full history in git.

## [Unreleased] — v1.5 in flight (Phase 32.1 closed)

### Added
- **Phase 32.1 — Server-Only DESIGN_MD Strings** — `custom-skills.server.ts` resolves `modifierPrompt` server-side via `assembleSkillModifiers`; client keeps metadata only; 534 KB removed from client bundle (`fb3f01b`, `f208cc2`, `3bdc904`)
- **Phase 32 — Design Systems Skill Pack** — 31 vendored DESIGN.md skills + Stitch AI SDK prompt-authoring skill; picker grouping by category; design-keyword regex for applicability (`91a3f26`, `5daf9b8`, `2703b1e`)
- **Phase 26 plan stack drafted** — CONTEXT/RESEARCH/VALIDATION + 3 wave PLAN.md files for KB ingestion queue + worker handler (`46077e2`, `315864b`, `780bf9d`, `5fe10f7`)
- **Phase 32.1 UAT live evidence** — replaced template excerpts in `32.1-02-UAT.md` with verbatim Linear tokens (Check B) and Stitch 6-rule structural compliance (Check C) (`5aec625`)

### Fixed
- **Stitch connector runtime auth** — phantom `/v1/projects` endpoint replaced with `stitch.googleapis.com/mcp` (JSON-RPC 2.0 over MCP); `X-Goog-Api-Key` header for Stitch keys, `Bearer` for `ya29.*` OAuth tokens; Test Connection and runtime now share auth shape (`1e8f310`)
- **Stitch connector error surfacing** — empty-body 404s no longer produce empty-string error messages; UI no longer renders connector ID as the error text (`c2160c7` superseded by `1e8f310`)
- **Worker `server-only` re-regression** — removed `import 'server-only'` from `custom-skills.server.ts` (Render `tsx` runtime crashed on the throw); same class as `2454980` (`6e8bf8b`)
- **EOL'd NVIDIA model `deepseek-ai/deepseek-r1`** — removed from specialist-node dropdown, settings dropdown, and `saveDefaultModel` allowlist; orphan self-heal in `VALID_MODEL_VALUES` now fires for stale per-node values (`1631471`)
- **Render build/deploy chain** — corepack-activated `pnpm install --frozen-lockfile`, removed `--env-file=.env.local` from `worker:start` (kept in `worker:dev`) (`f4e7b13`, `0192691`)

## [v1.5.0] — 2026-04-22

### Added
- **Phase 25.1 Redis burn hotfix** — replaced 2s cancel polling with Redis pub/sub; tuned BullMQ idle-polling knobs; reconnect hardening on `createRedisClient()` and `getRedisConnectionConfig()`; heartbeat 30s→60s; dev-only Redis command counter; regression test + `KNOWN-BURN-SOURCES.md`
- **Migration 0007** — `knowledge_chunks.embedding` `vector(1536)` → `vector(1024)` via DELETE+DROP+ADD; adds `documentCount` + `lastIngestedAt` on `knowledge_bases`
- **`embed(texts, userId)` + `embedQuery(text, userId)`** — embedder resolves NVIDIA credentials internally, throws `MissingCredentialError`, 429 retry 1s/2s/4s × 3
- **`ingestDocument()`** — transactional composer in `src/lib/knowledge-base/ingest.ts`; first `db.transaction` call site in codebase; IDOR guard inside tx
- **KB extractors** — `extract/{pdf,docx,markdown,text,index,errors}.ts` via `pdf-parse@^2` + `mammoth@^1.12` with typed `DocumentExtractionError`

### Fixed
- **Look-ahead filter masking upstream failures** — empty/whitespace `upstreamOutput` now short-circuits to passthrough with `warning: "upstream-empty"` event (`54cd456`)
- **`filterEnabled` half-honored** — schema loading in worker + inline-executor gated on `edgeData?.filterEnabled` so disabled edges truly pass raw (zero LLM cost) (`54cd456`)

## [v1.4.0] — 2026-04-17

### Added
- **Shared auth helpers** — `resolveAuthenticatedUserId` (dual Bearer+session) and `resolveSessionUserId` (session-only) in `api-key-auth.ts`
- **Orphan execution reaper** — `/api/cron/reap-stale` route with daily Vercel cron, `CRON_SECRET` gated, 15-minute staleness threshold
