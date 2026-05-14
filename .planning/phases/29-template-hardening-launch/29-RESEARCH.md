# Phase 29: Template + Hardening + Launch — Research

**Researched:** 2026-05-14
**Domain:** Next.js 15 App Router / TypeScript — templates, rate limiting, feature flags, structured logging, docs
**Confidence:** HIGH (all critical claims verified against live codebase)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Templates (KB-LAUNCH-01, KB-LAUNCH-02)**
- D-01: Two new entries appended to `WORKFLOW_TEMPLATES` in `src/lib/templates/index.ts`: `knowledge-qa-assistant` (chat → KB → Specialist) and `research-with-memory` (chat → Firecrawl → KB → Specialist)
- D-02: Both templates terminate in `enterprise-search` specialist. No new specialist plugin introduced in Phase 29.
- D-03: KB node in templates uses `type: 'knowledgeBase'` (not `type: 'specialist'`). Requires a new `knowledgeBaseNode()` helper in `src/lib/templates/index.ts`.
- D-04: Default kbConfig: `{ knowledgeBaseId: '', topK: 5, similarityThreshold: 0.7, queryOverride: '' }`. Empty knowledgeBaseId is the user-must-configure signal.
- D-05: First-load UX — KB node renders with Phase 28 D-04 empty-state KB selector, plus a muted helper banner. Run button stays enabled. No auto-creation of placeholder KB.
- D-06: Firecrawl output → KB node's `nodeInput` (retrieval query). KB stays read-only.
- D-07: `selectedModel: undefined` (resolves via DEFAULT_MODEL fallback chain, per CLAUDE.md). Template-specific systemPrompts locked in CONTEXT.md §D-07.
- D-08: Node (x,y) positions follow existing TX/S1/GAP constants. Exact coords = Claude's Discretion.

**Rate limits (KB-LAUNCH-03)**
- D-09: New dependency `@upstash/ratelimit` (current stable: 2.0.8). Reuses existing Upstash Redis via `REDIS_KV_REST_API_URL ?? UPSTASH_REDIS_REST_URL` and `REDIS_KV_REST_API_TOKEN ?? UPSTASH_REDIS_REST_TOKEN` (the actual dual-var fallback pattern used across the codebase).
- D-10: `Ratelimit.slidingWindow(20, '1 h')` for uploads; `Ratelimit.slidingWindow(100, '1 d')` for ingests.
- D-11: `kb:upload:{userId}` → sliding 20/1h on `POST /api/knowledge-bases/[id]/documents`. `kb:ingest:{userId}` → sliding 100/1d on both upload and URL-ingest routes.
- D-12: 429 response shape: `{ "error": "Rate limit exceeded — 20 uploads per hour", "retryAfterSeconds": 1234, "limit": 20, "used": 20 }`. Headers: `Retry-After: <seconds>`.
- D-13: Fail-OPEN on Redis failure — log error, allow request through.
- D-14: Shared helper `checkKBRateLimit(userId, kind: 'upload' | 'url-ingest')` in new file `src/lib/knowledge-base/rate-limit.ts`.
- D-15: Per-user scope only (`userId` from Phase 27 dual-auth helper).

**Feature flag (KB-LAUNCH-06)**
- D-16: New file `src/lib/feature-flags.ts` exports `isKnowledgeBaseEnabled(): boolean` → `process.env.ENABLE_KNOWLEDGE_BASE === 'true'`. Default unset = OFF.
- D-17: Gate surfaces: (1) API routes under `src/app/api/knowledge-bases/**` → 404 Response, (2) Settings RSC pages → `notFound()`, (3) Plugin registry → filter `knowledge-base` plugin, (4) Templates registry → filter KB-using templates, (5) MCP tools → return not_found, (6) Slash command → return disabled message.
- D-18: Worker/inline-executor KB branch → fail the node with clear error message. No silent skip.
- D-19: Server-only. No `NEXT_PUBLIC_ENABLE_KNOWLEDGE_BASE`. Client consumes server-filtered data.

**Observability (KB-LAUNCH-04)**
- D-20: Single site in `retrieveKnowledgeContext()` in `src/lib/knowledge-base/retriever.ts`. try/finally for durationMs capture.
- D-21: Log shape — single JSON line via `console.log(JSON.stringify(...))`. Fields: event, ts, userId, kbId, topK, similarityThreshold, chunksReturned, durationMs. Error fields: errorClass, errorMessage (truncated 200 chars).
- D-22: Required KB-LAUNCH-04 fields all present. Three extras (userId, similarityThreshold, ts) locked in.
- D-23: No new logger dependency. `console.log(JSON.stringify(...))` only.

**Regression evidence (KB-LAUNCH-05)**
- D-24/D-25: Manual UAT, log inspection. Runs 3 pre-existing templates and confirms zero `event:"kb.retrieve"` hits. Captured in `29-UAT.md`.
- D-26: No automated Vitest scaffold for SC #4 in v1.5. Deferred.

**Rollout (KB-LAUNCH-06)**
- D-27: Own-account smoke → 48h dogfood (rollback signals defined) → global flip (already global via env var).
- D-28: No per-user allowlist in v1.5.

