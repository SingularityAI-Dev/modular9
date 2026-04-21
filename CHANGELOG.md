# Changelog

> Rolling log of last 20 notable changes. Full history in git.

## [Unreleased] — v1.5 (Phases 25, 25.1 shipped)

### Added
- **Modular9 logo** — sidebar shows logo in both collapsed/expanded states (replaces "V" placeholder); same image wired as browser-tab favicon via Next metadata.icons (`8afdf74`)
- **Phase 25.1 Redis burn hotfix** — replaced 2s cancel polling with Redis pub/sub; tuned BullMQ idle-polling knobs; reconnect hardening on `createRedisClient()` and `getRedisConnectionConfig()`; heartbeat 30s→60s; dev-only Redis command counter; regression test + `KNOWN-BURN-SOURCES.md`
- **Migration 0007** — `knowledge_chunks.embedding` `vector(1536)` → `vector(1024)` via DELETE+DROP+ADD; adds `documentCount` + `lastIngestedAt` on `knowledge_bases` (Neon dev + prod)
- **`embed(texts, userId)` + `embedQuery(text, userId)`** — embedder resolves NVIDIA credentials internally, throws `MissingCredentialError`, 429 retry 1s/2s/4s × 3
- **`ingestDocument()`** — transactional composer in `src/lib/knowledge-base/ingest.ts`; first `db.transaction` call site in codebase; IDOR guard inside tx
- **KB extractors** — `extract/{pdf,docx,markdown,text,index,errors}.ts` via `pdf-parse@^2` + `mammoth@^1.12` with typed `DocumentExtractionError`
- **KB test suite** — 31 tests under `src/__tests__/knowledge-base/`; 10 real fixtures (64KB) covering plain/unicode/empty/corrupt

### Fixed
- **Look-ahead filter masking upstream failures** — empty/whitespace `upstreamOutput` now short-circuits to passthrough with `warning: "upstream-empty"` event instead of sending empty user message to filter LLM and getting templated error back (`54cd456`)
- **`filterEnabled` half-honored** — schema loading in worker + inline-executor now gated on `edgeData?.filterEnabled`, so disabled edges truly pass raw (zero LLM cost); agent-builder prompts demoted filters to opt-in (`54cd456`)
- **Login page cruft** — removed "Skip to Dashboard" bypass button (auth works, escape hatch no longer needed) (`515bc15`)
- **Worker pub/sub client boot** — `createRedisClient()` no longer sets `enableOfflineQueue: false`; publishes buffer during transient reconnects (BullMQ keeps `false` for fast error surfacing) (`bcbd160`)
- **Worker `server-only` throw at load** — removed `import "server-only"` from 7 files under `src/lib/knowledge-base/`; uninstalled `server-only` dep (`2454980`)
- **Render build command** — switched from `npm ci` on stale `package-lock.json` to corepack-activated `pnpm install --frozen-lockfile`; deleted `package-lock.json`; pinned `packageManager: pnpm@10.33.0` (`1c503b3`, `184640e`, `0192691`)
- **Next.js typecheck scope** — excluded `scripts/` and `packages/` so workspace-member TS files don't break the app build (`80dc8c1`, `d9699dc`)
- **`ajv` dep** — added as direct dep; required by `contract-validator` on Render (`1237d51`)
- **`@types/mdx` dep** — added; resolves MDX component type errors during Next build (`f798cc0`)

## [v1.4] - 2026-04-17

### Added
- **Shared auth helpers** — `resolveAuthenticatedUserId` (dual Bearer+session) and `resolveSessionUserId` (session-only) in `api-key-auth.ts`
- **Orphan execution reaper** — `/api/cron/reap-stale` route with daily Vercel cron, `CRON_SECRET` gated, 15-minute staleness threshold
