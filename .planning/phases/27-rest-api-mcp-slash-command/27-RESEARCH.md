# Phase 27: REST API + MCP + Slash Command - Research

**Researched:** 2026-05-07
**Domain:** Next.js 15 REST API + multipart upload + SSE + MCP server + Drizzle migration
**Confidence:** HIGH (every recommendation grounded in an existing in-repo file)

## Summary

Phase 27 is almost entirely **assembly work over existing patterns** — Phase 24.1 shipped the auth helper, Phase 25 shipped the ingest engine, Phase 26 shipped the queue + worker + KBProgressEvent contract, and the executions SSE route is a known-good template that maps 1:1 onto KB events. The only genuinely novel work is (a) `0010_chunks_document_fk.sql` to add `knowledge_chunks.document_id` for cascade-on-doc-delete, (b) extending `ingestDocument()` and the worker handler to thread `documentId` through chunk inserts, and (c) the worker-side RPUSH-alongside-PUBLISH patch so the Vercel SSE polling path has a list to LRANGE.

Verified non-trivial gaps the planner must address explicitly:

1. **`knowledge_bases.documentCount` is incremented but never decremented** — `ingestDocument()` does `documentCount + 1` (verified `src/lib/knowledge-base/ingest.ts:80`), but no code path decrements it. Phase 27 per-doc DELETE and KB DELETE either need a counter decrement or the planner must accept counter drift. KB-API-01 returns counts in the list response, so this matters.
2. **The kb-ingest worker only PUBLISHes — no RPUSH yet** (verified `src/workers/execution.worker.ts:951` is publish-only; the executions worker at L271 does both). The Vercel SSE path is dead until the worker-side patch lands in this phase.
3. **`MAX_INGEST_BUFFER_BYTES = 700_000`** (verified `src/types/kb-ingest.ts:67`) — the queue rejects >700KB, but the route is allowed to accept up to 4MB per CONTEXT D-09. This is an inconsistency the route must surface clearly: a user-facing 413 must fire BEFORE `enqueueIngest()` re-rejects with the queue's internal Upstash message. The 4MB-cap message in D-09 is correct; ALSO add a defensive check at the route to fail fast if buffer.length > MAX_INGEST_BUFFER_BYTES with a separate 413 message clarifying queue transport limit.
4. **`0010_chunks_document_fk.sql`** is a nullable-add-column-with-FK on a NEAR-EMPTY table. ALTER ADD COLUMN is fine (verified Phase 26 migration uses ALTER ADD CONSTRAINT pattern at L14-16). Existing rows get NULL, which is acceptable per CONTEXT D-04.

**Primary recommendation:** Treat `/api/executions/[runId]/stream/route.ts` as the verbatim template for `/api/knowledge-bases/[id]/events/route.ts` — same dual-path detection, same `EVENT_LIST_KEY` shape (`kb:{kbId}:events`), same poll cadence (500ms), same 10-minute timeout, same `Last-Event-ID` mechanics. Do not reinvent.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Route base path + migration of existing stubs**
- **D-01:** Canonical base path is **plural** `/api/knowledge-bases`. Existing singular `/api/knowledge-base/*` routes (`route.ts`, `[id]/route.ts`, `ingest/route.ts`) are **rewritten** under the plural path; old singular files are deleted in this phase.
- **D-02:** Final route layout under `src/app/api/knowledge-bases/`:
  - `route.ts` — `GET` (list with `documentCount` + `chunkCount`) + `POST` (create)
  - `[id]/route.ts` — `GET` (KB + embedded `documents[]` ordered `created_at DESC`) + `PATCH` (rename / description) + `DELETE` (requires `?confirm=true`)
  - `[id]/documents/route.ts` — `POST` multipart upload (≤4MB, mime whitelist) → `enqueueIngest()` → `{ documentId, status: "queued" }`
  - `[id]/documents/url/route.ts` — `POST` `{ url }` → Firecrawl fetch → `enqueueIngest()` with markdown buffer
  - `[id]/documents/[docId]/route.ts` — `DELETE` (cascades chunks via new FK)
  - `[id]/documents/[docId]/status/route.ts` — `GET` `{ status, chunkCount, errorMessage, indexedAt }`
  - `[id]/documents/[docId]/reindex/route.ts` — `POST` (URL only; file source returns 400 with "re-upload required")
  - `[id]/events/route.ts` — `GET` SSE stream proxying `kb:<kbId>:progress`
- **D-03:** Every route file declares `export const runtime = "nodejs"` and `export const dynamic = "force-dynamic"`. SSE route also sets `maxDuration = 300`.

**Chunk → document linkage (NEW schema work)**
- **D-04:** `knowledge_chunks` gets new column `document_id uuid REFERENCES kb_documents(id) ON DELETE CASCADE`. **Nullable** for backwards compatibility. New migration: `0010_chunks_document_fk.sql`.
- **D-05:** `ingestDocument()` signature extended to accept optional `documentId: string`. When provided, every inserted chunk row carries `document_id = documentId`. Phase 26's worker is updated to pass `documentId` from the job payload. **Only sanctioned modification to the Phase 25 engine in this phase.**
- **D-06:** Per-document delete uses the new FK cascade — `DELETE FROM kb_documents WHERE id = $1` removes chunks via cascade. No metadata-string matching.

**Auth + sentinel rejection**
- **D-07:** All routes use `resolveSessionUserId()` from `src/lib/api-key-auth.ts`. Returns 401 with `{ error: "Unauthorized" }`; sentinel userId rejected inside helper.
- **D-08:** IDOR check on every `[id]` and `[docId]` operation: `WHERE kb.user_id = $userId` (and document `user_id = $userId`). 404 if not found OR not owned — never leak existence via 403 vs 404 distinction.

**Multipart upload (KB-API-06)**
- **D-09:** Use Next.js native `request.formData()` (Node runtime). Reject before reading body if `Content-Length` > `4 * 1024 * 1024` with **413 Payload Too Large** + `"File exceeds 4MB upload limit (Vercel Hobby cap)"`. Belt-and-suspenders: also check `file.size` after `formData()` parse.
- **D-10:** Mime-type whitelist (415 otherwise): `application/pdf`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `text/markdown`, `text/plain`. Detect from `file.type`; fallback to extension on `file.name`.
- **D-11:** Form field names: `file` (required) + `sourceRef` (optional, defaults to `file.name`). Buffer base64-encoded inside `enqueueIngest()`.

**URL ingest (KB-API-07)**
- **D-12:** `POST /api/knowledge-bases/[id]/documents/url` accepts `{ url: string, sourceRef?: string }`. Server-side flow: resolve user's Firecrawl credential → call Firecrawl `/scrape` with format=markdown → convert to UTF-8 Buffer → call `enqueueIngest({ ..., mimeType: "text/markdown", sourceType: "url" })` → return `{ documentId, status: "queued" }`.
- **D-13:** Firecrawl call is **synchronous** in the route. Vercel maxDuration 300s covers single-page scrape.
- **D-14:** If Firecrawl returns no content or errors, route returns 502 with upstream error message; no `kb_documents` row created.

**Reindex (KB-API-09)**
- **D-15:** Reindex flow: URL source → re-fetch + delete existing chunks for `documentId` + set status `queued` + null counters + re-enqueue same `documentId`. File source → 400 `{ error: "Reindex requires re-upload for file sources" }`.
- **D-16:** Reindex preserves `documentId` so SSE consumers see the same `documentId` flip back through statuses.

**KB delete cascade (KB-API-05)**
- **D-17:** `DELETE /api/knowledge-bases/[id]?confirm=true` required; without `confirm=true` return 400 `{ error: "Pass ?confirm=true to confirm cascade delete" }`. Cascade chain: KB → kb_documents → knowledge_chunks (existing FK on kb_id + new FK on document_id).
- **D-18:** Document delete does NOT require confirm.

**SSE endpoint (KB-API-11)**
- **D-19:** `GET /api/knowledge-bases/[id]/events` mirrors `/api/executions/[runId]/stream` dual-path: Vercel polls Upstash List `kb:<kbId>:events` via LRANGE every 500ms; self-host uses ioredis SUBSCRIBE on `kb:<kbId>:progress`.
- **D-20:** **Worker-side patch** (this phase): wherever Phase 26 publishes a `KBProgressEvent`, ALSO `RPUSH` JSON to `kb:<kbId>:events` with `EXPIRE 600`. Small additive change to `src/workers/execution.worker.ts`.
- **D-21:** SSE message format: standard `data: <json>\n\n`. Event ID via list LPOS (Vercel) or in-process counter (self-host). Client may resume via `Last-Event-ID` header or `?lastEventId=N`.
- **D-22:** Stream auto-closes after terminal event (`indexed`/`failed`) and at 10-minute safety timeout. IDOR check on KB ownership before subscribing.