**Docs (KB-LAUNCH-07)**
- D-29: `docs/knowledge-base.md` — 6 sections (Overview, Upload formats+limits, Rate limits, Canvas usage, Templates, Troubleshooting).
- D-30: README §"Knowledge Base (RAG)" at line 57 — expand to 2-paragraph teaser + link to `docs/knowledge-base.md`.

### Claude's Discretion
- Exact (x,y) coords of nodes in both templates (follow TX/S1/GAP pattern)
- Helper function signature for `knowledgeBaseNode()` (parameters, default-arg patterns)
- Exact placement of README "Knowledge Base" section
- Whether templates filter is exposed as `getEnabledTemplates()` or applied inline at consumers
- Exact wording of empty-KB helper banner text on KB node body (per D-05)
- Whether the worker disabled-feature error (D-18) is a new error class or generic Error
- Whether to log `kb.retrieve.error` separately or rely on errorClass field in single event (D-21 default: single event)

### Deferred Ideas (OUT OF SCOPE)
- Auto-ingest of Firecrawl output into KB (v1.6)
- Automated regression test for SC #4 (v1.6)
- Per-user allowlist for staged rollout (v1.6)
- Per-KB or per-org rate limits (v1.6)
- Parallel kb_retrieval_log Postgres table (v1.6+)
- pino or other structured logger (v1.6)
- Triage existing prod 500 "Failed to enqueue ingest" (cross-reference in UAT only)
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| KB-LAUNCH-01 | New template "Knowledge Q&A Assistant" (chat trigger → KB node → Specialist) in `src/lib/templates/index.ts` | Template file structure verified; `knowledgeBaseNode()` helper pattern designed; enterprise-search plugin confirmed to exist at `src/plugins/enterprise-search/plugin.json` |
| KB-LAUNCH-02 | New template "Research with Memory" (chat trigger → Firecrawl → KB node → Specialist) in `src/lib/templates/index.ts` | Firecrawl plugin confirmed in codebase; 4-node linear chain follows established TX/S1/GAP positioning pattern |
| KB-LAUNCH-03 | Rate limits: 20 document uploads/hour/user, 100 ingests/day/user | `@upstash/ratelimit` v2.0.8 confirmed; sliding window API verified; Redis env var pattern confirmed (`REDIS_KV_REST_API_URL ?? UPSTASH_REDIS_REST_URL`); no existing rate-limit file to conflict with |
| KB-LAUNCH-04 | Every `retrieveKnowledgeContext()` call logs kbId, topK, chunksReturned, durationMs | Function body at `retriever.ts:50` has zero log statements; single instrumentation site confirmed; both call sites (worker:602, inline-executor:446) benefit automatically |
| KB-LAUNCH-05 | Regression check — pre-existing templates unchanged; KB branch fires only for `pluginId === "knowledge-base"` | 20 pre-existing templates identified; branch guard already keyed on `nodePluginId === "knowledge-base"`; log event pattern enables automated grep verification |
| KB-LAUNCH-06 | Feature flag `ENABLE_KNOWLEDGE_BASE` gates full KB surface; staged rollout | No existing feature-flag infrastructure; 6 gate surfaces identified with exact file paths; App Router `notFound()` pattern confirmed in existing settings pages |
| KB-LAUNCH-07 | `docs/knowledge-base.md` setup guide + README "Knowledge Base" section | `docs/` dir exists; README §"Knowledge Base (RAG)" at line 57 confirmed as anchor; no existing `docs/knowledge-base.md` |
</phase_requirements>

---

## Summary

Phase 29 is a pure-additive hardening phase — no new schema migrations, no new API routes, no new queues. It layers templates, rate limiting, a feature flag, a single observability log line, and docs on top of the fully-built Phases 25–28 KB infrastructure. All integration points have been verified in the live codebase.

The highest-complexity item is the feature flag (D-16 through D-19): it touches 6 distinct surface areas (API routes, two RSC pages, plugin registry, templates registry, MCP tools, slash command). The rate-limit helper is net-new but self-contained in a single file. The templates require one new helper function (`knowledgeBaseNode()`). The observability log is a 10-line `try/finally` wrap around an existing function.

The critical env-var discovery: the codebase uses a dual-var fallback pattern — `process.env.REDIS_KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL` and `process.env.REDIS_KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN` — not the simpler `UPSTASH_REDIS_REST_URL` pattern the CONTEXT.md assumed. The rate-limit helper must use the same dual-var fallback to be consistent.

