# Changelog

> Rolling log of last 20 notable changes. Full history in git.

## [Unreleased] — Phase 27 in late UAT, Phase 28 next

### Added
- **Phase 27 — REST API + MCP + Slash Command** — full plural `/api/knowledge-bases` surface (CRUD with cascade delete confirm gate, multipart upload with 4MB cap + mime whitelist, Firecrawl URL ingest with SSRF guard, per-document delete/status/reindex, SSE events stream mirroring executions pattern); 13-route auth matrix; structural regression guard against wrong auth helper; `list-knowledge-bases` + `get-knowledge-base` MCP tools; `/modular9:knowledge-bases` slash command (Wave 1+2+3, waves merged 9/10 plans, UAT in progress)
- **Migration 0010 `chunks_document_fk`** — `knowledge_chunks.document_id` FK to `kb_documents(id)` ON DELETE CASCADE + btree index; `ingestDocument()` accepts optional `documentId`; worker passes it through and uses FK-based retry cleanup instead of metadata string-matching (`9a757f2`, `1afc5d1`)
- **`publishKBProgress` dual-write** — RPUSH alongside PUBLISH with EXPIRE on `kb:<kbId>:events`; SSE endpoint reads via Vercel LRANGE for catch-up + ioredis pub/sub for live tail (`43f2e3a`, `19f53b0`)
- **`pnpm-workspace.yaml`** — replaces deprecated `workspaces` field in `package.json`; eliminates session-long pnpm warning; `.gitignore` extended with `.claude/worktrees/`, `.claude/scheduled_tasks.lock`, `packages/*/dist/` (`fe65441`, `7be1943`)
- **Hidden Google OAuth button** on `/login` — GitHub OAuth + credentials login remain (`2d6ee9f`)

### Fixed
- **CONTEXT D-07 auth-helper miss** — Phase 27 KB API routes shipped with `resolveSessionUserId` (session-cookie-only) which rejected Bearer tokens silently and broke MCP/slash command at deploy time; replaced across 8 route files with `resolveAuthenticatedUserId` (dual auth) and pinned with a structural regression test that walks `src/app/api/knowledge-bases/` and asserts no route imports the wrong helper (`783f588`)

## [v1.5.0] — 2026-04-22

### Added
- **Phase 26 — Document Ingestion Queue + Worker Handler** — migration 0009 (`kb_documents` table), Render worker handler with idempotent retry, enqueue API; UAT 4/4 PASS against deployed env
- **Phase 25.1 Redis burn hotfix** — replaced 2s cancel polling with Redis pub/sub; tuned BullMQ idle-polling knobs; reconnect hardening; heartbeat 30s→60s; regression test + `KNOWN-BURN-SOURCES.md`
- **Phase 25 — Embedding + Ingestion Engine** — `embed(texts, userId)` + `embedQuery(text, userId)` with NVIDIA credential resolution + 429 retry 1s/2s/4s × 3; `ingestDocument()` transactional composer with IDOR guard inside tx; KB extractors for pdf/docx/markdown/text; migration 0007 `vector(1536)` → `vector(1024)`
- **Phase 33 — Composer Catalog & Skill-Aware DAG** — full `CUSTOM_SKILLS` catalog injected into Composer system prompt; principle-based plugin selection; `activeCustomSkills` schema; D-11 observability log
- **Phase 32 — Design Systems Skill Pack** — 31 vendored DESIGN.md skills + Stitch AI SDK prompt-authoring skill; design-keyword regex applicability
- **Phase 32.1 — Server-Only DESIGN_MD Strings** — 534 KB of design-md/Stitch prose moved out of client bundle

### Fixed
- **Next.js App Router private-folder collision** — `__uat-composer` (silently excluded) → `dev-uat-composer` (`52bdcab`)
- **Stitch connector runtime auth** — phantom `/v1/projects` replaced with `stitch.googleapis.com/mcp` (JSON-RPC 2.0); `X-Goog-Api-Key` for Stitch keys, `Bearer` for `ya29.*` OAuth (`1e8f310`)
- **Worker `server-only` re-regression** — removed `import 'server-only'` from `custom-skills.server.ts` (Render `tsx` runtime crashed on the throw) (`6e8bf8b`)
- **EOL'd NVIDIA `deepseek-ai/deepseek-r1`** — removed from dropdowns + allowlist; orphan self-heal in `VALID_MODEL_VALUES` fires (`1631471`)
- **Look-ahead filter masking upstream failures** — empty/whitespace `upstreamOutput` short-circuits to passthrough with `warning: "upstream-empty"` (`54cd456`)