**Status endpoint (KB-API-10)**
- **D-23:** Returns `{ documentId, status, chunkCount, errorMessage, indexedAt, createdAt }` from `kb_documents` row. 404 if not owned.

**MCP tools (KB-API-13)**
- **D-24:** `packages/modular9-mcp/src/tools/list-knowledge-bases.ts` (no input) + `get-knowledge-base.ts` (input `{ id: z.string().uuid() }`). Both `readOnlyHint: true`. Tool names: `modular9_list_knowledge_bases`, `modular9_get_knowledge_base`.
- **D-25:** Wire into `tools/index.ts` next to existing 8 tools.
- **D-26:** Auth via existing `apiFetch` (already attaches `MODULAR9_API_KEY`).

**Slash command (KB-API-14)**
- **D-27:** Add `.claude/commands/modular9/knowledge-bases.md`. Resolves to `/modular9:knowledge-bases`. Calls `modular9_list_knowledge_bases`. Renders markdown table: Name, ID, Documents, Updated. Empty-state suggests "Create one at Settings → Knowledge Bases (coming in Phase 28) or via `POST /api/knowledge-bases`". Auth-failure copy identical to existing slash commands.

**Error responses (uniform shape)**
- **D-28:** `{ error: string }` JSON on non-2xx. Status codes: 400 (bad input), 401 (unauth), 404 (not found OR not owned), 413 (oversize upload), 415 (mime not whitelisted), 500 (server error), 502 (Firecrawl/upstream).
- **D-29:** Server logging: `console.error("[api/knowledge-bases/...] <op> error:", err)`.

### Claude's Discretion

- Exact Drizzle/SQL phrasing for `0010_chunks_document_fk.sql` (ALTER ADD COLUMN with default-null is fine — table effectively empty).
- SSE keepalive interval (15s vs 30s heartbeat lines) — match `/api/executions/[runId]/stream` (currently sends `connected` event but no recurring heartbeat — see open question).
- Whether to compute `documentCount` in `GET /api/knowledge-bases` via SQL aggregate or read existing `knowledgeBases.documentCount` column. **Recommendation: SQL aggregate** because of the decrement gap (see Pitfall 2 below).
- Whether to expose separate `GET /api/knowledge-bases/[id]/documents` route — recommend NOT for v1.5.
- Test layout: `src/__tests__/...` (matches existing convention — verified `src/__tests__/queue/kb-ingest.test.ts`).
- Slash-command markdown table column ordering.

### Deferred Ideas (OUT OF SCOPE)

- Streaming uploads >4MB / chunked direct-to-blob — v1.6.
- Rate limiting (20 uploads/hr, 100 ingests/day) — Phase 29.
- Templates referencing the KB node — Phase 29.
- Settings UI / canvas KB node — Phase 28.
- `ENABLE_KNOWLEDGE_BASE` feature flag at API layer — Phase 29.
- BullMQ DLQ — locked out by Phase 26.
- Separate `/api/knowledge-bases/[id]/documents` listing route — collapsed into `[id]` GET.
- MCP write tools — read-only is v1.5 scope.
- Alternative Firecrawl-async / queued-URL ingest — synchronous fetch is fine at v1.5 traffic.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| KB-API-01 | `GET /api/knowledge-bases` returns KBs with `documentCount` and `chunkCount` | Existing schema columns + recommend SQL aggregate to avoid drift (Pitfall 2). Pattern: `db.select({ ... }).from(kbs).leftJoin(kbDocuments).groupBy(kbs.id)` OR a subquery COUNT |
| KB-API-02 | `POST /api/knowledge-bases` with `{name, description?}` | Trivial — see existing singular `route.ts:36-65` for pattern (drop `workflowId` field) |
| KB-API-03 | `GET /api/knowledge-bases/[id]` returns KB + document list | Single query: `db.query.knowledgeBases.findFirst({ where: ..., with: { documents: { orderBy: desc(createdAt) } } })` — needs Drizzle relation declared |
| KB-API-04 | `PATCH /api/knowledge-bases/[id]` rename / update description | Standard `db.update().set().where()` with IDOR clause |
| KB-API-05 | `DELETE /api/knowledge-bases/[id]?confirm=true` cascade | FK CASCADE chain already exists: knowledge_bases → kb_documents (Phase 26) → knowledge_chunks (Phase 27 new FK on document_id). Verified migration 0009 line 15 |
| KB-API-06 | `POST /api/knowledge-bases/[id]/documents` multipart upload (4MB cap, mime whitelist) → enqueue | Pattern: `request.formData()` + `Content-Length` pre-check + `enqueueIngest()` (verified at `src/lib/queue/kb-ingest.ts:132`) |
| KB-API-07 | `POST /api/knowledge-bases/[id]/documents/url` Firecrawl scrape → enqueue | Firecrawl shape verified at `src/lib/execution/connector-executor.ts:2746-2766`: `POST https://api.firecrawl.dev/v1/scrape` with `{ url, formats: ['markdown', 'html'] }` and `Authorization: Bearer ${apiKey}` |
| KB-API-08 | `DELETE /api/knowledge-bases/[id]/documents/[docId]` cascade chunks | Requires new FK from migration 0010. Single `db.delete(kbDocuments).where(eq(id))` cascades chunks |
| KB-API-09 | `POST /api/knowledge-bases/[id]/documents/[docId]/reindex` URL-only | Read source_type from kb_documents row; if 'url' refetch+enqueue, else 400 |
| KB-API-10 | `GET /api/knowledge-bases/[id]/documents/[docId]/status` poll | Trivial SELECT against kb_documents with IDOR clause |
| KB-API-11 | `GET /api/knowledge-bases/[id]/events` SSE | Verbatim mirror of `/api/executions/[runId]/stream/route.ts` with `kb:{kbId}:events` list key + `kb:{kbId}:progress` channel + KB ownership IDOR |
| KB-API-12 | All routes use `resolveSessionUserId()`, 401 for unauth, sentinel rejected | Verified `src/lib/api-key-auth.ts:123-144` already implements this. Just call it. |
| KB-API-13 | MCP `list_knowledge_bases` + `get_knowledge_base` tools | Pattern verified at `packages/modular9-mcp/src/tools/list-plugins.ts` (no-input) + `get-workflow.ts` (id input). Tool names per CONTEXT D-25. |
| KB-API-14 | `/modular9:knowledge-bases` slash command | Pattern verified at `.claude/commands/modular9/list.md`. Calls MCP tool from KB-API-13. |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- **Commit + push after every code change** (no waiting). Exception: mid-implementation work or explicit "don't commit yet".
- **Diagnose before fixing** — present analysis, wait for confirmation before coding fixes (less relevant for greenfield phase work, but applies if a Phase 26 worker bug surfaces during this phase).
- **NEVER declare PASS based on green unit tests alone.** Phase 27's success criterion #1 is an end-to-end curl-against-deployed-app lifecycle. UAT MUST run real curl + observe `kb_documents.status` transitions in Neon prod + watch redis-cli output.
- **GSD slash commands use colon form**: `/gsd:plan-phase`, never `/gsd-plan-phase`.
- **NEVER hardcode LLM model strings** — N/A for this phase (no LLM calls outside Firecrawl scrape).
- **Error normalizer classifies by HTTP status, not response text** — applies to Phase 27 if surfacing Firecrawl errors; map upstream status codes to 502 + clear message rather than pattern-matching the body.
- **Multi-parent fan-in: filteredInputs MUST key by edge id** — N/A for this phase.

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Next.js (App Router route handlers) | 16.1.6 | All API routes | Already the project's framework; `request.formData()` + `Response` (SSE) work natively in Node runtime [VERIFIED: package.json] |
| drizzle-orm | (existing) | DB queries + new migration | Project's ORM — every existing API route uses it [VERIFIED: src/lib/db/schema.ts] |
| ioredis | (existing) | Self-host SSE pub/sub | Used by `/api/executions/[runId]/stream/route.ts:258` [VERIFIED] |
| @upstash/redis | (existing) | Vercel SSE polling | Used by `/api/executions/[runId]/stream/route.ts:173` [VERIFIED] |
| zod | (existing) | MCP tool input schema | Used by `packages/modular9-mcp/src/tools/get-workflow.ts:11` [VERIFIED] |
| @modelcontextprotocol/sdk | (existing) | MCP tool registration | Used by all existing tools [VERIFIED] |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| node:crypto | builtin | Hash comparisons | Already used by api-key-auth (not directly needed in this phase) |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `request.formData()` | `formidable` / `busboy` | Native is sufficient at 4MB cap; adding a multipart lib is unnecessary complexity |
| LRANGE polling | WebSocket | SSE already proven on executions endpoint; matches dual-path Vercel/self-host requirement |
| Embedding documents in `[id]` GET | Separate `/documents` route | CONTEXT D-recommends collapse for v1.5 |