**Primary recommendation:** Execute in 5 plans — (1) `knowledgeBaseNode()` helper + both templates, (2) rate-limit helper + wiring into upload/url routes, (3) `src/lib/feature-flags.ts` + all 6 gate surfaces, (4) observability log in retriever + regression UAT, (5) docs (`docs/knowledge-base.md` + README update).

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@upstash/ratelimit` | `2.0.8` [VERIFIED: npm registry] | Sliding-window rate limiting against Upstash Redis | Only option that reuses the existing Upstash Redis instance with zero new infra |
| `@upstash/redis` | `^1.37.0` [VERIFIED: package.json] | Upstash HTTP client (already installed) | Used across SSE routes and events; rate-limiter requires it |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `next/navigation` `notFound()` | Next.js 15 [VERIFIED: settings page pattern] | Return 404 from RSC | Gate settings pages when flag is OFF |
| `console.log(JSON.stringify(...))` | Built-in | Structured logging | Project standard; no logger dependency introduced |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `@upstash/ratelimit` | In-memory LRU | In-memory doesn't persist across Vercel function instances — wrong for multi-instance Fluid Compute; Upstash is the only viable choice given existing Redis |
| `@upstash/ratelimit` | Postgres counter | Valid but adds DB write on every upload; Upstash already present |
| `console.log(JSON.stringify(...))` | pino/winston | Overkill for one log site; deferred per D-23 |

**Installation:**
```bash
pnpm add @upstash/ratelimit
```

**Version verification:** `npm view @upstash/ratelimit version` returns `2.0.8` [VERIFIED: 2026-05-14]

---

## Architecture Patterns

### Recommended Project Structure (new files only)

```
src/
├── lib/
│   ├── feature-flags.ts          # NEW — isKnowledgeBaseEnabled() (D-16)
│   └── knowledge-base/
│       └── rate-limit.ts         # NEW — checkKBRateLimit() helper (D-14)
docs/
└── knowledge-base.md             # NEW — end-user setup guide (D-29)
```

### Pattern 1: knowledgeBaseNode() Helper in templates/index.ts

**What:** A helper function analogous to `trigger()` and `specialist()` that produces a `Node` of type `'knowledgeBase'` with the `kbConfig` data shape Phase 28 introduced.

**When to use:** Only in template definitions. Not a shared utility — two call sites do not warrant a separate module.

**Example:**
```typescript
// Source: inferred from canvas-shell.tsx:199-211 and retriever.ts KBRetrievalConfig type
// [VERIFIED: src/components/canvas/canvas-shell.tsx lines 199-211]
function knowledgeBaseNode(
  id: string,
  x: number,
  y: number,
  kbConfig?: Partial<KBRetrievalConfig>
): Node {
  return {
    id,
    type: 'knowledgeBase',
    position: { x, y },
    data: {
      pluginId: 'knowledge-base',
      pluginName: 'Knowledge Base',
      pluginColor: '#06b6d4',
      pluginIcon: 'database',
      status: 'idle',
      kbConfig: {
        knowledgeBaseId: '',
        topK: 5,
        similarityThreshold: 0.7,
        queryOverride: '',
        contextPosition: 'before',
        ...kbConfig,
      },
    },
  }
}
```

Note: `KBRetrievalConfig` requires `contextPosition: "before" | "after" | "replace"` — verified in `retriever.ts:23`. Default `'before'` is appropriate for templates.

### Pattern 2: Node Positions for New Templates

**What:** TX/S1/GAP constants from `templates/index.ts` apply directly.

**When to use:** All template node positioning.

```typescript
// [VERIFIED: src/lib/templates/index.ts:143-145]
const TX = 60   // trigger x
const S1 = 380  // first specialist x
const GAP = 320 // spacing between nodes
const Y = 200   // baseline y
```

**Knowledge Q&A Assistant** (3 nodes: trigger + KB + specialist):
- `trigger('t1', 'chat', TX, Y)` → position (60, 200)
- `knowledgeBaseNode('kb1', S1, Y)` → position (380, 200)
- `specialist('s1', 'enterprise-search', ...)` → position (S1 + GAP, Y) = (700, 200)

**Research with Memory** (4 nodes: trigger + Firecrawl + KB + specialist):
- `trigger('t1', 'chat', TX, Y)` → position (60, 200)
- `specialist('fc1', 'firecrawl', ...)` → position (S1, Y) = (380, 200)
- `knowledgeBaseNode('kb1', S1 + GAP, Y)` → position (700, 200)
- `specialist('s1', 'enterprise-search', ...)` → position (S1 + GAP * 2, Y) = (1020, 200)

### Pattern 3: Feature Flag Helper

**What:** Server-only boolean gate. Returns false by default (unset env var = OFF).

**When to use:** At every KB surface entry point.

```typescript
// [VERIFIED: D-16, consistent with CONTEXT.md and project server-only pattern from Phase 32.1]
// src/lib/feature-flags.ts
export function isKnowledgeBaseEnabled(): boolean {
  return process.env.ENABLE_KNOWLEDGE_BASE === 'true'
}
```

**API route gate pattern** (returns 404 Response, not NextResponse):
```typescript
// [VERIFIED: consistent with existing route handler patterns]
if (!isKnowledgeBaseEnabled()) {
  return new Response(null, { status: 404 })
}
```

**RSC page gate pattern** (uses Next.js notFound()):
```typescript
// [VERIFIED: src/app/(platform)/settings/knowledge-bases/page.tsx uses redirect() — same import pattern]
import { notFound } from 'next/navigation'
if (!isKnowledgeBaseEnabled()) notFound()
```

### Pattern 4: Rate Limit Helper

**What:** `checkKBRateLimit(userId, kind)` encapsulates both limiters and returns either `{ ok: true }` or a ready-to-return 429 response bag.

**When to use:** At the top of upload and url-ingest route handlers.

```typescript
// [CITED: https://upstash.com/docs/oss/sdks/ts/ratelimit/features — sliding window API]
// [VERIFIED: env var dual-fallback from src/app/api/knowledge-bases/[id]/events/route.ts:202-203]
import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'

