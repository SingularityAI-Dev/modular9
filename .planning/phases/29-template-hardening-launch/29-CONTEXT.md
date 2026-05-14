# Phase 29: Template + Hardening + Launch - Context

**Gathered:** 2026-05-14
**Status:** Ready for planning

<domain>
## Phase Boundary

Ship the launch wrapper for the Knowledge Base feature so v1.5 can flip on for users: two pre-wired discoverable templates that exercise KB retrieval, per-user rate limits that protect Neon storage + NIM embedding spend, a structured observability log line on every retrieval call for tuning, manual regression evidence that the KB branch is isolated to `pluginId === "knowledge-base"`, an environment-variable feature flag (`ENABLE_KNOWLEDGE_BASE`) that gates the full surface area, a staged rollout sequence (own-account → 48h dogfood → global), and an end-user setup guide. No new schema, no new queues, no new API routes — strictly templates + rate-limit middleware + feature-flag wiring + logging + docs on top of Phases 25–28.

</domain>

<decisions>
## Implementation Decisions

### Templates (KB-LAUNCH-01, KB-LAUNCH-02)

- **D-01:** Two new entries appended to `WORKFLOW_TEMPLATES` in `src/lib/templates/index.ts`:
  - `id: 'knowledge-qa-assistant'`, name "Knowledge Q&A Assistant", `triggerType: 'chat'`, `pluginIds: ['knowledge-base', 'enterprise-search']`, edges `t1 → kb1 → s1`.
  - `id: 'research-with-memory'`, name "Research with Memory", `triggerType: 'chat'`, `pluginIds: ['firecrawl', 'knowledge-base', 'enterprise-search']`, edges `t1 → fc1 → kb1 → s1`.
- **D-02:** Both templates terminate in the `enterprise-search` specialist (closest semantic match in the existing plugin catalog for KB-grounded answer generation). No new specialist plugin is introduced in Phase 29.
- **D-03:** The KB node in templates is constructed as `type: 'knowledgeBase'` (not `type: 'specialist'`) per Phase 28 D-01. Templates require a new helper alongside `trigger()`/`specialist()` — e.g., `knowledgeBaseNode(id, x, y, { kbConfig })` — that produces a `Node` of type `'knowledgeBase'` with the canvas data shape Phase 28 introduced. Helper location: `src/lib/templates/index.ts` (same file as templates, no separate module needed for two call sites).
- **D-04:** Default `kbConfig` baked into both templates: `{ knowledgeBaseId: '', topK: 5, similarityThreshold: 0.7, queryOverride: '' }`. Empty `knowledgeBaseId` is the explicit signal that the user must pick a KB.
- **D-05:** First-load UX when the user has zero KBs: KB node renders with its existing Phase 28 D-04 KB-selector showing the empty state, plus a muted helper banner on the node body — *"Pick a knowledge base or [create one in Settings](/settings/knowledge-bases)"* — and the Run button stays enabled. If the user runs the workflow with `knowledgeBaseId === ''`, the worker fails the KB node fast with a clear error (existing Phase 26/27 KB-missing error path is reused — no new error class). **No auto-creation of a placeholder KB on template load** (rejected to keep template loading a pure-read operation).
- **D-06:** Firecrawl → KB wiring in "Research with Memory": Firecrawl output text becomes the KB node's `nodeInput`, which per Phase 28 D-04 is the retrieval query. **KB stays read-only** — no auto-ingest of Firecrawl output into the KB. "Memory" framing: *"what do I already know about this fresh source"*. Auto-ingest is captured in `<deferred>` as a v1.6 follow-up.
- **D-07:** Default specialist node settings in BOTH templates: `selectedModel: undefined` (resolves to `DEFAULT_MODEL` via the SSOT fallback chain in `src/lib/execution/default-model.ts` per CLAUDE.md), `lookAheadEnabled: false`, template-specific `systemPrompt`:
  - Q&A Assistant terminal node: *"Answer the user's question using only the provided knowledge context. Cite source chunks by their position in the context block. If the context does not cover the question, say so plainly rather than inventing facts."*
  - Research with Memory terminal node: *"Synthesize a brief based on the scraped source and the prior knowledge context. Distinguish what came from the new source vs. what came from memory. Keep it under 200 words unless the user asks for more."*