**Installation:** No new dependencies required. All needed libraries are already in `package.json`.

**Version verification:** Next.js 16.1.6 [VERIFIED: package.json grep]. Existing app deploys against this — no version research needed.

## Architecture Patterns

### Recommended Project Structure

```
src/app/api/knowledge-bases/                    # NEW — plural canonical path
├── route.ts                                    # GET list, POST create
├── [id]/
│   ├── route.ts                                # GET (with documents), PATCH, DELETE?confirm=true
│   ├── events/route.ts                         # SSE — mirror executions/[runId]/stream
│   └── documents/
│       ├── route.ts                            # POST multipart upload
│       ├── url/route.ts                        # POST URL ingest (Firecrawl)
│       └── [docId]/
│           ├── route.ts                        # DELETE
│           ├── status/route.ts                 # GET
│           └── reindex/route.ts                # POST (URL-only)
src/app/api/knowledge-base/                     # DELETED in this phase (singular stubs)
src/lib/knowledge-base/ingest.ts                # MODIFIED — add optional documentId param
src/workers/execution.worker.ts                 # MODIFIED — RPUSH alongside PUBLISH; pass documentId to ingestDocument
src/lib/db/schema.ts                            # MODIFIED — add documentId column to knowledgeChunks
drizzle/migrations/0010_chunks_document_fk.sql  # NEW
packages/modular9-mcp/src/tools/
├── list-knowledge-bases.ts                     # NEW
├── get-knowledge-base.ts                       # NEW
└── index.ts                                    # MODIFIED — register both
.claude/commands/modular9/knowledge-bases.md    # NEW
src/__tests__/api/knowledge-bases/              # NEW — colocated tests
```

### Pattern 1: Auth + IDOR check (every route)

**What:** First two lines of every route handler.
**When to use:** Every route file in this phase.

```typescript
// Source: verified in src/app/api/executions/[runId]/stream/route.ts:60-78
export const runtime = "nodejs"
export const dynamic = "force-dynamic"

import { resolveSessionUserId } from "@/lib/api-key-auth"
import { db } from "@/lib/db"
import { knowledgeBases } from "@/lib/db/schema"
import { eq, and } from "drizzle-orm"
import { NextResponse } from "next/server"

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await resolveSessionUserId()
  if ('response' in auth) return auth.response
  const { userId } = auth
  const { id } = await params

  // IDOR — verify ownership BEFORE touching the row
  const kb = await db.query.knowledgeBases.findFirst({
    where: and(eq(knowledgeBases.id, id), eq(knowledgeBases.userId, userId)),
  })
  if (!kb) return NextResponse.json({ error: "Not found" }, { status: 404 })
  // ...
}
```

### Pattern 2: SSE dual-path (mirror executions/stream verbatim)

**What:** Detect Vercel via `process.env.VERCEL`; choose Upstash polling vs ioredis subscribe.
**When to use:** `[id]/events/route.ts` only.

Key lines to copy from `src/app/api/executions/[runId]/stream/route.ts`:
- `isVercelEnvironment()` — L52-54
- Last-Event-ID parsing (header + query) — L84-89
- `buildUpstashPollingStream` — L129 (replace `EVENT_LIST_KEY` with `kb:{kbId}:events`, replace terminal event names with `indexed`/`failed`)
- `buildRedisStream` — L257 (replace channel name from `run:${runId}` to `kb:${kbId}:progress`, replace replay key from `run:${runId}:events` to `kb:${kbId}:events`)
- Response headers — L99-110 (verbatim, no changes)
- 10-minute timeout — `SSE_TIMEOUT_MS` L42

The two specific differences from the executions route:
1. **Channel/list keys:** `kb:${kbId}:progress` (channel) and `kb:${kbId}:events` (list).
2. **Terminal events:** `event.type === 'indexed' || event.type === 'failed'` (instead of `run:complete`/`run:error`/`run:cancelled`).
3. **DB ownership check:** `knowledgeBases` instead of `executionHistory`.

### Pattern 3: Multipart upload with size guard

**What:** Pre-check Content-Length, parse formData, validate mime, hand to enqueueIngest.

```typescript
// Source: pattern derived from src/app/api/knowledge-base/ingest/route.ts (existing) +
// CONTEXT D-09/D-10/D-11 + Vercel docs
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024 // 4_194_304
const MIME_WHITELIST = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/markdown",
  "text/plain",
])
const EXT_FALLBACK: Record<string, string> = {
  ".pdf": "application/pdf",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".md": "text/markdown",
  ".txt": "text/plain",
}

// Pre-check Content-Length (cheaper than parsing body)
const contentLength = Number(request.headers.get("content-length") ?? 0)
if (contentLength > MAX_UPLOAD_BYTES) {
  return NextResponse.json(
    { error: "File exceeds 4MB upload limit (Vercel Hobby cap)" },
    { status: 413 },
  )
}

const form = await request.formData()
const file = form.get("file")
if (!(file instanceof File)) {
  return NextResponse.json({ error: "file field is required" }, { status: 400 })
}
if (file.size > MAX_UPLOAD_BYTES) {
  return NextResponse.json(
    { error: "File exceeds 4MB upload limit (Vercel Hobby cap)" },
    { status: 413 },
  )
}

// Resolve mime: prefer file.type, fall back to extension
let mimeType = file.type
if (!MIME_WHITELIST.has(mimeType)) {
  const ext = file.name.toLowerCase().match(/\.[^.]+$/)?.[0]
  if (ext && EXT_FALLBACK[ext]) mimeType = EXT_FALLBACK[ext]
  else return NextResponse.json(
    { error: "Unsupported file type. Allowed: pdf, docx, md, txt" },
    { status: 415 },
  )
}

const buffer = Buffer.from(await file.arrayBuffer())
const sourceRef = (form.get("sourceRef") as string | null) ?? file.name
const { documentId } = await enqueueIngest({ kbId: id, userId, sourceRef, buffer, mimeType })
return NextResponse.json({ documentId, status: "queued" }, { status: 202 })
```

### Pattern 4: Firecrawl URL scrape

**What:** Resolve user's Firecrawl creds → POST scrape → buffer the markdown → enqueue.

```typescript
// Source: VERIFIED pattern from src/lib/execution/connector-executor.ts:2737-2767
//         + credential-resolution pattern from src/lib/execution/llm-gateway.ts:76-89
import { encryptedCredentials } from "@/lib/db/schema"
import { decryptApiKey } from "@/lib/crypto"

const credential = await db.query.encryptedCredentials.findFirst({
  where: and(
    eq(encryptedCredentials.userId, userId),
    eq(encryptedCredentials.provider, "firecrawl"),
  ),
})
if (!credential) {
  return NextResponse.json(
    { error: "Firecrawl API key not configured. Add it in Settings → Credentials." },
    { status: 400 },
  )
}
const apiKey = decryptApiKey(credential.encryptedKey)

const fcRes = await fetch("https://api.firecrawl.dev/v1/scrape", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ url, formats: ["markdown"] }),
})
if (!fcRes.ok) {
  const body = await fcRes.text().catch(() => "")
  return NextResponse.json(
    { error: `Firecrawl scrape failed (${fcRes.status}): ${body.slice(0, 200)}` },
    { status: 502 },
  )
}
const fcJson = await fcRes.json() as { data?: { markdown?: string } }
const markdown = fcJson?.data?.markdown
if (!markdown) {
  return NextResponse.json(
    { error: "Firecrawl returned no markdown content for this URL" },
    { status: 502 },
  )
}
const buffer = Buffer.from(markdown, "utf-8")
const { documentId } = await enqueueIngest({
  kbId: id, userId,
  sourceRef: sourceRef ?? url,
  buffer,
  mimeType: "text/markdown",
})
```

### Pattern 5: Worker-side RPUSH-alongside-PUBLISH patch

**What:** Phase 26's `publishKBProgress()` only PUBLISHes. Add RPUSH to feed the Vercel SSE polling path.

```typescript
// Source: pattern verified in execution worker at L264-279 (existing dual-write)
// Modify src/workers/execution.worker.ts:948
async function publishKBProgress(kbId: string, event: KBProgressEvent): Promise<void> {
  const pub = createRedisClient()
  try {
    const channel = kbProgressChannel(kbId)              // "kb:<kbId>:progress"
    const listKey = `kb:${kbId}:events`                  // NEW for SSE polling
    const serialized = JSON.stringify(event)
    await pub.publish(channel, serialized)               // existing
    try {
      await pub.rpush(listKey, serialized)               // NEW
      await pub.expire(listKey, 600)                     // 10-minute TTL per CONTEXT D-20
    } catch (listErr) {
      console.error(`[kb-worker] RPUSH events list failed for kb=${kbId}:`, listErr)
      // Non-fatal — pub/sub still works for self-host path
    }
  } catch (err) {
    console.error(`[kb-worker] publishKBProgress failed for kb=${kbId}:`, err)
  } finally {
    try { await pub.quit() } catch { pub.disconnect() }
  }
}
```