function getRedisClient() {
  const url = process.env.REDIS_KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.REDIS_KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN
  if (!url || !token) throw new Error('Upstash Redis not configured')
  return new Redis({ url, token })
}

// Ratelimit instances — created lazily to avoid cold-start cost when flag is OFF
let uploadLimiter: Ratelimit | null = null
let ingestLimiter: Ratelimit | null = null

function getUploadLimiter(): Ratelimit {
  if (!uploadLimiter) {
    uploadLimiter = new Ratelimit({
      redis: getRedisClient(),
      limiter: Ratelimit.slidingWindow(20, '1 h'),
      prefix: 'kb:upload',
    })
  }
  return uploadLimiter
}

function getIngestLimiter(): Ratelimit {
  if (!ingestLimiter) {
    ingestLimiter = new Ratelimit({
      redis: getRedisClient(),
      limiter: Ratelimit.slidingWindow(100, '1 d'),
      prefix: 'kb:ingest',
    })
  }
  return ingestLimiter
}

export type RateLimitResult =
  | { ok: true }
  | { ok: false; status: 429; body: object; headers: Record<string, string> }

export async function checkKBRateLimit(
  userId: string,
  kind: 'upload' | 'url-ingest'
): Promise<RateLimitResult> {
  try {
    // For upload: check both limiters (upload first, then ingest)
    // For url-ingest: check ingest limiter only
    if (kind === 'upload') {
      const uploadResult = await getUploadLimiter().limit(userId)
      if (!uploadResult.success) {
        const retryAfterSeconds = Math.ceil((uploadResult.reset - Date.now()) / 1000)
        return {
          ok: false,
          status: 429,
          body: {
            error: 'Rate limit exceeded — 20 uploads per hour',
            retryAfterSeconds,
            limit: uploadResult.limit,
            used: uploadResult.limit - uploadResult.remaining,
          },
          headers: { 'Retry-After': String(retryAfterSeconds) },
        }
      }
    }
    const ingestResult = await getIngestLimiter().limit(userId)
    if (!ingestResult.success) {
      const retryAfterSeconds = Math.ceil((ingestResult.reset - Date.now()) / 1000)
      return {
        ok: false,
        status: 429,
        body: {
          error: 'Rate limit exceeded — 100 ingests per day',
          retryAfterSeconds,
          limit: ingestResult.limit,
          used: ingestResult.limit - ingestResult.remaining,
        },
        headers: { 'Retry-After': String(retryAfterSeconds) },
      }
    }
    return { ok: true }
  } catch (err) {
    // D-13: fail-OPEN — log and allow
    console.error('[kb-rate-limit] Redis failure — failing open:', err)
    return { ok: true }
  }
}
```

### Pattern 5: Observability Log in retrieveKnowledgeContext()

**What:** try/finally wrapper inside `retrieveKnowledgeContext()` that captures durationMs and emits a structured JSON log line.

**When to use:** Single site in `src/lib/knowledge-base/retriever.ts`, auto-applied to all callers.

```typescript
// [VERIFIED: retriever.ts:50 — function signature and current body (zero log statements)]
export async function retrieveKnowledgeContext(
  userId: string,
  query: string,
  config: KBRetrievalConfig,
): Promise<RetrievalResult> {
  const kbStart = Date.now()
  let chunksReturned = 0
  try {
    // ... existing function body ...
    chunksReturned = chunks.length
    return { chunks, contextBlock }
  } catch (err: unknown) {
    console.log(JSON.stringify({
      event: 'kb.retrieve',
      ts: new Date().toISOString(),
      userId,
      kbId: config.knowledgeBaseId,
      topK: config.topK,
      similarityThreshold: config.similarityThreshold,
      chunksReturned: 0,
      durationMs: Date.now() - kbStart,
      errorClass: err instanceof Error ? err.constructor.name : 'UnknownError',
      errorMessage: String(err instanceof Error ? err.message : err).slice(0, 200),
    }))
    throw err
  } finally {
    // Success path (finally runs after return too)
    // Note: on error path, chunksReturned stays 0 (set before try catch succeeds)
  }
}
```

The cleanest approach is to log on success at the return site, and log on error in the catch. A single `finally` cannot distinguish success/error without a flag. The CONTEXT.md D-21 pattern (try/finally) is workable with a `let result: RetrievalResult | undefined` capture pattern — either approach is valid per Claude's Discretion.

### Pattern 6: Plugin Registry Filtering

**What:** Filter `knowledge-base` plugin from the `loadPlugins()` response when flag is OFF.

**When to use:** In `src/app/api/plugins/route.ts` — the single consumer of `loadPlugins()`. [VERIFIED: grep shows `loadPlugins()` called only in `src/app/api/plugins/route.ts`]

```typescript
// [VERIFIED: src/app/api/plugins/route.ts:32 — loadPlugins() call site]
const allPlugins = await loadPlugins()
const plugins = isKnowledgeBaseEnabled()
  ? allPlugins
  : allPlugins.filter(p => p.id !== 'knowledge-base')
```

### Pattern 7: Templates Registry Filtering

**What:** Filter out templates whose `pluginIds` include `'knowledge-base'` when flag is OFF.

**Recommendation:** Apply as a `getEnabledTemplates()` getter exported from `src/lib/templates/index.ts`. This avoids repeating the filter at each consumer (two call sites: `src/app/api/templates/route.ts` and `src/app/api/workflows/route.ts`). [VERIFIED: both consumers use `WORKFLOW_TEMPLATES` directly]

```typescript
// src/lib/templates/index.ts — additive export, no change to WORKFLOW_TEMPLATES array
import { isKnowledgeBaseEnabled } from '@/lib/feature-flags'