- **D-08:** Canvas node positions in templates follow the existing pattern (`TX`, `S1`, `GAP` constants in `src/lib/templates/index.ts`) — exact (x,y) for new nodes is **Claude's Discretion** during planning.

### Rate limits (KB-LAUNCH-03)

- **D-09:** New dependency: `@upstash/ratelimit` (current stable). Reuses the existing Upstash Redis instance (env vars `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`) already wired for BullMQ + Phase 28.1 SSE backoff. No new env vars.
- **D-10:** Window semantics — `Ratelimit.slidingWindow(20, '1 h')` for the hourly upload limit and `Ratelimit.slidingWindow(100, '1 d')` for the daily ingest limit. Sliding chosen to prevent the 40-uploads-at-the-hour-boundary burst case.
- **D-11:** Limit scope:
  - `kb:upload:{userId}` → sliding 20/1h, checked **only** on `POST /api/knowledge-bases/[id]/documents` (multipart upload).
  - `kb:ingest:{userId}` → sliding 100/1d, checked on **both** `POST /api/knowledge-bases/[id]/documents` AND `POST /api/knowledge-bases/[id]/url` (URL ingest via Firecrawl). On the upload endpoint, both limiters are evaluated; the upload limiter fires first if hourly cap is hit, otherwise the daily limiter is checked.
- **D-12:** 429 response shape on either limiter hit:
  ```json
  { "error": "Rate limit exceeded — 20 uploads per hour", "retryAfterSeconds": 1234, "limit": 20, "used": 20 }
  ```
  Headers: `Retry-After: <seconds>` (RFC 7231 numeric form) + standard JSON content-type. Status: `429`.
- **D-13:** Redis failure behavior: **fail-OPEN**. If the Upstash call throws (network, auth, downtime), log the error server-side via the standard route-handler error path and ALLOW the request through. Rationale: a Redis incident should not block paid users from uploading documents; the abuse exposure in a Redis outage window is bounded by Vercel's per-function concurrency anyway.
- **D-14:** Enforcement site: a shared helper `checkKBRateLimit(userId, kind: 'upload' | 'url-ingest')` in `src/lib/knowledge-base/rate-limit.ts` (new file). Called at the top of both upload and URL-ingest route handlers, before any DB or Firecrawl work. Helper returns either `{ ok: true }` or `{ ok: false, status: 429, body, headers }` which the route returns directly.
- **D-15:** Counter scope: per-user (the `userId` from the Phase 27 dual-auth helper). No KB-level or org-level scoping in v1.5.

### Feature flag (KB-LAUNCH-06)

- **D-16:** New file `src/lib/feature-flags.ts` exports server-only `isKnowledgeBaseEnabled(): boolean` that returns `process.env.ENABLE_KNOWLEDGE_BASE === 'true'` (any other value, including unset, returns false → feature OFF by default). Default unset = OFF is the safe production starting state.
- **D-17:** Surfaces gated when the flag is OFF:
  1. **API routes** — all handlers under `src/app/api/knowledge-bases/**` call `isKnowledgeBaseEnabled()` at function entry; OFF → `return new Response(null, { status: 404 })`. Covers POST/GET/PATCH/DELETE on KBs, document upload, URL ingest, reindex, status, SSE events.
  2. **Settings pages** — `src/app/(platform)/settings/knowledge-bases/page.tsx` and `.../[id]/page.tsx` call `isKnowledgeBaseEnabled()` at top of the RSC; OFF → `import { notFound } from 'next/navigation'; notFound();`.
  3. **Plugin registry** — the registry that powers the sidebar plugin list (likely `src/lib/plugins/registry.ts` or its loader) filters out the `knowledge-base` plugin when the flag is OFF. Connectors panel + canvas drop handler consume the filtered list, so they inherit the filter automatically.
  4. **Templates registry** — `WORKFLOW_TEMPLATES` consumers (e.g., `/templates` page, Composer suggestions) filter out templates whose `pluginIds` include `'knowledge-base'` when the flag is OFF. Implementation choice: filter at the consumer call sites, or expose a filtered getter `getEnabledTemplates()`.
  5. **MCP server** — Phase 27's `list_knowledge_bases` and `get_knowledge_base` tools check the flag in their handler; OFF → tool returns `not_found` (or the MCP equivalent) rather than 'feature disabled'. Tool registration itself stays so MCP doesn't 404 on tool discovery, but the tools refuse to execute.
  6. **Slash command** — `/modular9:knowledge-bases` checks the flag; OFF → returns *"Knowledge Base feature is currently disabled."*