**Note on event IDs:** The executions worker (L266) maintains a per-run monotonic `_eventId` injected into events. For KB events, the worker hits `publishKBProgress` exactly 4 times per document lifecycle (queued/processing/indexed or queued/processing/failed). A simpler approach: use the LRANGE list index as the event ID on the SSE consumer side (Upstash) and an in-process counter on the self-host side. This matches the executions stream behavior. Alternatively, the worker can inject `_eventId` here using a per-document or per-KB counter — recommendation: **let the SSE route assign IDs from list position** (matches executions LRANGE pattern at stream/route.ts L196-213), no worker change needed beyond RPUSH.

### Pattern 6: ingestDocument() signature extension

**What:** Add optional `documentId` to threading chunks back to the parent doc.

```typescript
// Source: src/lib/knowledge-base/ingest.ts (extend, do NOT rewrite)
export interface IngestParams {
  kbId: string
  userId: string
  sourceRef: string
  buffer: Buffer
  mimeType: string
  documentId?: string                              // NEW — optional for backwards compat
}

// Inside the transaction — modify the chunks insert:
await tx.insert(knowledgeChunks).values(
  chunks.map((content, i) => ({
    knowledgeBaseId: kbId,
    documentId: documentId ?? null,                // NEW — nullable per migration 0010
    content,
    embedding: embeddings[i],
    metadata: { source: sourceRef, chunkIndex: i },
  })),
)
```

Then in `src/workers/execution.worker.ts:1075`:

```typescript
result = await ingestDocument({ kbId, userId, sourceRef, buffer, mimeType, documentId })
```

### Pattern 7: Drizzle migration 0010

**What:** Add nullable column with FK + index.

```sql
-- Source: 0010_chunks_document_fk.sql (NEW)
-- Pattern verified against drizzle/migrations/0009_kb_documents.sql:14-18
ALTER TABLE "knowledge_chunks" ADD COLUMN "document_id" uuid;--> statement-breakpoint
ALTER TABLE "knowledge_chunks" ADD CONSTRAINT "knowledge_chunks_document_id_kb_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."kb_documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "knowledge_chunks_document_id_idx" ON "knowledge_chunks" USING btree ("document_id");
```

Schema update at `src/lib/db/schema.ts:179`:

```typescript
export const knowledgeChunks = pgTable(
  "knowledge_chunks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    knowledgeBaseId: uuid("knowledge_base_id").notNull()
      .references(() => knowledgeBases.id, { onDelete: "cascade" }),
    documentId: uuid("document_id")  // NEW — nullable
      .references(() => kbDocuments.id, { onDelete: "cascade" }),
    content: text("content").notNull(),
    embedding: vector("embedding").notNull(),
    metadata: jsonb("metadata").$type<...>(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => ({
    kbIdIdx: index("knowledge_chunks_kb_id_idx").on(table.knowledgeBaseId),
    documentIdIdx: index("knowledge_chunks_document_id_idx").on(table.documentId),  // NEW
  })
)
```

**Migration journal note:** After editing `schema.ts`, run `pnpm drizzle-kit generate` to regenerate the migration. The journal entry must be `idx:10, tag:0010_chunks_document_fk` (verified pattern at `drizzle/migrations/meta/_journal.json`).

### Pattern 8: MCP tool registration

```typescript
// packages/modular9-mcp/src/tools/list-knowledge-bases.ts (NEW)
// Source: verbatim from list-plugins.ts:1-15
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { apiFetch } from './api-client.js'

export function registerListKnowledgeBasesTool(server: McpServer): void {
  server.registerTool(
    'modular9_list_knowledge_bases',
    {
      description: "List all knowledge bases owned by the caller, with documentCount and chunkCount.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => apiFetch('/api/knowledge-bases'),
  )
}
```

```typescript
// packages/modular9-mcp/src/tools/get-knowledge-base.ts (NEW)
// Source: verbatim shape from get-workflow.ts:1-17
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { apiFetch } from './api-client.js'

export function registerGetKnowledgeBaseTool(server: McpServer): void {
  server.registerTool(
    'modular9_get_knowledge_base',
    {
      description: 'Get a knowledge base by ID, including its document list.',
      inputSchema: { id: z.string().uuid().describe('The knowledge base UUID') },
      annotations: { readOnlyHint: true },
    },
    async ({ id }) => apiFetch(`/api/knowledge-bases/${id}`),
  )
}
```

Update `tools/index.ts`:

```typescript
import { registerListKnowledgeBasesTool } from './list-knowledge-bases.js'
import { registerGetKnowledgeBaseTool } from './get-knowledge-base.js'

export function registerAllTools(server: McpServer): void {
  // ...existing 8 tools...
  registerListKnowledgeBasesTool(server)
  registerGetKnowledgeBaseTool(server)
}
```

### Pattern 9: Slash command

```markdown
<!-- .claude/commands/modular9/knowledge-bases.md (NEW) -->
<!-- Source: copied shape from .claude/commands/modular9/list.md -->
# /modular9:knowledge-bases

List all Modular9 knowledge bases for your account.

Steps:
1. Call the `modular9_list_knowledge_bases` MCP tool (no arguments needed)
2. Present the results as a markdown table with columns: **Name**, **ID**, **Documents**, **Updated**
3. Format the Updated column as a relative date (e.g. "2 days ago")
4. If no knowledge bases are found, suggest: "Create one at Settings → Knowledge Bases (coming in Phase 28) or via `POST /api/knowledge-bases`"

If the call fails with an auth error, say: "Your MODULAR9_API_KEY is not configured or invalid. Generate one at Settings > API Keys in your Modular9 dashboard."
```

### Anti-Patterns to Avoid

- **Reinventing the SSE stream.** The executions stream is battle-tested (Phase 11 + Phase 24 hardening); copy it.
- **Distinguishing 403 from 404 on IDOR failures.** CONTEXT D-08 explicitly forbids this — leaks resource existence.
- **Pattern-matching on Firecrawl response body.** Per CLAUDE.md gotcha — classify by HTTP status only.
- **Hand-rolling multipart parsing.** Next.js native `request.formData()` is sufficient at 4MB. Don't import `formidable`.
- **Holding the Postgres tx open across the Firecrawl HTTP call.** The URL ingest route does `Firecrawl scrape → buffer → enqueueIngest` — `enqueueIngest()` opens its own short tx; no long-held connection. Mirror Phase 25's "extract+chunk+embed OUTSIDE tx" rule.
- **Forgetting to pass `documentId` from worker to ingestDocument.** Without this, the cascade delete (KB-API-08) leaves chunks orphaned because `document_id IS NULL`.
- **Using `?confirm=1`** instead of `?confirm=true`. CONTEXT D-17 specifies the literal "true".

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Multipart parsing | Custom boundary parser / formidable | Next.js `request.formData()` (Node runtime) | Native, no deps, supports File API; sufficient ≤4MB |
| Auth + 401 plumbing | New auth helper | `resolveSessionUserId()` from `src/lib/api-key-auth.ts` | Phase 24.1 shipped this; sentinel rejection built in |
| Sentinel rejection | Manual check at every route | `assertNonSentinelUserId()` (called inside resolveSessionUserId) | Already wired |
| Redis client construction | New connection helper | `createRedisClient()` from existing worker | Used by Phase 26 publish |
| BullMQ enqueue + DB row | Custom transaction | `enqueueIngest()` from `src/lib/queue/kb-ingest.ts` | Battle-tested in Phase 26 |
| HTTP error response shape | Custom envelope | `NextResponse.json({ error }, { status })` | Already the codebase convention |
| Drizzle relation traversal | N+1 query | Drizzle `with: { documents: true }` (after declaring the relation) | Single query, ordered |
| SSE event format | Custom protocol | `data: <json>\n\n` lines + `id:` lines | Standard, EventSource handles reconnect |
| Firecrawl HTTP shape | Reverse-engineer | `connector-executor.ts:2737` | Already in production |

**Key insight:** Phase 27 has roughly **two original lines of code** (the `documentId` thread + the `RPUSH alongside PUBLISH` patch). Everything else is wiring known patterns to new URLs. Resist the urge to "improve" anything — match existing patterns line-for-line.

