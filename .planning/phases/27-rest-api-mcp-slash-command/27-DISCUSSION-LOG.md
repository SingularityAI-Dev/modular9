# Phase 27: REST API + MCP + Slash Command - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-07
**Phase:** 27-rest-api-mcp-slash-command
**Mode:** auto (recommended defaults selected for every gray area)
**Areas analyzed:** Route base path, Schema follow-up (chunk→document FK), Multipart upload, URL ingest, SSE pattern, Reindex semantics, MCP tools, Slash command, Cascade delete confirmation, Auth uniformity

---

## Route base path + existing stub migration

| Option | Description | Selected |
|--------|-------------|----------|
| Plural `/api/knowledge-bases` (rewrite singular stubs) | Matches REQUIREMENTS KB-API-01..11 verbatim. Existing `/api/knowledge-base/*` stubs (CRUD + sync ingest) are deleted; functionality re-implemented under plural path with the queue. | ✓ |
| Plural canonical + alias singular | Keep singular as a thin proxy for any existing callers. | |
| Keep singular and update REQUIREMENTS | Avoid file churn. | |

**Auto-selected:** Plural rewrite. **Why:** REQUIREMENTS explicitly say plural, no production callers depend on singular yet (Phase 26 just landed queue plumbing), and the current singular routes use a synchronous embed path that conflicts with the new queue model.

## Chunk → document linkage

| Option | Description | Selected |
|--------|-------------|----------|
| Add `document_id` FK to `knowledge_chunks` | Schema migration `0010_chunks_document_fk.sql`; extend `ingestDocument()` to accept `documentId`; per-doc delete uses cascade. | ✓ |
| Match by `metadata.source` string | Avoids schema change but couples delete to ingest's metadata convention. | |
| Re-architect: chunks owned by documents only | Drop the existing `kb_id` FK on chunks. Bigger blast radius. | |

**Auto-selected:** Add FK column. **Why:** KB-API-08 demands clean per-doc cascade delete; metadata matching is fragile and no caller is depending on the current shape.

## Multipart upload + 4MB cap enforcement

| Option | Description | Selected |
|--------|-------------|----------|
| Native `request.formData()` + Content-Length pre-check + post-parse `file.size` check | Belt-and-suspenders, no extra deps. | ✓ |
| Custom multipart parser with streaming size guard | More precise but adds complexity. | |
| Rely on Vercel platform 4.5MB limit | Lets infrastructure enforce; harder to return a clean 413. | |

**Auto-selected:** Native + dual-check. **Why:** Matches existing `/api/knowledge-base/ingest/route.ts` pattern, returns a clean 413 with explicit message before reading the body when possible.

## SSE pattern for `/api/knowledge-bases/[id]/events`

| Option | Description | Selected |
|--------|-------------|----------|
| Mirror `/api/executions/[runId]/stream` dual-path (Vercel Upstash polling + self-host ioredis subscribe) | Reuses proven pattern. Requires worker-side patch to RPUSH alongside existing PUBLISH. | ✓ |
| Pure ioredis subscribe (no Upstash polling) | Simpler but breaks on Vercel where the route function and worker are different processes that can't share a long-lived TCP subscribe. | |
| Polling-only (no pub/sub) | Always-poll the DB. Simpler but burns Upstash quota. | |

**Auto-selected:** Dual-path mirror. **Why:** Phase 24 SSE work already proved this pattern works on both Vercel and Render. The worker-side RPUSH addition is small (≤10 lines).

## URL ingest (Firecrawl)

| Option | Description | Selected |
|--------|-------------|----------|
| Sync Firecrawl in route, then enqueue with markdown buffer | Reuses `enqueueIngest()` unchanged. v1.5 traffic acceptable. | ✓ |
| Queued Firecrawl: enqueue URL job, worker fetches + ingests | Cleaner separation but expands queue surface. | |
| Direct Firecrawl→DB bypass (no queue) | Inconsistent with file ingest path. | |

**Auto-selected:** Sync fetch + enqueue. **Why:** maxDuration 300s easily covers a single-page scrape; a separate URL-fetch queue is overkill for v1.5.

## Reindex semantics

| Option | Description | Selected |
|--------|-------------|----------|
| URL-only reindex; file source returns 400 with "re-upload required" | Matches KB-API-09 spec exactly. | ✓ |
| Reindex any source by re-running embeddings on stored chunks | Skips re-fetch; doesn't recover stale URL content. | |
| Reindex deletes + re-creates `documentId` (new ID) | Loses SSE continuity. | |

**Auto-selected:** URL-only, preserve `documentId`. **Why:** KB-API-09 wording, plus consumers can keep watching the same `documentId` flip back to `queued`.

## MCP tools

| Option | Description | Selected |
|--------|-------------|----------|
| `modular9_list_knowledge_bases` + `modular9_get_knowledge_base`, `readOnlyHint: true`, call `apiFetch()` | Mirrors existing 8 tools' shape exactly. | ✓ |
| Add a third write-side tool (`create_knowledge_base`) | Out of scope per KB-API-13 (read-only). | |
| Single combined tool with action enum | Diverges from existing pattern. | |

**Auto-selected:** Two read-only tools. **Why:** KB-API-13 explicit + matches existing convention.

## Slash command

| Option | Description | Selected |
|--------|-------------|----------|
| `.claude/commands/modular9/knowledge-bases.md` calling `modular9_list_knowledge_bases` | Mirrors existing list/templates/packs commands. | ✓ |
| Combined `/modular9:knowledge-bases <subcmd>` with create/delete | Out of scope (read-only per KB-API-14). | |

**Auto-selected:** Single read command. **Why:** REQUIREMENTS specifies "lists the caller's knowledge bases" — that's the bar.

## Cascade delete confirmation gate

| Option | Description | Selected |
|--------|-------------|----------|
| Require `?confirm=true` query param at KB level; no confirm at document level | Matches KB-API-05; keeps document delete ergonomic. | ✓ |
| Require confirm at both levels | Friction without a clear gain. | |
| Require body `{ confirm: true }` | Inconsistent with REQUIREMENTS "explicit confirm parameter" phrasing. | |

**Auto-selected:** Query param at KB only. **Why:** Matches the requirement wording and reduces friction for routine doc cleanup.

## Auth uniformity

| Option | Description | Selected |
|--------|-------------|----------|
| `resolveSessionUserId()` everywhere; 401 unauth, 404 unowned (no 403) | Matches Phase 24.1 pattern across all existing API routes. | ✓ |
| Wrap with a per-route middleware | New abstraction not currently used in repo. | |

**Auto-selected:** Direct call per route. **Why:** Matches every existing route in `src/app/api/`.

## Claude's Discretion

- Drizzle migration phrasing for the new FK column.
- SSE keepalive heartbeat interval (match existing executions stream).
- Slash command markdown table formatting nuances.
- Whether to compute `documentCount` via SQL aggregate or use the existing `knowledgeBases.documentCount` cached column.
- Test layout (colocated vs `__tests__`).

## Deferred Ideas

- Streaming >4MB uploads — v1.6.
- Rate limiting + feature flag + templates — Phase 29.
- Settings UI + canvas node — Phase 28.
- BullMQ DLQ — locked out.
- Separate documents listing route — collapsed into KB GET for v1.5.
- MCP write tools — read-only scope at v1.5.