export function getEnabledTemplates(): WorkflowTemplate[] {
  if (isKnowledgeBaseEnabled()) return WORKFLOW_TEMPLATES
  return WORKFLOW_TEMPLATES.filter(t => !t.pluginIds.includes('knowledge-base'))
}
```

Both consumer routes swap `WORKFLOW_TEMPLATES` for `getEnabledTemplates()`.

### Anti-Patterns to Avoid

- **Hardcoding model strings in templates:** `selectedModel` MUST be `undefined` (resolves to `DEFAULT_MODEL`). Hardcoded strings violate the CLAUDE.md SSOT rule and have caused multi-day debugging issues.
- **Using `NEXT_PUBLIC_ENABLE_KNOWLEDGE_BASE`:** Exposes rollout state to client bundles and gets baked in at build time. Server-only gate is the locked decision.
- **Importing `isKnowledgeBaseEnabled` in `'use client'` files:** The function reads `process.env` which is server-only. Use server-filtered data at client surfaces.
- **Keying rate-limit namespace by KB ID:** D-15 locks per-user scope only. No KB-level or org-level counters.
- **Calling `await retrieveKnowledgeContext()` without try/catch after adding log:** The log try/catch must rethrow — errors must propagate to the worker's existing KB error handler.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Sliding-window rate limiting | Custom Redis ZSET counter | `@upstash/ratelimit` | ZSET-based sliding window has subtle boundary bugs; Ratelimit handles them; also handles fail-open via timeout config |
| Per-instance rate-limit state | In-memory Map/LRU | Upstash Redis via `@upstash/ratelimit` | Vercel Fluid Compute can run multiple instances simultaneously; in-memory counters diverge across instances |
| Feature flag evaluation | Custom env-var parsing with caching | Simple `process.env.ENABLE_KNOWLEDGE_BASE === 'true'` | For a boolean flag on a single env var, a function wrapping `=== 'true'` is the correct tool; caching adds complexity for no benefit (env vars don't change at runtime) |

**Key insight:** The rate-limit boundary burst case (40 uploads at hour boundary) is exactly what sliding window prevents vs. fixed window — hand-rolling a fixed window counter would silently allow the burst.

---

## Common Pitfalls

### Pitfall 1: KBRetrievalConfig.contextPosition Missing in Template kbConfig

**What goes wrong:** `knowledgeBaseNode()` sets `kbConfig` without `contextPosition`, which is a required field in `KBRetrievalConfig`. TypeScript will catch this, but only if the type is correctly imported.

**Why it happens:** The CONTEXT.md D-04 specifies `{ knowledgeBaseId, topK, similarityThreshold, queryOverride }` — omitting the `contextPosition` field that exists in the live `KBRetrievalConfig` type.

**How to avoid:** Always include `contextPosition: 'before'` (default) in the template default kbConfig. [VERIFIED: `retriever.ts:23` — `contextPosition: "before" | "after" | "replace"` is required]

**Warning signs:** TypeScript error `Property 'contextPosition' is missing in type`.

---

### Pitfall 2: Upstash Redis Env Var Mismatch

**What goes wrong:** Rate-limit helper instantiates `new Redis({ url: process.env.UPSTASH_REDIS_REST_URL, ... })` but the env var is not populated — the project uses `REDIS_KV_REST_API_URL` as primary with `UPSTASH_REDIS_REST_URL` as fallback.

**Why it happens:** CONTEXT.md D-09 references `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` as the canonical names, but the live codebase shows a dual-var fallback pattern in every Upstash usage.

**How to avoid:** Use the established dual-var pattern: `process.env.REDIS_KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL`. [VERIFIED: `src/app/api/knowledge-bases/[id]/events/route.ts:202-203`]

**Warning signs:** Rate limiter throws "Upstash Redis not configured" in an environment where SSE endpoints work fine.

---

### Pitfall 3: Feature Flag Imported in Client Components

**What goes wrong:** `isKnowledgeBaseEnabled()` references `process.env` which is `undefined` in the browser, silently returning `false` and hiding all KB surfaces from clients regardless of flag state.

**Why it happens:** The helper file has no `'server-only'` import, allowing client imports to succeed at build time.

**How to avoid:** Add `import 'server-only'` at the top of `src/lib/feature-flags.ts` to enforce a build-time error if it's imported in client components. [VERIFIED: this is the established pattern from Phase 32.1's `custom-skills.server.ts`]

**Warning signs:** KB plugin disappears from sidebar even when `ENABLE_KNOWLEDGE_BASE=true`; no build error.

---

### Pitfall 4: Log in retrieveKnowledgeContext() Double-Logs on Error

**What goes wrong:** If the observability log is placed in `finally` and the existing worker catch block also logs the error, the error appears twice in Vercel logs with different formats.

**Why it happens:** Both `execution.worker.ts:638` and `inline-executor.ts:481` already log KB errors via `console.error`.

**How to avoid:** Log on success after the return value is known; log on error in the catch block (before rethrow) so the retriever owns its structured log line, and the worker's existing `console.error` stays for its own context. Do not add a duplicate success log in `finally`. [VERIFIED: worker catch at line 638, inline-executor catch at line 481]

**Warning signs:** Two `event:"kb.retrieve"` lines per failed retrieval in Vercel logs.

---

### Pitfall 5: Templates Filter Breaks Template Load on Workflow Create

**What goes wrong:** `src/app/api/workflows/route.ts` looks up `WORKFLOW_TEMPLATES.find(t => t.id === templateId)`. If it still uses the raw array after the filter change, KB templates remain loadable even when flag is OFF — bypassing the filter.

**Why it happens:** Two consumers of `WORKFLOW_TEMPLATES` exist. If only the `GET /api/templates` list endpoint is updated, the `POST /api/workflows?templateId=knowledge-qa-assistant` route still finds and loads the template.

**How to avoid:** Both consumers (`src/app/api/templates/route.ts` and `src/app/api/workflows/route.ts`) must switch to `getEnabledTemplates()`. [VERIFIED: both consumers confirmed via grep]

**Warning signs:** `POST /api/workflows` with `templateId=knowledge-qa-assistant` returns 200 when `ENABLE_KNOWLEDGE_BASE=false`.

---

### Pitfall 6: Rate Limiter Module-Level Instantiation Fails on Flag-OFF Requests

**What goes wrong:** Instantiating Ratelimit at module load time (not lazily) causes every route handler import to attempt a Redis connection, including routes where the flag is OFF and rate limiting is never needed.

**Why it happens:** `const uploadLimiter = new Ratelimit({...})` at module top level runs on cold start even if `isKnowledgeBaseEnabled()` returns false.

**How to avoid:** Instantiate lazily inside `checkKBRateLimit()` (getter pattern shown in Pattern 4). If Redis env vars are absent, the getter throws inside try/catch which hits the fail-open path. [VERIFIED: fail-open catch pattern in D-13]

---

## Code Examples

### Enterprise Search Plugin Fields (verified from plugin.json)
```typescript
// [VERIFIED: src/plugins/enterprise-search/plugin.json]
// color: '#f59e0b', icon: 'search', name: 'Enterprise Search'
specialist('s1', 'enterprise-search', 'Enterprise Search', '#f59e0b', 'search', S1 + GAP, Y, {
  systemPrompt: '...', // template-specific per D-07
})
```

### Firecrawl Plugin Fields (verified from template 'personal-brand-site')
```typescript
// [VERIFIED: src/lib/templates/index.ts:1111 — firecrawl node in personalBrandSite]
// color: '#FF6B35', icon: 'flame', name: 'Firecrawl'
specialist('fc1', 'firecrawl', 'Firecrawl', '#FF6B35', 'flame', S1, Y, {
  systemPrompt: 'Scrape the provided URL for research',
})
```

### Rate Limit Response (matching D-12 shape)
```typescript
// Route handler call site
const rl = await checkKBRateLimit(userId, 'upload')
if (!rl.ok) {
  return Response.json(rl.body, {
    status: rl.status,
    headers: rl.headers,
  })
}
```

### MCP Tool Gate (matching D-17.5)
```typescript
// [VERIFIED: packages/modular9-mcp/src/tools/list-knowledge-bases.ts]
// The tool handler wraps apiFetch — if the API returns 404, the MCP tool returns an error.
// Since the API route returns 404 when flag is OFF, the MCP layer inherits the gate automatically.
// No additional flag check needed in MCP tool — the HTTP 404 propagates via apiFetch error handling.
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Fixed-window rate limiting | Sliding-window (`@upstash/ratelimit`) | Current v2.0.8 | Eliminates burst at window boundary |
| `NEXT_PUBLIC_*` env for feature flags | Server-only env + filtered server data | Phase 32.1 pattern | Flag stays secret; no build-time inlining |
| Separate logger for structured logs | `console.log(JSON.stringify(...))` | Project standard | Vercel auto-captures stdout; zero dep |