## Runtime State Inventory

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | (1) `knowledge_chunks` rows from Phase 25/26 ingests have `document_id IS NULL` after migration 0010 — they predate the FK. Phase 27 cascade delete won't touch them via FK; they live as orphans tied only by `knowledge_base_id`. (2) `kb_documents` rows from Phase 26 UAT remain — `documentCount` on `knowledge_bases` may already be drifted | (1) Acceptable per CONTEXT D-04 ("nullable for backwards compat"). KB-level cascade still cleans them via `kb_id` FK. Document this in 0010 migration comment. (2) Optional: include a backfill `UPDATE kb_documents SET ... WHERE ...` if needed; recommend skip — Phase 26 ingests were UAT-only. |
| Live service config | None — no external service config (Cloudflare, Tailscale, n8n, Datadog) embeds knowledge-base routing. Vercel deployment auto-routes `/api/knowledge-bases/*` from filesystem. | None |
| OS-registered state | None — no scheduled tasks, no pm2 processes, no systemd units reference knowledge-base routes | None |
| Secrets/env vars | None new — Firecrawl key already stored in `encrypted_credentials` table per existing connector pattern. SSE uses existing `REDIS_URL` and `REDIS_KV_REST_API_URL`/`REDIS_KV_REST_API_TOKEN` env vars. | None |
| Build artifacts | (1) `packages/modular9-mcp/dist/` — adding two new tool files requires rebuild. (2) Vercel build pulls fresh on deploy — no stale-cache concern. | (1) Add `pnpm --filter modular9-mcp build` to phase verification. Required before MCP tools are visible to Claude Code. |

**Canonical question — runtime state after rename:** Phase 27 is not a rename, but the deletion of `src/app/api/knowledge-base/*` (singular stubs) is a route surface change. After the deletion, any external caller hitting the singular path (none exist in production per CONTEXT D-01) gets 404. Verified via grep that no callers exist outside the deleted files themselves.

## Common Pitfalls

### Pitfall 1: SSE event id reset on reconnect

**What goes wrong:** Browser EventSource auto-reconnects with `Last-Event-ID` header. If the server uses an in-process counter, after a worker restart the counter resets to 0 and the client sees apparent "rewind". The executions stream sidesteps this by using LRANGE list index for Vercel and per-run monotonic counter for self-host (which is fine because the worker is per-run scoped).
**Why it happens:** Per-process counters lose state across restarts.
**How to avoid:** Use list index from `kb:{kbId}:events` LRANGE as the event id everywhere. List grows append-only and persists across restarts. The self-host path can lrange the list once on subscribe (existing executions pattern at stream/route.ts:303-317) for replay, then switch to live pub/sub.
**Warning signs:** Client logs duplicate or missing events after a worker restart.

### Pitfall 2: documentCount drift

**What goes wrong:** `ingestDocument()` increments `knowledge_bases.documentCount` (verified L80) but neither (a) document delete nor (b) reindex deletes-then-recreates ever decrements it. After a few delete/reindex cycles, `documentCount` is meaningless.
**Why it happens:** Phase 25 added the column expecting Phase 27 to handle the lifecycle, but the responsibility was never explicit.
**How to avoid:** Two options for `GET /api/knowledge-bases` (KB-API-01):
  1. **(Recommended)** Compute counts via SQL aggregate: `SELECT kb.*, COUNT(DISTINCT kd.id) AS document_count, COUNT(DISTINCT kc.id) AS chunk_count FROM knowledge_bases kb LEFT JOIN kb_documents kd ON kd.kb_id = kb.id LEFT JOIN knowledge_chunks kc ON kc.knowledge_base_id = kb.id WHERE kb.user_id = $1 GROUP BY kb.id`. Single query, always accurate.
  2. Maintain the columns explicitly (decrement in document DELETE handler + reindex flow).

   Option 1 is safer — it makes the columns advisory. Document this choice in the route file comment.
**Warning signs:** UI shows "5 documents" but the document list has 3 rows.

### Pitfall 3: 4MB cap vs 700KB queue limit conflict

**What goes wrong:** Route accepts a 3MB file, calls `enqueueIngest()`, which throws `MAX_INGEST_BUFFER_BYTES` exceeded. User sees a 500 from the route — no clear path to fix.
**Why it happens:** Two enforcement layers with different limits (verified `src/types/kb-ingest.ts:67` is 700_000; CONTEXT D-09 is 4_194_304).
**How to avoid:** In the upload route, AFTER size check passes 4MB but BEFORE `enqueueIngest()`, check `buffer.length > MAX_INGEST_BUFFER_BYTES`. Return 413 with a separate message: `"File exceeds inline-queue transport limit (~700KB raw / ~933KB base64). Vercel Hobby allows 4MB upload but Upstash queue caps at 1MB. Upgrade required for larger files."`. This gives operators a clear path.

   Alternative: planner may decide to remove the 700KB guard for this phase — but doing so risks Upstash silently truncating jobs.
**Warning signs:** 3MB PDF returns 500 with "File too large for inline queue transport".

### Pitfall 4: Reindex chunk cleanup without `documentId` FK

**What goes wrong:** Reindex flow deletes chunks before re-fetching/re-embedding. Without `documentId`, the only way to scope the delete is `WHERE knowledge_base_id = ? AND metadata->>'source' = ?` — string matching on JSON.
**Why it happens:** This is exactly why CONTEXT mandates the FK. With `documentId` populated:

```typescript
await db.delete(knowledgeChunks).where(eq(knowledgeChunks.documentId, docId))
```

Trivial and correct. Without it, you fall back to the existing fragile pattern (verified at `src/workers/execution.worker.ts:1021-1028` for retry idempotency).
**How to avoid:** Reindex MUST set the document's status to `queued` AND clear the chunks BEFORE re-enqueueing — and must use `documentId` FK exclusively for the delete. Do not fall back to metadata matching even as a "defensive" measure.
**Warning signs:** Reindexed URL doc shows 2x or 3x the expected chunks.

### Pitfall 5: SSE auth via EventSource

**What goes wrong:** `EventSource` constructor cannot set custom headers (no Authorization). MCP clients use Bearer tokens; browser session is cookie-based.
**Why it happens:** Browser API limitation.
**How to avoid:** SSE route uses `resolveSessionUserId()` which validates the session cookie. For Bearer-only clients (none expected in v1.5 — only the browser settings page consumes SSE per Phase 28), return 401 with a clear message. The executions stream uses the same pattern (verified `src/app/api/executions/[runId]/stream/route.ts:60-61`). No new mitigation needed.
**Warning signs:** MCP test calls `/api/knowledge-bases/[id]/events` and gets 401.

### Pitfall 6: Firecrawl SSRF

**What goes wrong:** User submits `url: "http://169.254.169.254/latest/meta-data/"` (AWS metadata service) — Firecrawl resolves it from its server, not yours, so it's safer than client-driven SSRF, but the response markdown could leak data.
**Why it happens:** Firecrawl is a generic scraper.
**How to avoid:** Verified that the existing `executeFirecrawl()` in `connector-executor.ts:2737-2766` does NOT whitelist URLs. Phase 27 inherits this risk surface. **Recommendation:** add a basic URL validation (must be `http(s)://`, must not match localhost/private IP regex) at the route level. This is more defensive than the existing connector — but acceptable hardening because users invoke this directly, not through a workflow they control.
**Warning signs:** A user scrapes `http://169.254.169.254` and gets cloud metadata back as a "knowledge base document".

### Pitfall 7: Multipart abuse — mime spoofing / zip-bomb docx