- **D-18:** Worker behavior for workflows containing a KB node when the flag is OFF: the KB branch in `src/workers/execution.worker.ts` (around line 600) and `src/lib/execution/inline-executor.ts` (around line 446) both call `isKnowledgeBaseEnabled()` at branch entry. OFF → the node fails with a clear error: *"Knowledge Base feature is disabled. Contact your administrator or run this workflow with ENABLE_KNOWLEDGE_BASE=true."* No silent skip (silent skip would corrupt downstream specialist outputs with empty retrieval context).
- **D-19:** Client visibility: **server-only**. No `NEXT_PUBLIC_ENABLE_KNOWLEDGE_BASE`. The sidebar plugin list, templates list, and any other client-rendered surfaces consume server-filtered data. Client code has zero knowledge of the flag — preserves rollout secrecy and avoids the Next.js build-time inlining trap for `NEXT_PUBLIC_*` vars.

### Observability (KB-LAUNCH-04)

- **D-20:** Single instrumentation site: inside `retrieveKnowledgeContext()` in `src/lib/knowledge-base/retriever.ts` (existing function at line ~50, currently has zero log statements). Use a `try/finally` so `durationMs` is captured even when the function throws. Both call sites (`inline-executor.ts:446` and `execution.worker.ts:602`) automatically benefit — no per-call-site duplication.
- **D-21:** Log shape (single JSON line per call, emitted via `console.log(JSON.stringify(...))` — no new logger dependency, Vercel auto-captures stdout):
  ```json
  {
    "event": "kb.retrieve",
    "ts": "2026-05-14T12:34:56.789Z",
    "userId": "<user-id>",
    "kbId": "<kb-id>",
    "topK": 5,
    "similarityThreshold": 0.7,
    "chunksReturned": 3,
    "durationMs": 142
  }
  ```
  On thrown error, append `errorClass: <ConstructorName>` and `errorMessage: <truncated to 200 chars>` so failed retrievals are diagnosable. `chunksReturned: 0` on error path.
- **D-22:** Required fields per KB-LAUNCH-04 (`kbId, topK, chunksReturned, durationMs`) are all present. The three extras (`userId, similarityThreshold, ts`) are useful for cross-user analysis and threshold tuning without adding measurable cost.
- **D-23:** No structured logging library introduced (no pino, no winston). Codebase has zero existing logger dependency; adding one for one call site is premature.

### Regression evidence (KB-LAUNCH-05)

- **D-24:** Evidence captured in `29-UAT.md` (the standard phase UAT artifact) via manual UAT + log grep against deployed prod — matches ROADMAP SC #4 wording verbatim ("confirmed by log inspection and per-template UAT").
- **D-25:** UAT procedure:
  1. With the flag ON in own account, run 3 pre-existing non-KB templates end-to-end: `support-triage-responder`, `sales-intelligence-daily`, `content-to-publish-pipeline` (pick from `src/lib/templates/index.ts`).
  2. Tail Vercel logs for `event:"kb.retrieve"` during each run — expect **zero hits** for all three.
  3. Run the new `knowledge-qa-assistant` template — expect exactly one `event:"kb.retrieve"` log line per execution.
  4. Capture log excerpts + execution IDs in 29-UAT.md as EVIDENCE_5.
- **D-26:** No automated regression test for SC #4 in v1.5 — Vitest worker-mock scaffolding does not exist and is not in scope to build for this phase. Captured as a v1.6 follow-up in `<deferred>`.

### Rollout sequence (KB-LAUNCH-06)