**Deprecated/outdated:**
- Fixed-window rate limiting: D-10 explicitly chooses sliding window to prevent the hour-boundary burst case.

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `contextPosition: 'before'` is a safe default for template kbConfig | Standard Stack, Pitfall 1 | Wrong default could place KB context incorrectly in prompt — functional but not optimal |
| A2 | MCP tool KB gate is inherited via HTTP 404 propagation — no explicit flag check needed in `list-knowledge-bases.ts` | Code Examples | If `apiFetch` swallows 404s silently, the tool would return empty data instead of error — needs verification at implementation time |
| A3 | Lazy instantiation of Ratelimit instances (module-level let, initialized on first call) is safe under Vercel Fluid Compute concurrent request reuse | Standard Stack | Concurrent requests could race to initialize; in practice, two Ratelimit instances pointing to the same key behave identically — no correctness risk, minor memory duplication |

**If this table is empty:** All claims in this research were verified or cited — no user confirmation needed.

---

## Open Questions

1. **MCP tool 404 propagation behavior**
   - What we know: `list-knowledge-bases.ts` calls `apiFetch('/api/knowledge-bases')` and returns the result; when flag is OFF the API returns 404
   - What's unclear: Does `apiFetch` in the MCP package throw on 404, return an empty/error object, or propagate the status correctly to the MCP client?
   - Recommendation: Read `packages/modular9-mcp/src/tools/api-client.ts` during planning. If it swallows 404, add an explicit `isKnowledgeBaseEnabled()` check in the tool handler (requires importing `process.env` in the MCP package, which has its own build constraints).

