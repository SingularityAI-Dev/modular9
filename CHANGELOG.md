# Changelog

> Rolling log of last 20 notable changes. Full history in git.

## [Unreleased] — Phase 25 (v1.5)

### Added
- **Migration 0007** — `knowledge_chunks.embedding` `vector(1536)` → `vector(1024)` via DELETE+DROP+ADD (pgvector cross-dim cast unsupported); applied to Neon dev + prod
- **`knowledge_bases.documentCount` + `lastIngestedAt`** — counter columns via same migration 0007
- **`embed(texts, userId)` + `embedQuery(text, userId)`** — new embedder API that resolves NVIDIA credentials internally and throws `MissingCredentialError` on missing key
- **`ingestDocument({kbId, userId, sourceRef, buffer, mimeType})`** — transactional composer in `src/lib/knowledge-base/ingest.ts`; first `db.transaction` call site in codebase
- **`extract/{pdf,docx,markdown,text,index,errors}.ts`** — Buffer→string extractors with `DocumentExtractionError` (`pdf-parse@^2`, `mammoth@^1.12`)
- **IDOR guard** — `ingestDocument` verifies `kbId` ownership by `userId` inside the transaction (T-25-03 mitigation)
- **KB test suite** — 31 tests under `src/__tests__/knowledge-base/` covering embed, chunk, 4 extractors, and ingest
- **10 real fixtures** — `tests/fixtures/kb/{plain,unicode,empty,corrupt}.{pdf,docx}` + `plain.{md,txt}`, 64KB total

### Changed
- **429 retry policy** — 3 attempts, 1s/2s/4s exponential backoff, then throw (was: swallow + return `[]`)
- **`retriever.ts`** — now calls `embedQuery(query, userId)`; dropped its own credential lookup
- **`chunker.ts::extractTextFromFile`** — thin shim over new `extractByMime` dispatch (legacy regex-based PDF extractor removed; `chunkText()` unchanged per freeze)

### Fixed
- **Silent credential failure (T-25-01)** — `embed()` now throws instead of returning empty array, so ingest tx rolls back cleanly

## [v1.4] - 2026-04-17

### Added
- **Shared auth helpers** — `resolveAuthenticatedUserId` (dual Bearer+session) and `resolveSessionUserId` (session-only) in `api-key-auth.ts`
- **Error attribution** — `failed_node_id` nullable column on `execution_history` via migration 0006
- **Orphan execution reaper** — `/api/cron/reap-stale` route with daily Vercel cron, `CRON_SECRET` gated, 15-minute staleness threshold
- **`failureReason` column** — nullable text on `execution_history` via migration 0005
- **Settings page auth guard** — redirect to `/auth/signin` for unauthenticated access

### Fixed
- **Auth enforcement on all API routes** — 14 routes migrated to shared helpers; invalid Bearer returns 401
- **StoryForge connector auth** — `render_url` source mismatch fix
- **Sentinel userId fail-closed** — `getSessionUserId()` throws `UnauthenticatedError` in production
- **Prod URL** — corrected `MODULAR9_BASE_URL` to `modular9.vercel.app`
- **Vercel cron** — reaper schedule changed to daily (`0 0 * * *`) for Hobby plan compatibility

## [v1.3] - 2026-04-14

### Added
- `@logic-md/mcp` — 7 tools, 2 resources, stdio + StreamableHTTP transports, path-traversal hardened
- `@modular9/mcp` — 8 HTTP-wrapper tools for Claude Code, dual Bearer+session auth
- API key auth system — `apiKeys` table, SHA-256 hashed, `/api/api-keys` CRUD
- Claude Code plugin — 5 slash commands, natural-language skill