**What goes wrong:** `file.type` is browser-set, attacker-controlled. A `.exe` renamed to `.pdf` reports `application/pdf` and bypasses the whitelist. A docx (which is a zip) can be a zip bomb that explodes during `mammoth` extraction.
**Why it happens:** No magic-byte verification.
**How to avoid:** Mime whitelist is necessary but not sufficient. Magic-byte verification is overkill at v1.5 traffic — but:
  1. Document this as a known acceptable risk (per existing connector code that doesn't verify either).
  2. Worker-side: `pdf-parse` and `mammoth` will throw `DocumentExtractionError` on garbage input — Phase 26's terminal-error handler catches this and writes `status='failed'` cleanly.
  3. Optional: add a 30-second extraction timeout in `ingestDocument()` (deferred — not in this phase per D-05 boundary).
**Warning signs:** Worker process memory spikes during ingest of a docx.

### Pitfall 8: Migration drift — schema vs existing rows

**What goes wrong:** `0010_chunks_document_fk.sql` adds `document_id` as nullable. Existing rows have NULL — but Phase 26's worker idempotency cleanup at `execution.worker.ts:1021-1028` does `DELETE WHERE knowledge_base_id = ? AND metadata->>'source' = ?` (string matching). After migration 0010, the worker SHOULD migrate to using `documentId` for cleanup — but only if `documentId` is passed in.
**Why it happens:** The worker handler's retry-cleanup logic was written before `documentId` existed.
**How to avoid:** Phase 27's worker edit MUST update both:
  1. Pass `documentId` to `ingestDocument()` (line 1075).
  2. Update the retry cleanup at L1021-1028 to use `eq(knowledgeChunks.documentId, documentId)` instead of metadata string matching.

   This is in scope per CONTEXT D-05 ("Phase 26's worker is updated to pass `documentId` from the job payload").
**Warning signs:** Retry cleanup either misses chunks (under-delete) or deletes too many (over-delete).

## Code Examples

### Common Operation 1: KB list with counts (KB-API-01)

```typescript
// src/app/api/knowledge-bases/route.ts — GET handler
// Source: derived from existing src/app/api/knowledge-base/route.ts:14-34 + recommendation in Pitfall 2
import { sql, eq } from "drizzle-orm"
import { knowledgeBases, kbDocuments, knowledgeChunks } from "@/lib/db/schema"

export async function GET() {
  const auth = await resolveSessionUserId()
  if ('response' in auth) return auth.response
  const { userId } = auth

  try {
    const bases = await db
      .select({
        id: knowledgeBases.id,
        name: knowledgeBases.name,
        description: knowledgeBases.description,
        createdAt: knowledgeBases.createdAt,
        updatedAt: knowledgeBases.updatedAt,
        documentCount: sql<number>`(SELECT COUNT(*) FROM ${kbDocuments} WHERE ${kbDocuments.kbId} = ${knowledgeBases.id})`.as('document_count'),
        chunkCount: sql<number>`(SELECT COUNT(*) FROM ${knowledgeChunks} WHERE ${knowledgeChunks.knowledgeBaseId} = ${knowledgeBases.id})`.as('chunk_count'),
      })
      .from(knowledgeBases)
      .where(eq(knowledgeBases.userId, userId))
      .orderBy(knowledgeBases.createdAt)
    return NextResponse.json({ bases })
  } catch (err) {
    console.error("[api/knowledge-bases] GET error:", err)
    return NextResponse.json(
      { error: "Failed to list knowledge bases" }, { status: 500 },
    )
  }
}
```

### Common Operation 2: KB detail with embedded documents (KB-API-03)

```typescript
// src/app/api/knowledge-bases/[id]/route.ts — GET handler
// Pattern: explicit join (avoids declaring Drizzle relations)
const kb = await db.query.knowledgeBases.findFirst({
  where: and(eq(knowledgeBases.id, id), eq(knowledgeBases.userId, userId)),
})
if (!kb) return NextResponse.json({ error: "Not found" }, { status: 404 })

const documents = await db
  .select()
  .from(kbDocuments)
  .where(eq(kbDocuments.kbId, id))
  .orderBy(desc(kbDocuments.createdAt))

return NextResponse.json({ knowledgeBase: { ...kb, documents } })
```

### Common Operation 3: KB cascade delete (KB-API-05)

```typescript
// src/app/api/knowledge-bases/[id]/route.ts — DELETE handler
const url = new URL(request.url)
if (url.searchParams.get("confirm") !== "true") {
  return NextResponse.json(
    { error: "Pass ?confirm=true to confirm cascade delete" },
    { status: 400 },
  )
}
const deleted = await db
  .delete(knowledgeBases)
  .where(and(eq(knowledgeBases.id, id), eq(knowledgeBases.userId, userId)))
  .returning({ id: knowledgeBases.id })
if (deleted.length === 0) {
  return NextResponse.json({ error: "Not found" }, { status: 404 })
}
return NextResponse.json({ ok: true })
```

### Common Operation 4: Document delete (KB-API-08)

```typescript
// src/app/api/knowledge-bases/[id]/documents/[docId]/route.ts — DELETE handler
// Cascade triggers via the new FK on knowledge_chunks.document_id
const deleted = await db
  .delete(kbDocuments)
  .where(and(
    eq(kbDocuments.id, docId),
    eq(kbDocuments.kbId, id),                       // belt-and-suspenders IDOR
    eq(kbDocuments.userId, userId),
  ))
  .returning({ id: kbDocuments.id })
if (deleted.length === 0) {
  return NextResponse.json({ error: "Not found" }, { status: 404 })
}
return NextResponse.json({ ok: true })
```

### Common Operation 5: Reindex (KB-API-09)

```typescript
// src/app/api/knowledge-bases/[id]/documents/[docId]/reindex/route.ts — POST
const doc = await db.query.kbDocuments.findFirst({
  where: and(eq(kbDocuments.id, docId), eq(kbDocuments.userId, userId)),
})
if (!doc) return NextResponse.json({ error: "Not found" }, { status: 404 })
if (doc.sourceType !== "url") {
  return NextResponse.json(
    { error: "Reindex requires re-upload for file sources" },
    { status: 400 },
  )
}

// Re-fetch via Firecrawl (same pattern as URL ingest)
// ... [Firecrawl scrape code from Pattern 4] ...
const buffer = Buffer.from(markdown, "utf-8")

// Clear existing chunks + reset row
await db.transaction(async (tx) => {
  await tx.delete(knowledgeChunks).where(eq(knowledgeChunks.documentId, docId))
  await tx.update(kbDocuments).set({
    status: "queued",
    chunkCount: null,
    errorMessage: null,
    indexedAt: null,
  }).where(eq(kbDocuments.id, docId))
})

// Re-enqueue with the SAME documentId (CONTEXT D-16 — preserves identity for SSE)
const job = await getIngestQueue().add("ingest", {
  documentId: docId, kbId: id, userId,
  sourceRef: doc.sourceRef,
  sourceType: "url",
  buffer: buffer.toString("base64"),
  mimeType: "text/markdown",
})
return NextResponse.json({ documentId: docId, jobId: job.id, status: "queued" })
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Singular `/api/knowledge-base` | Plural `/api/knowledge-bases` | Phase 27 (this) | REQUIREMENTS uses plural; align routes with REST convention |
| Synchronous embed-in-route ingest | Queue-based via `enqueueIngest` | Phase 26 | Decoupled, retry-safe, observable |
| Chunk → KB only (no document FK) | Chunk → KB + chunk → document FK | Phase 27 (this) | Per-doc cascade delete; reindex via FK delete |
| In-route session-only auth | Shared `resolveSessionUserId()` | Phase 24.1 | Bearer + cookie dual-auth, sentinel rejection |
| Custom SSE per route | Reusable dual-path pattern | Phase 11 + Phase 25.1 hardening | Vercel polling + self-host pubsub fanout |

**Deprecated/outdated:**
- The singular `/api/knowledge-base/ingest` synchronous embed flow (verified `src/app/api/knowledge-base/ingest/route.ts:91`): replaced by queue. **DELETE THIS FILE** in this phase.
- Per-route inline auth boilerplate (`resolveApiKeyUserId(req) ?? getSessionUserId()` without try/catch): all KB routes use the helper.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Vercel Hobby still enforces 4.5MB body limit (cited in CONTEXT and ROADMAP); 4MB cap leaves margin | Multipart upload, Pitfall 3 | If raised, the 700KB queue cap becomes the operative bottleneck — error message still correct, but more files would now be rejected |
| A2 | Firecrawl `/v1/scrape` response shape is `{ data: { markdown: string, html: string } }` | Pattern 4 | If shape differs, the `fcJson?.data?.markdown` lookup returns undefined → 502. Mitigated by current connector-executor using identical shape and presumably working in production. **Test with real Firecrawl call during UAT.** |
| A3 | Drizzle relations don't need to be declared for KB→documents because we use explicit `db.select()` | Pattern in Op 2 | Doesn't matter — explicit join pattern is shown |
| A4 | Upstash Redis honors `EXPIRE` after `RPUSH` (TTL semantics same as ioredis) | Pattern 5 | Verified by existing executions worker pattern at L271-275 |
| A5 | `_eventId` injection is not strictly needed for KB events (only 4 events per doc lifecycle, list index = event id) | Pattern 5 note | Higher event volume in future could expose ordering issues — but at v1.5 traffic 4 events/doc is fine |
| A6 | `knowledge_chunks` rows from Phase 25/26 are NOT referenced by `kb_documents.id` (since the FK doesn't exist yet) — so adding nullable column with no backfill is safe | Pitfall 8, migration 0010 | If a backfill is desired, it would require a join on metadata→source — fragile and out of scope |
| A7 | The `FORCE_INLINE_EXECUTION` env var test at `isVercelEnvironment()` (L52) applies cleanly to KB SSE because the kb-ingest worker behavior is the SAME on both Vercel and self-host (both use the same Worker code path) — but **only the self-host worker actually handles kb-ingest jobs in production** because the Vercel build doesn't run a worker. So in Vercel mode, the SSE route polls a list that's RPUSH'd from the Render worker. Same dual-path semantic as executions, but the trigger point differs. | Pattern 2 / SSE behavior | If Vercel ever does inline-execute kb-ingest jobs (none planned), the SSE list would only be populated from the Render worker process. The dual-path detection in the SSE *consumer* still works correctly because `isVercelEnvironment()` decides only how to *read* the list, not where it's written from. |
| A8 | `pnpm drizzle-kit generate` produces filename-prefixed migrations via journal idx — Phase 27 must verify next idx is 10 | Pattern 7 | Verified: meta/_journal.json contains idx 9 = 0009_kb_documents; next is 10 |

## Open Questions

1. **Should `documentCount` and `chunkCount` columns on `knowledge_bases` be deprecated?**
   - What we know: They're auto-incremented in `ingestDocument` but never decremented; they will drift.
   - What's unclear: Phase 27 could fix the decrement (incremental work) OR switch to SQL-aggregate in API responses (simpler, columns become advisory).
   - Recommendation: Use SQL aggregate for KB-API-01 GET. Leave columns alone — they're harmless if unused. Document in route comment that they should not be relied on for accurate counts.

2. **SSE heartbeat interval — 15s, 30s, or none?**
   - What we know: Executions stream sends `connected` event once and relies on 10-min timeout. No recurring heartbeat (verified L168 only).
   - What's unclear: Some proxies (Cloudflare, nginx) may close idle SSE after 60-90s. KB ingest jobs can take 20-60s.
   - Recommendation: Match executions stream — no recurring heartbeat. Phase 26 happy-path completes within ~10s for small files. If observed timeouts during UAT, add a 30s heartbeat as a defensive comment-line `: heartbeat\n\n`.

3. **Should the URL ingest route validate URL format (whitelist `http(s)://`, block private IPs)?**
   - What we know: Existing connector-executor does not validate (Pitfall 6).
   - What's unclear: Whether "match the existing pattern exactly" trumps "fix the SSRF risk while we're touching this code".
   - Recommendation: Add basic validation (http(s) scheme, no localhost/127.0.0.1/169.254/10./192.168./172.16-31). Cite this as defense-in-depth, not a security claim. Logged as 400 with `{ error: "Invalid URL — only public http(s) URLs are accepted" }`.

4. **Should the worker patch (RPUSH alongside PUBLISH) include `_eventId` injection for KB events?**
   - What we know: Executions worker injects `_eventId` (L266); current Phase 26 KB worker does not.
   - What's unclear: Whether SSE consumers will ever need to dedupe (live + replay overlap).
   - Recommendation: Skip `_eventId` for v1.5 — KB has 4 events per doc lifecycle. Use list-index as event id on the SSE consumer side. Revisit if dedupe issues surface.

5. **Should `knowledge_bases.documentCount` and `chunkCount` be backfilled in migration 0010?**
   - What we know: Phase 26 UAT inserted ~1-2 test rows; Phase 25 may have inserted some test chunks.
   - What's unclear: Whether the planner wants a `UPDATE knowledge_bases SET document_count = (SELECT COUNT(*) FROM kb_documents WHERE kb_id = knowledge_bases.id)` in the migration.
   - Recommendation: Skip — counters are advisory after this phase (open question 1). Migration stays focused.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Next.js 16 | All routes | ✓ | 16.1.6 | — |
| pnpm | Build/test | ✓ | (project standard) | — |
| Postgres (Neon prod) | Migration 0010 | ✓ | (existing) | Apply migration via `pnpm drizzle-kit push` or manual psql against Neon |
| Upstash Redis | Vercel SSE polling | ✓ | (existing) | — |
| Render worker | Phase 26 worker handler (must be running for KB ingests to process) | ✓ | (existing) | — |
| Firecrawl API key | KB-API-07, KB-API-09 reindex | Per-user (BYOK) | — | Route returns 400 if user lacks credential |
| Vercel deployment | UAT curl tests | ✓ | — | — |
| `node_modules/zod` | MCP tool input schema | ✓ | — | — |
| `node_modules/@upstash/redis` | SSE polling | ✓ | — | — |
| `node_modules/ioredis` | SSE pubsub | ✓ | — | — |

**Missing dependencies with no fallback:** None.

**Missing dependencies with fallback:**
- Firecrawl key per-user is BYOK; routes return 400 cleanly if missing. Documented in Pattern 4.

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | vitest 3.2.4 |
| Config file | `vitest.config.ts` (verified) — alias `@` → `src`, `server-only` shim |
| Quick run command | `pnpm test src/__tests__/api/knowledge-bases --run` (per-file) |
| Full suite command | `pnpm test --run` |
| E2E / curl harness | Manual — captured in 27-UAT.md per CLAUDE.md verification protocol |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| KB-API-01 | List KBs with counts | unit (db mocked) | `pnpm test src/__tests__/api/knowledge-bases/list.test.ts -x` | ❌ Wave 0 |
| KB-API-01 | List requires auth | unit | same file, "401 unauth" case | ❌ Wave 0 |
| KB-API-02 | Create KB | unit | `pnpm test src/__tests__/api/knowledge-bases/create.test.ts -x` | ❌ Wave 0 |
| KB-API-03 | Get KB + documents | unit | `pnpm test src/__tests__/api/knowledge-bases/detail.test.ts -x` | ❌ Wave 0 |
| KB-API-03 | IDOR — 404 on other user's KB | unit (security) | same file, "IDOR" case | ❌ Wave 0 |
| KB-API-04 | PATCH rename | unit | `pnpm test src/__tests__/api/knowledge-bases/patch.test.ts -x` | ❌ Wave 0 |
| KB-API-05 | DELETE without confirm → 400 | unit | `pnpm test src/__tests__/api/knowledge-bases/delete.test.ts -x` | ❌ Wave 0 |
| KB-API-05 | DELETE with confirm cascades | integration (real DB) OR manual UAT (curl + psql) | manual — see 27-UAT.md | ❌ UAT only |
| KB-API-06 | Upload 3MB pdf | unit (mocks `enqueueIngest`) | `pnpm test src/__tests__/api/knowledge-bases/upload.test.ts -x` | ❌ Wave 0 |
| KB-API-06 | Upload 5MB → 413 | unit | same file, "413 oversize" | ❌ Wave 0 |
| KB-API-06 | Upload .exe → 415 | unit | same file, "415 mime" | ❌ Wave 0 |
| KB-API-07 | URL ingest happy path | unit (mocks fetch + enqueueIngest) | `pnpm test src/__tests__/api/knowledge-bases/url-ingest.test.ts -x` | ❌ Wave 0 |
| KB-API-07 | URL ingest — Firecrawl 502 | unit | same file | ❌ Wave 0 |
| KB-API-07 | URL validation rejects private IP | unit | same file | ❌ Wave 0 |
| KB-API-08 | Document DELETE cascades chunks | integration (real DB) | manual UAT — see 27-UAT.md | ❌ UAT only |
| KB-API-09 | Reindex URL doc | unit | `pnpm test src/__tests__/api/knowledge-bases/reindex.test.ts -x` | ❌ Wave 0 |
| KB-API-09 | Reindex file doc → 400 | unit | same file | ❌ Wave 0 |
| KB-API-10 | Status poll | unit | `pnpm test src/__tests__/api/knowledge-bases/status.test.ts -x` | ❌ Wave 0 |
| KB-API-11 | SSE — IDOR check | unit | `pnpm test src/__tests__/api/knowledge-bases/sse.test.ts -x` | ❌ Wave 0 |
| KB-API-11 | SSE — Vercel path emits events from list | manual UAT (curl SSE + psql) | manual — see 27-UAT.md | ❌ UAT only |
| KB-API-11 | Worker patches: RPUSH side effect verified | unit (mocks redis) | `pnpm test src/__tests__/workers/kb-progress-rpush.test.ts -x` | ❌ Wave 0 |
| KB-API-12 | Every route 401 unauth (smoke matrix) | unit (parametrized) | `pnpm test src/__tests__/api/knowledge-bases/auth-matrix.test.ts -x` | ❌ Wave 0 |
| KB-API-12 | Sentinel userId rejected (depth check) | unit | covered by Phase 24.1 helper tests — re-verify in matrix | ❌ Wave 0 |
| KB-API-13 | MCP tools registered | unit | `pnpm test packages/modular9-mcp/src/__tests__/tools.test.ts -x` (or test infrastructure exists for MCP package?) | ❌ Wave 0 — verify MCP test infra |
| KB-API-13 | MCP tool routes to `/api/knowledge-bases` | unit (mocks fetch) | same file | ❌ Wave 0 |
| KB-API-14 | Slash command file exists + valid markdown | static check | `test -f .claude/commands/modular9/knowledge-bases.md` (shell) | ❌ Wave 0 |
| Migration 0010 | Schema FK applied | manual UAT (psql + drizzle-kit push) | `\d knowledge_chunks` shows document_id FK | ❌ UAT only |
| End-to-end lifecycle (per ROADMAP SC #1) | Full curl flow against deployed app | manual UAT | captured in 27-UAT.md (curl + psql + redis-cli evidence) | ❌ UAT only |

### Sampling Rate

- **Per task commit:** `pnpm test src/__tests__/api/knowledge-bases --run` (the file(s) the task touches)
- **Per wave merge:** `pnpm test --run` (full suite)
- **Phase gate:** Full suite green + manual UAT (curl matrix + psql cascade verification + redis-cli SSE smoke)

### Wave 0 Gaps

- [ ] `src/__tests__/api/knowledge-bases/list.test.ts` — covers KB-API-01
- [ ] `src/__tests__/api/knowledge-bases/create.test.ts` — covers KB-API-02
- [ ] `src/__tests__/api/knowledge-bases/detail.test.ts` — covers KB-API-03
- [ ] `src/__tests__/api/knowledge-bases/patch.test.ts` — covers KB-API-04
- [ ] `src/__tests__/api/knowledge-bases/delete.test.ts` — covers KB-API-05 (route logic only — cascade is UAT)
- [ ] `src/__tests__/api/knowledge-bases/upload.test.ts` — covers KB-API-06
- [ ] `src/__tests__/api/knowledge-bases/url-ingest.test.ts` — covers KB-API-07
- [ ] `src/__tests__/api/knowledge-bases/reindex.test.ts` — covers KB-API-09
- [ ] `src/__tests__/api/knowledge-bases/status.test.ts` — covers KB-API-10
- [ ] `src/__tests__/api/knowledge-bases/sse.test.ts` — covers KB-API-11 IDOR (full SSE behavior is UAT)
- [ ] `src/__tests__/api/knowledge-bases/auth-matrix.test.ts` — covers KB-API-12 across all routes
- [ ] `src/__tests__/workers/kb-progress-rpush.test.ts` — covers worker D-20 patch (RPUSH side effect)
- [ ] `src/__tests__/api/knowledge-bases/_helpers.ts` — shared mock fixtures (resolveSessionUserId mock, db mock, Redis mock)
- [ ] MCP test infrastructure if absent — verify `packages/modular9-mcp/` has any existing tests; if none, lighter coverage acceptable (smoke build test).
- [ ] `27-UAT.md` — captures the curl + psql + redis-cli evidence per CLAUDE.md "NEVER declare PASS based on green unit tests alone"

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | `resolveSessionUserId()` (Phase 24.1) — Bearer + cookie + sentinel rejection |
| V3 Session Management | yes | NextAuth session cookie — out of scope for changes |
| V4 Access Control | yes | IDOR check on every `[id]`/`[docId]` route — `WHERE user_id = $userId` clause |
| V5 Input Validation | yes | URL validation (Pitfall 6); mime whitelist (D-10); UUID validation via Drizzle column type |
| V6 Cryptography | yes | `decryptApiKey()` for Firecrawl — existing |
| V11 Business Logic | yes | KB delete confirm gate (D-17); reindex source-type gate (D-15) |
| V12 File and Resources | yes | 4MB upload cap (D-09); mime whitelist (D-10); SSRF mitigation (Pitfall 6) |
| V13 API and Web Service | yes | Uniform error shape (D-28); 401/404/413/415 status codes per spec |
| V14 Configuration | yes | `runtime = "nodejs"`, `dynamic = "force-dynamic"`, `maxDuration = 300` per D-03 |

### Known Threat Patterns for Next.js KB API

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| IDOR on `[id]` / `[docId]` | Information Disclosure / Elevation | `WHERE user_id = $userId`, return 404 not 403 (D-08) |
| Sentinel userId leak | Tampering / Elevation | `assertNonSentinelUserId()` inside `resolveSessionUserId` |
| Multipart oversize / DoS | Denial of Service | Content-Length pre-check + `file.size` check (D-09) |
| Mime spoofing | Tampering | Whitelist + extension fallback (D-10); worker-side magic-byte check is acceptable risk at v1.5 |
| Zip-bomb docx | DoS | Worker-side `mammoth` throws DocumentExtractionError (Phase 26 handles cleanly) |
| Firecrawl SSRF (private IPs / metadata service) | Information Disclosure | URL whitelist regex at route level (Pitfall 6 / Open Q3) |
| SSE auth bypass | Elevation | `resolveSessionUserId()` before stream open; abort on disconnect |
| Sensitive data in error messages | Information Disclosure | Generic "{error: ...}" shape; never echo stack traces (D-28); humanize Firecrawl response body |
| BullMQ job payload tampering | Tampering | Queue is server-side; payloads not user-controlled after enqueue. Worker re-verifies KB ownership inside `ingestDocument()` tx (Phase 25 IDOR guard at L57-64). |
| Cascade delete via FK confused with intentional | Repudiation | `?confirm=true` gate (D-17); audit log via existing `console.error` prefix is sufficient at v1.5 — no separate audit table |

## Sources

### Primary (HIGH confidence — verified in this codebase)
- `src/app/api/executions/[runId]/stream/route.ts` (392 lines) — SSE dual-path template
- `src/app/api/executions/[runId]/events/route.ts` (110 lines) — replay-after-N pattern
- `src/lib/api-key-auth.ts` (144 lines) — `resolveSessionUserId` + sentinel rejection
- `src/lib/queue/kb-ingest.ts` (188 lines) — `enqueueIngest` producer
- `src/lib/knowledge-base/ingest.ts` (88 lines) — `ingestDocument` engine
- `src/workers/execution.worker.ts` (Phase 26 KB section L940-1155) — kb-ingest worker handler + `publishKBProgress` (publish-only currently)
- `src/lib/db/schema.ts` (L170-221) — `knowledgeBases` + `knowledgeChunks` + `kbDocuments` tables
- `src/lib/execution/connector-executor.ts` (L2737-2767) — Firecrawl `/v1/scrape` shape
- `src/lib/execution/llm-gateway.ts` (L76-95) — credential resolution + `decryptApiKey` pattern
- `drizzle/migrations/0009_kb_documents.sql` (18 lines) — migration shape pattern
- `drizzle/migrations/meta/_journal.json` — journal idx pattern
- `packages/modular9-mcp/src/tools/list-plugins.ts` (15 lines) — no-input MCP tool pattern
- `packages/modular9-mcp/src/tools/get-workflow.ts` (17 lines) — id-input MCP tool pattern
- `packages/modular9-mcp/src/tools/api-client.ts` (65 lines) — `apiFetch` helper
- `packages/modular9-mcp/src/tools/index.ts` (20 lines) — registration pattern
- `.claude/commands/modular9/list.md` (12 lines) — slash command shape
- `.claude/commands/modular9/templates.md` (12 lines) — slash command shape variant
- `src/__tests__/queue/kb-ingest.test.ts` (Phase 26 unit test pattern)
- `vitest.config.ts` — test config including `server-only` shim
- `.planning/phases/26-document-ingestion-queue-worker-handler/26-CONTEXT.md` — KB-Q-D1..D26 locked decisions
- `.planning/phases/26-document-ingestion-queue-worker-handler/26-VERIFICATION.md` — what shipped + open human verification items

### Secondary (MEDIUM confidence — derived patterns)
- `src/types/kb-ingest.ts` (68 lines) — KBProgressEvent contract + `MAX_INGEST_BUFFER_BYTES = 700_000`
- `src/app/api/knowledge-base/route.ts` (singular, being deleted) — for migrating GET/POST shape
- `src/app/api/knowledge-base/[id]/route.ts` (singular, being deleted) — for migrating DELETE shape
- `src/app/api/knowledge-base/ingest/route.ts` (singular, being deleted) — synchronous embed-in-route pattern (replaced by queue)

### Tertiary (LOW confidence — assumed/external)
- Firecrawl `/v1/scrape` response shape (A2 — verify during UAT against real Firecrawl call)
- Vercel Hobby 4.5MB body limit (A1 — cited in v1.5 ROADMAP non-negotiables)

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — every recommended library verified present in package.json or codebase
- Architecture: HIGH — every pattern points at an in-repo file with line numbers
- Pitfalls: HIGH — every pitfall traced to specific code or specific CONTEXT decision
- Validation Architecture: MEDIUM — vitest is verified, but the test files themselves are Wave 0 gaps and the planner must scaffold them

**Research date:** 2026-05-07
**Valid until:** 2026-06-07 (30 days for stable in-codebase patterns; less if Phase 26 worker code drifts)