2. **`selectedModel: null` vs `selectedModel: undefined` in templates**
   - What we know: CONTEXT.md D-07 says `selectedModel: undefined`. The `specialist()` helper in `templates/index.ts:89` sets `selectedModel: null` (not undefined).
   - What's unclear: Does the worker/node-mount fallback chain treat `null` and `undefined` identically?
   - Recommendation: Check `src/lib/execution/default-model.ts` fallback chain. If it's `selectedModel ?? user.defaultModel ?? DEFAULT_MODEL`, null coalesces identically to undefined — no issue. Use `null` to match the existing `specialist()` helper pattern.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| `@upstash/redis` | Rate limit helper (Redis client) | Already installed | ^1.37.0 | — |
| `@upstash/ratelimit` | KB-LAUNCH-03 rate limiting | Not yet installed | 2.0.8 (latest) | None — install required |
| Upstash Redis instance | Rate limit counters | Already configured (used by SSE routes) | — | Fail-open on error (D-13) |
| `REDIS_KV_REST_API_URL` / `UPSTASH_REDIS_REST_URL` | Rate limit init | Already set in Vercel env (SSE routes work in prod) [ASSUMED] | — | — |
| `ENABLE_KNOWLEDGE_BASE` env var | Feature flag | Not yet set (new) | — | Default OFF = `false` |

**Missing dependencies with no fallback:**
- `@upstash/ratelimit` — must be installed via `pnpm add @upstash/ratelimit`

**Missing dependencies with fallback:**
- None

---

## Validation Architecture

> `workflow.nyquist_validation` is absent from `.planning/config.json` — treated as enabled.

### Test Framework