- **D-27:** Three-stage rollout, locked sequence:
  1. **Own account smoke** — Flip `ENABLE_KNOWLEDGE_BASE=true` in the deploying user's Vercel env (per-deployment override or single-user gate via a temporary allowlist not coded in this phase — practically: flip the global env-var, capture timestamp T0). Run both templates end-to-end + the regression UAT (D-25). Capture in 29-UAT.md as EVIDENCE_1.
  2. **48h dogfood window** — Calendar timer from T0 + 48 hours. Acceptance: zero rollback signals during the window. Rollback signals are defined as: (a) any unhandled error spike in retrieval logs above baseline (>1 error per 10 retrievals), (b) any failed ingest rate above 5% over a 6h sliding window, (c) any user-reported issue tagged "knowledge-base". If a signal fires, flip the flag back to false and treat as a Phase 29 gap-closure.
  3. **Global flip** — At T0 + 48h with no signals, the env-var is already global (since the own-account stage used the global env-var). The "global flip" is effectively a state transition — document the timestamp in 29-UAT.md as EVIDENCE_6.
- **D-28:** No per-user allowlist in v1.5. Vercel team-scoped env-var overrides are sufficient for the staged rollout; a userId allowlist is captured in `<deferred>` for v1.6 if multi-user staged rollout becomes a need.

### Docs (KB-LAUNCH-07)

- **D-29:** `docs/knowledge-base.md` is the canonical end-user setup guide. Audience: vibe coders (per PROJECT.md target user). Sections (locked order):
  1. **Overview** — What the KB feature does, when to use it.
  2. **Upload formats + limits** — Supported types (PDF, DOCX, MD, TXT per Phase 25), per-file 4MB Hobby cap, URL ingest via Firecrawl.
  3. **Rate limits** — 20 uploads/hour, 100 ingests/day per user, sliding window, 429 retry semantics.
  4. **Canvas usage** — Drag the KB plugin onto canvas, configure topK / similarityThreshold / optional queryOverride, wire as `chat → KB → Specialist`.
  5. **Templates** — Two pre-wired templates (Knowledge Q&A Assistant, Research with Memory) with screenshots/diagrams of node layout.
  6. **Troubleshooting** — Common errors (missing NVIDIA credential, empty KB, "feature disabled" when flag is OFF, ingest failures, rate-limit hits).
- **D-30:** README "Knowledge Base" section: 2-paragraph teaser at an appropriate location (likely under Features or near the existing "Knowledge Base (RAG)" reference at README.md:57) + a link to `docs/knowledge-base.md`. Do not duplicate the full guide in README.

### Claude's Discretion

- Exact (x,y) coordinates of nodes in both templates (follow existing TX/S1/GAP pattern).
- Helper function signature for `knowledgeBaseNode()` in `src/lib/templates/index.ts` (parameters list, default-arg patterns).
- Exact placement of the README "Knowledge Base" section (relative to existing TOC).
- Whether the templates registry filter is exposed as `getEnabledTemplates()` or applied inline at each consumer.
- Exact wording of the empty-KB helper banner text on the KB node body (per D-05).
- Whether the worker disabled-feature error (D-18) is a new error class or a generic Error with a known message string.
- Whether to also log a `kb.retrieve.error` event separately, or rely on `event: "kb.retrieve"` with `errorClass` field (D-21 picks the latter as default; planner can revisit).

### Folded Todos

None — no pending todos matched Phase 29 scope at discuss time.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase scope + requirements
- `.planning/ROADMAP.md` §301–312 — Phase 29 goal, 5 success criteria, KB-LAUNCH-01..07 requirement set
- `.planning/REQUIREMENTS.md` (KB-LAUNCH section) — KB-LAUNCH-01..07 requirement definitions, phase mapping
- `.planning/PROJECT.md` §10–32 — v1.5 milestone scope, target user (vibe coders), out-of-scope list, current state

### Phase 28 contracts this phase consumes (LOCKED — must not change)
- `.planning/phases/28-canvas-integration-settings-ui/28-CONTEXT.md` D-01 (KB node type `'knowledgeBase'`), D-04 (default kbConfig: topK=5, similarityThreshold=0.7, queryOverride optional), D-05 (queryOverride falls back to nodeInput), D-06 (worker query computation)
- `src/components/canvas/canvas-shell.tsx:29–36` — `nodeTypes` registry where `knowledgeBase` is registered

### Phase 27 contracts this phase consumes (LOCKED)
- `.planning/phases/27-rest-api-mcp-slash-command/27-CONTEXT.md` — KB REST contract (routes to rate-limit per D-11), dual-auth helper (provides `userId` for D-14/D-15), MCP tools `list_knowledge_bases` + `get_knowledge_base` to gate per D-17.5, `/modular9:knowledge-bases` slash command to gate per D-17.6
- Phase 27 explicitly punted to Phase 29: rate-limit (KB-LAUNCH-03), feature flag (KB-LAUNCH-06), templates (KB-LAUNCH-01/02)

### Phase 26 contracts (kb_documents status state machine)
- `.planning/phases/26-document-ingestion-queue-worker-handler/26-CONTEXT.md` — KBProgressEvent + status transitions (relevant only to rollback-signal D-27.2 definition)

### Phase 25 contracts (retriever signature)
- `.planning/phases/25-embedding-ingestion-engine-alignment/25-CONTEXT.md` — `retrieveKnowledgeContext()` signature, `KBRetrievalConfig` type contract

### Code anchors (existing patterns + integration points)
- `src/lib/templates/index.ts:1–80` — WorkflowTemplate type, trigger()/specialist() helpers, WORKFLOW_TEMPLATES array (append two new entries per D-01)
- `src/lib/templates/index.ts:214–270` — reference template with chat trigger → connector → specialist (pattern to mirror)
- `src/lib/knowledge-base/retriever.ts:50–110` — `retrieveKnowledgeContext()` function body (instrument per D-20/D-21)
- `src/lib/execution/inline-executor.ts:49,446` — KB import + call site (touched only by feature-flag guard per D-18)
- `src/workers/execution.worker.ts:43,602` — KB import + call site (touched only by feature-flag guard per D-18)
- `src/app/api/knowledge-bases/**` — all KB route handlers (gate per D-17.1, rate-limit per D-14 on upload/url endpoints)
- `src/app/(platform)/settings/knowledge-bases/page.tsx` + `.../[id]/page.tsx` — Phase 28 RSC pages (gate per D-17.2)
- `src/lib/plugins/registry.ts` — plugin loader/registry (filter `knowledge-base` per D-17.3)
- `src/plugins/knowledge-base/plugin.json` — KB plugin manifest (filter target for D-17.3)
- `src/lib/execution/default-model.ts` — DEFAULT_MODEL SSOT (template defaults per D-07 — DO NOT hardcode model strings per CLAUDE.md)
- `src/lib/composer/constants.ts` — COMPOSER_EXAMPLES (already touched by Phase 28 D-22; Phase 29 does not add more here)
- `README.md:55–58` — existing "Knowledge Base (RAG)" reference (where the new section per D-30 lands nearby)
- Upstash Redis env vars: `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (already configured per Phase 28.1)

### External docs to consult during planning
- `@upstash/ratelimit` package docs — sliding window semantics, fail-open patterns, Retry-After header conventions (latest stable)
- Vercel logs grep behavior — for D-25 regression UAT procedure (event:"kb.retrieve" search syntax in Vercel Observability)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets

- **Templates infrastructure** (`src/lib/templates/index.ts`): WorkflowTemplate type, trigger()/specialist() helpers, edge()/logic() helpers, position constants (TX, S1, GAP). Adding two templates is purely additive — append to WORKFLOW_TEMPLATES.
- **Upstash Redis** (existing env vars + BullMQ + Phase 28.1 SSE backoff): rate-limit counters reuse this instance; no new infra.
- **retrieveKnowledgeContext()** in `src/lib/knowledge-base/retriever.ts:50` — single instrumentation point that fans out to both worker and inline executor; minimal change for observability.
- **Phase 27 dual-auth helper** (resolveAuthenticatedUserId / resolveSessionUserId in `src/lib/auth/*`): provides the `userId` for rate-limit keys and observability log lines.
- **Phase 28 KB node + KB selector + RSC pages**: all surfaces that need feature-flag gating already exist; Phase 29 adds the gate, doesn't build new UI.

### Established Patterns

- **No shared logger**: codebase uses `console.log`/`console.error` exclusively. Observability decision (D-21/D-23) follows the established pattern — structured `console.log(JSON.stringify(...))`, no new dep.
- **No existing feature flags**: zero `process.env.ENABLE_*` patterns in `src/`. Phase 29 introduces the first one via the shared helper in `src/lib/feature-flags.ts` (D-16).
- **DEFAULT_MODEL SSOT chain** (`src/lib/execution/default-model.ts`): templates set `selectedModel: undefined` and let the runtime resolve to DEFAULT_MODEL. **Never hardcode model strings** (CLAUDE.md gotcha).
- **Server-only feature gates**: pattern matches the Phase 32.1 server-only DESIGN_MD precedent — keep gate logic out of client bundles.
- **Atomic commit-and-push** (CLAUDE.md): each plan in Phase 29 should land as a commit + push pair.

### Integration Points

- **Templates registry consumers**: `/templates` page (likely under `src/app/(platform)/templates/` or composer), Composer suggestion list (`src/lib/composer/constants.ts`). Both inherit feature-flag filtering via the templates getter pattern (D-17.4).
- **Plugin registry consumers**: sidebar (`src/components/canvas/sidebar` or equivalent), connectors panel (`src/components/canvas/connectors-panel.tsx`), canvas drop handler (`src/components/canvas/canvas-shell.tsx:182–230`). All inherit feature-flag filtering via the plugin registry filter (D-17.3).
- **API route handlers**: every file under `src/app/api/knowledge-bases/**` needs the gate at function entry (D-17.1) + the rate-limit helper at the upload/url routes (D-14).
- **Worker + inline executor**: KB branch entries get the flag check (D-18) — single point in each file.
- **MCP server + slash command** (Phase 27 outputs): the KB tools and the `/modular9:knowledge-bases` command get the flag check at handler entry (D-17.5/6).

</code_context>

<specifics>
## Specific Ideas

- The empty-KB UX banner copy is intentionally informal — *"Pick a knowledge base or [create one in Settings](/settings/knowledge-bases)"* — to match the vibe-coder tone (PROJECT.md target user).
- The 429 response shape (D-12) is modeled after standard Vercel API conventions: human-readable `error` + machine-readable `retryAfterSeconds` + `Retry-After` header for compliant clients.
- Rollout rollback signal definitions (D-27.2) are conservative: any of three conditions triggers, no quorum.
- "Research with Memory" framing keeps KB read-only intentionally — the value proposition is *"I have memory; check what I know about this new thing"* rather than *"learn from this new thing"*. The auto-ingest path is a different mental model and belongs in v1.6 if at all.

</specifics>

<deferred>
## Deferred Ideas

- **Auto-ingest of Firecrawl output into KB** — natural follow-up to the "Research with Memory" template; would expand the KB canvas node to support a write mode. v1.6 candidate.
- **Automated regression test for SC #4** — Vitest worker-mock scaffolding to assert the KB branch is never entered for non-KB pluginIds. v1.6 candidate; v1.5 ships with manual UAT (D-25).
- **Per-user allowlist for staged rollout** — `KB_ALLOWED_USER_IDS` env var or DB-backed allowlist. v1.6 candidate if multi-tier rollout becomes a need.
- **Per-KB or per-org rate limits** — v1.5 ships per-user only (D-15). Higher-tier scoping deferred.
- **Parallel kb_retrieval_log Postgres table for SQL-side analysis** — would enable "top KBs by query volume" queries. Heavier write path; v1.6+.
- **pino or other structured logger** — codebase currently has no logger abstraction; introducing one for a single Phase 29 call site is premature. If multiple phases need structured logging, evaluate as a separate v1.6 phase.
- **Triage the existing prod 500 "Failed to enqueue ingest"** flagged during Phase 27 closure (EVIDENCE_1_6 narrative). May be a Redis-queue path issue surfacing under specific conditions; not in Phase 29 scope but should be cross-referenced from 29-UAT.md if it recurs during the 48h dogfood window.

### Reviewed Todos (not folded)

None — no pending todos matched Phase 29 scope at discuss time.

</deferred>

---

*Phase: 29-template-hardening-launch*
*Context gathered: 2026-05-14*