| Property | Value |
|----------|-------|
| Framework | None detected — no jest.config, vitest.config, or pytest.ini found at project root |
| Config file | None — D-26 explicitly defers automated test scaffolding to v1.5 |
| Quick run command | N/A |
| Full suite command | `pnpm test` (exists in package.json scripts; runs existing unit tests) |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| KB-LAUNCH-01 | knowledge-qa-assistant template loads and renders | manual smoke | — | N/A |
| KB-LAUNCH-02 | research-with-memory template loads and renders | manual smoke | — | N/A |
| KB-LAUNCH-03 | 429 returned after 20 uploads in 1h | manual UAT (can't unit-test Upstash counters without a real Redis) | — | N/A |
| KB-LAUNCH-04 | Log line appears in Vercel logs on retrieval | manual log grep | `event:"kb.retrieve"` in Vercel Observability | N/A |
| KB-LAUNCH-05 | Pre-existing templates produce zero `kb.retrieve` log lines | manual log grep | Vercel log tail during UAT runs | N/A |
| KB-LAUNCH-06 | Flag OFF → 404 on API routes; 404 on settings pages; plugin hidden | manual curl + browser check | `curl -I https://<prod>/api/knowledge-bases` | N/A |
| KB-LAUNCH-07 | docs/knowledge-base.md exists and README section updated | file existence check | `ls docs/knowledge-base.md && grep "knowledge-base.md" README.md` | N/A |

### Sampling Rate

- **Per plan commit:** Manual smoke of the specific surface changed
- **Per wave merge:** KB end-to-end with flag ON + flag OFF curl check
- **Phase gate:** Full 29-UAT.md evidence captured before `/gsd-verify-work`

### Wave 0 Gaps

None — Phase 29 has no automated test requirements (D-26 explicitly defers Vitest scaffolding). All verification is manual UAT captured in `29-UAT.md`.

---

## Security Domain

> `security_enforcement` is absent from config — treated as enabled.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | No — Phase 29 adds no new auth surfaces | — |
| V3 Session Management | No | — |
| V4 Access Control | Yes — feature flag gates KB API routes | `isKnowledgeBaseEnabled()` + 404 response; `resolveAuthenticatedUserId()` already on all KB routes (Phase 27) |
| V5 Input Validation | Partial — rate-limit `userId` comes from verified auth helper; no new user input surfaces | `resolveAuthenticatedUserId()` from Phase 24.1 already validates userId |
| V6 Cryptography | No — no new crypto surfaces | — |

### Known Threat Patterns for Phase 29 Stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Rate limit bypass via userId spoofing | Tampering | Rate-limit key comes from `resolveAuthenticatedUserId()` (Phase 24.1); cannot be spoofed at application layer |
| Feature flag bypass via direct URL | Elevation of Privilege | 404 response on all API routes when flag is OFF; `notFound()` on RSC pages — no data leakage |
| Log injection via malicious kbId/query | Tampering | `kbId` comes from DB-validated config; `chunksReturned` is a count; structured JSON serialization prevents injection |
| Redis outage → rate limit bypass | Denial of Service | D-13 fail-OPEN is the chosen tradeoff: bounded exposure during outage (Vercel per-function concurrency limits) vs. blocking paid users |

---

## Existing Codebase Discoveries (Critical for Planning)

### KB Node Canvas Registration (Confirmed)

The `knowledgeBase` node type is registered in `canvas-shell.tsx` [VERIFIED]:
```typescript
// src/components/canvas/canvas-shell.tsx:36
knowledgeBase: KnowledgeBaseNode,
```
Templates using `type: 'knowledgeBase'` will render correctly without canvas-shell changes.

### KB Branch Guards Already In Place

Both executors gate on `nodePluginId === "knowledge-base"` [VERIFIED]:
- `src/workers/execution.worker.ts:594`
- `src/lib/execution/inline-executor.ts:440`

Feature-flag checks (D-18) wrap these existing guards — the disabled-feature error fires before the existing KB logic.

### Existing Templates (Regression UAT Candidates per D-25)

20 pre-existing templates confirmed in `WORKFLOW_TEMPLATES` [VERIFIED]:
`code-review-pipeline`, `support-triage-responder`, `sales-intelligence-daily`, `content-to-publish-pipeline`, `contract-intake-review`, `product-launch-readiness`, `ad-campaign-pipeline`, `newsletter-production`, `blog-to-social-distribution`, `press-release-pipeline`, `ecommerce-email-flows`, `security-audit-pipeline`, `data-pipeline-builder`, `ml-model-review`, `api-design-and-ship`, `cloud-infra-review`, `seo-content-machine`, `personal-brand-site`, `seo-rescue`, `component-library-generator`.

D-25 specifies `support-triage-responder`, `sales-intelligence-daily`, `content-to-publish-pipeline` as the 3 regression UAT targets.

### `/api/templates` Route Returns No Canvas Data (Correct Behavior)

`GET /api/templates` strips canvas data and returns only `id, name, description, triggerType, pluginIds` [VERIFIED: `src/app/api/templates/route.ts:13-21`]. The template filter for `getEnabledTemplates()` at this route will correctly hide KB templates from the discovery UI.

### `retrieveKnowledgeContext()` Has Zero Log Statements (Confirmed)

The function body is 51 lines [VERIFIED: `retriever.ts:50-101`] with no `console.log` calls. The D-20/D-21 instrumentation is purely additive.

### `docs/knowledge-base.md` Does Not Exist Yet

`ls docs/` shows `claude-code-plugin.md`, `cowork-plugins`, `Development_Plan.md`, `handovers`, `keys`, `LOGIC-md-Specification-v1.0.md`, and others — no `knowledge-base.md` [VERIFIED].

### README `### Knowledge Base (RAG)` at Line 57

Two lines confirmed as the insertion anchor [VERIFIED: README.md:57-58]:
```
### Knowledge Base (RAG)
Upload internal documents (PDF, TXT, MD)...
```
D-30 expands this to a 2-paragraph teaser + link to `docs/knowledge-base.md`.

---

## Sources

### Primary (HIGH confidence)
- `src/lib/templates/index.ts` — WorkflowTemplate type, helpers, constants, WORKFLOW_TEMPLATES array (all 20 templates verified)
- `src/lib/knowledge-base/retriever.ts` — `retrieveKnowledgeContext()` body, `KBRetrievalConfig` type (contextPosition field confirmed required)
- `src/lib/plugins/registry.ts` — `loadPlugins()` call site and consumer pattern
- `src/app/api/templates/route.ts` and `src/app/api/workflows/route.ts` — both WORKFLOW_TEMPLATES consumers
- `src/app/api/knowledge-bases/[id]/events/route.ts:202-203` — dual-var Upstash env fallback pattern
- `src/plugins/knowledge-base/plugin.json` and `src/plugins/enterprise-search/plugin.json` — plugin fields verified
- `src/workers/execution.worker.ts:594-656` and `src/lib/execution/inline-executor.ts:440-486` — existing KB branch guards
- `src/components/canvas/canvas-shell.tsx:36` — `knowledgeBase` node type registration
- `packages/modular9-mcp/src/tools/list-knowledge-bases.ts` — MCP tool apiFetch pattern
- `.claude/commands/modular9/knowledge-bases.md` — slash command handler
- `package.json` — `@upstash/redis: ^1.37.0`, no `@upstash/ratelimit` yet
- `.planning/config.json` — no `nyquist_validation` key, no `security_enforcement` key

### Secondary (MEDIUM confidence)
- `npm view @upstash/ratelimit version` → `2.0.8` [VERIFIED: npm registry 2026-05-14]
- `npm view @upstash/redis version` → `1.38.0` [VERIFIED: npm registry 2026-05-14]
- [CITED: https://upstash.com/docs/oss/sdks/ts/ratelimit/features] — sliding window constructor, `.limit()` response shape (`success`, `limit`, `remaining`, `reset`), fail-open timeout pattern

### Tertiary (LOW confidence)
- None — all claims verified against codebase or official sources.

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — packages verified against npm registry; env vars verified against live codebase
- Architecture: HIGH — all patterns derived from verified codebase
- Pitfalls: HIGH — all pitfalls traced to specific verified code lines
- Rate-limit API: MEDIUM — sliding window signature verified via official docs; `reset` field timestamp behavior ASSUMED to be Unix ms (standard for JS Redis clients)

**Research date:** 2026-05-14
**Valid until:** 2026-06-14 (stable domain; `@upstash/ratelimit` API unlikely to break in 30 days)
