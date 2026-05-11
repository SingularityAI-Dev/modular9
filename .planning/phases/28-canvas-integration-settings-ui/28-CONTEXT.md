# Phase 28: Canvas Integration + Settings UI - Context

**Gathered:** 2026-05-11
**Status:** Ready for planning

<domain>
## Phase Boundary

Ship the user-facing surface for the Knowledge Base feature: a dedicated KB canvas node component wired into the canvas-shell node registry, a node config panel persisting `kbConfig: KBRetrievalConfig` on node data, and bootstrapped Settings pages under `src/app/(platform)/settings/knowledge-bases/` that consume the Phase 27 REST + SSE endpoints to create / rename / delete KBs, upload files, ingest URLs, watch live status badges, and inspect chunks read-only. Composer gains one new example prompt. One tiny additive worker patch is in scope (a single-line read of `kbConfig.queryOverride`); no other worker, schema, queue, or API-route changes ship in Phase 28 — those landed in Phases 25–27.

</domain>

<decisions>
## Implementation Decisions

### KB canvas node component

- **D-01:** Register a new `knowledgeBase` node type in `src/components/canvas/canvas-shell.tsx` `nodeTypes` (alongside `specialist`, `trigger`). The `handleDrop` handler branches on `plugin.id === "knowledge-base"` to create a node with `type: "knowledgeBase"` instead of `type: "specialist"`. Keeps KB UX isolated from specialist-node bloat.
- **D-02:** Badge renders with the OKLCH `--muted` token (`bg-muted` class) — overridden at render time inside the new `KnowledgeBaseNode` component. The cyan `#06b6d4` on `src/plugins/knowledge-base/plugin.json` stays as the manifest source of truth and continues to drive sidebar/connectors-panel visuals; only the on-canvas badge diverges to neutral grey per ROADMAP SC #2.
- **D-03:** Status indicator placement, port positions, and node-body content (KB name, doc count) are **Claude's Discretion** — match the visual weight of existing connector-style nodes but adapt to the KB info shown on hover/selection.

### KB node config panel

- **D-04:** Panel fields: KB selector (Select sourced from `GET /api/knowledge-bases`), `topK` (number input, default `5`), `similarityThreshold` (number input, default `0.7`), optional `queryOverride` (text input). `KBRetrievalConfig.contextPosition` is **hidden** and auto-set to `"before"`. Rationale: ROADMAP SC #2 names only 3 fields + query-override; contextPosition is plumbing, not a primary knob; can be exposed later without schema change.
- **D-05:** `queryOverride` semantics: free-text, used verbatim as the retrieval query if non-empty; falls back to `nodeInput` (current worker behavior) when empty. No templating, no input-port reference.

### Worker contract change (sole runtime change in this phase)

- **D-06:** Extend `KBRetrievalConfig` in `src/lib/knowledge-base/retriever.ts` with `queryOverride?: string`. Patch `src/workers/execution.worker.ts` (around line 595, the existing KB branch) to compute the retrieval query as: `const query = kbConfig.queryOverride?.trim() || nodeInput || ''`. Single line, backwards-compatible (undefined `queryOverride` → identical pre-Phase-28 behavior). Worker patch is logged as a Phase 28 deliverable in PLAN summaries so it's not invisible to reviewers — call it out in the plan that mentions D-06.

### Settings pages

- **D-07:** `/settings/knowledge-bases` (list): React Server Component, server-fetches the KB list. Renders a **3-column responsive card grid** (1 col mobile / 2 col tablet / 3 col desktop). Each card shows name, description (truncated), `documentCount` + `chunkCount` badges, `updatedAt` as relative date, and per-card actions (Open → detail page, Delete → AlertDialog). Create-KB is a `Dialog` triggered from a header CTA.
- **D-08:** `/settings/knowledge-bases/[id]` (detail): RSC, server-fetches the KB + document list (the list query must include each row's `status` per D-15). Page layout: header (KB name, rename action) → upload section (shadcn **Tabs**: "Upload Files" panel with drag-drop zone + multi-file browse; "Add URL" panel with single URL input + ingest button) → document list with per-row status badge + actions (View Chunks → drawer, Reindex, Delete).
- **D-09:** KB delete confirmation: shadcn **AlertDialog** showing exact cascade counts — *"Delete \"{KB name}\"? This will permanently remove {N} documents and {M} chunks. This cannot be undone."* — destructive red Delete button + Cancel default. API call uses `DELETE /api/knowledge-bases/[id]?confirm=true` per Phase 27 D-17.
- **D-10:** Document delete (no API confirm-param required per Phase 27 D-18) still uses the same `AlertDialog` template with smaller-scope copy — *"Delete \"{doc sourceRef}\"? This removes its chunks from the knowledge base."* — **Claude's Discretion** on exact wording.
- **D-11:** Empty states (4 cases — no KBs, no documents, no chunks in viewer, no retrieval results): icon (lucide, ~32px, muted) + bold heading + one-line helper text + primary CTA where applicable. Inline copy, not extracted to a constants file. Copy templates locked: see `<specifics>` below.
- **D-12:** Nav entry: top-level link from `/settings` (the landing page) similar to how `/settings/api-keys` is exposed — **Claude's Discretion** on exact placement (likely in the same section grouping where API Keys lives).

### SSE-driven status badges

- **D-13:** Detail page opens a **single page-level EventSource** to `/api/knowledge-bases/[id]/events` in `useEffect` (client component subtree of the detail page); closes on unmount. One TCP connection per detail page — matches the per-KB scoping of the SSE channel (`kb:<kbId>:events` per Phase 27 D-20).
- **D-14:** Reconnect strategy mirrors `src/hooks/use-execution-stream.ts:321–399` — visibility-aware (pause on `document.visibilityState === "hidden"`, reconnect when visible if last event > 3s stale), `Last-Event-ID` resume header on reconnect (Phase 27 D-21 supports both `Last-Event-ID` header and `?lastEventId=N` query param). Whether to extract a shared `useResourceStream` hook vs duplicate the pattern is **Claude's Discretion** — prefer extraction only if duplication ends up >50 lines.
- **D-15:** Status state container: local React `useState<Record<documentId, status>>` in the detail-page client component subtree. Seeded server-side from each document row's `kb_documents.status` column (the existing column populated by the Phase 26 worker). SSE events arriving deserialize the `KBProgressEvent` payload (Phase 26 shape, consumed per Phase 27 D-19) and merge `{[documentId]: status}` into the map. No Zustand / no react-query / no RSC tag invalidation.
- **D-16:** Badge visual: shadcn `Badge` per status — `queued` = secondary + lucide `Clock`; `processing` = default variant + animated `Loader2` (spin via Tailwind `animate-spin`); `indexed` = success/green + `CheckCircle2`; `failed` = destructive + `AlertCircle`. Status is conveyed by **color + icon + text** (not color alone — accessibility).
- **D-17:** Failed-status retry/reindex affordance, and explicit stream auto-close when all visible docs reach terminal states, are **Claude's Discretion** within the spirit of D-13/D-14.

### Chunk viewer

- **D-18:** Read-only chunk viewer renders as a **right-side drawer** mirroring `src/components/canvas/live-preview-drawer.tsx` (slide-in from right, scrollable, close on Esc / backdrop click). Trigger: "View chunks" button on each document row. Whether to generalize the existing drawer pattern or duplicate it is **Claude's Discretion**.
- **D-19:** Per-chunk row metadata: first ~200 chars of `text` (click row to expand to full chunk text), `sourceRef`, and chunk position within document (e.g., "Chunk 3 of 47"). No similarity score (this is the document-detail viewer, not a retrieval-results inspector). No char-offset spans in v1.5.
- **D-20:** Chunk viewer pagination/virtualization for very large KBs is **Claude's Discretion** — most v1.5 docs will produce tens of chunks; if a single document exceeds ~200 chunks, fall back to a "Showing first 200" notice rather than building infinite scroll in this phase.

### Data fetching strategy

- **D-21:** Both Settings pages are React Server Components performing server-side data fetches (call the same auth helpers + DB queries as `/api/knowledge-bases` routes, OR fetch from those routes — implementation choice during planning). Client mutations (create, upload, URL ingest, delete, reindex) live in client subtrees and call the Phase 27 endpoints, then `router.refresh()` to revalidate the RSC parent. **No SWR / TanStack Query dependency added** — SSE handles real-time freshness on the detail page; the rest is mutation + refresh.

### Composer prompt

- **D-22:** Add the locked example prompt — *"Build me a Q&A workflow that answers from my uploaded PDF"* (verbatim from ROADMAP SC #5 + KB-UI-08) — to `src/lib/composer/constants.ts` `COMPOSER_EXAMPLES`. No other composer changes.

### Multi-file upload concurrency

- **D-23:** Multi-file selection in the "Upload Files" tab enqueues each file with a separate `POST /api/knowledge-bases/[id]/documents` call. Whether requests fire **sequentially** (avoid hammering the 4MB-cap route) or with bounded parallelism (e.g., 3 concurrent) is **Claude's Discretion** — default to sequential for v1.5 simplicity; revisit if UAT reveals real-user upload batches > 5 files.

### Claude's Discretion

- KB node body content (KB name, doc count, selected-KB summary text)
- Node visual port positions + status-indicator placement on the new `KnowledgeBaseNode`
- Per-document delete copy + exact AlertDialog wording
- Nav placement of the "Knowledge Bases" link inside `/settings`
- Whether to extract a shared `useResourceStream` hook from `use-execution-stream.ts`
- Failed-status retry/reindex affordance UX
- Stream auto-close timing when all visible docs are in terminal states
- Drawer generalization vs duplication for the chunk viewer
- Pagination strategy for KBs whose documents have hundreds of chunks
- Multi-file upload concurrency (sequential vs bounded-parallel)

### Folded Todos

None — no pending todos matched Phase 28 scope.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase scope + requirements
- `.planning/ROADMAP.md` §261–272 — Phase 28 goal, 5 success criteria, KB-UI-01..08 requirement set
- `.planning/REQUIREMENTS.md` §48–55 — KB-UI-01..08 requirement definitions
- `.planning/PROJECT.md` §10–28 — v1.5 milestone scope, target user (vibe coders), out-of-scope list

### Phase 27 contracts this phase consumes (LOCKED — must not change)
- `.planning/phases/27-rest-api-mcp-slash-command/27-CONTEXT.md` D-01..D-28 — full KB REST contract, route layout, auth helpers, multipart cap, URL ingest, reindex, SSE channel format (D-19..D-22), error shapes
- `.planning/phases/27-rest-api-mcp-slash-command/27-UAT.md` — live verification evidence; specifically EVIDENCE_2 (KB CRUD), EVIDENCE_3 (URL ingest), EVIDENCE_4 (MCP/slash command), EVIDENCE_6 (SSE)

### Phase 26 SSE event shape this phase deserializes
- `.planning/phases/26-document-ingestion-queue-worker-handler/26-CONTEXT.md` — KBProgressEvent shape (consumed by SSE on detail page), kb_documents.status state machine (queued → processing → indexed | failed)

### Phase 25 type contract (locked surface area)
- `.planning/phases/25-embedding-ingestion-engine-alignment/25-CONTEXT.md` — `retrieveKnowledgeContext()` signature, `KBRetrievalConfig` type contract (Phase 28 adds `queryOverride?: string` as additive extension per D-06)

### Code anchors (existing patterns + integration points)
- `src/lib/knowledge-base/retriever.ts:19–24` — `KBRetrievalConfig` type definition (extend here per D-06)
- `src/workers/execution.worker.ts:594–600` — existing KB branch (worker patch site for D-06: single-line `query` computation)
- `src/components/canvas/canvas-shell.tsx:29–36` — `nodeTypes` registry (add `knowledgeBase` here per D-01)
- `src/components/canvas/canvas-shell.tsx:182–230` — `handleDrop` (branch on `plugin.id === "knowledge-base"` per D-01)
- `src/components/canvas/nodes/specialist-node.tsx:36–57` — `SpecialistNodeData` shape reference for the new `KnowledgeBaseNodeData`
- `src/lib/canvas/store.ts:113–119` — `updateNodeData` (used by KB config panel to persist `kbConfig`)
- `src/hooks/use-execution-stream.ts:321–399` — SSE consumption pattern to mirror per D-14
- `src/components/canvas/live-preview-drawer.tsx` — drawer pattern for D-18
- `src/app/(platform)/settings/api-keys/page.tsx` — settings sub-page template (RSC + back arrow + auth redirect + separator dividers)
- `src/app/(platform)/settings/page.tsx:1–123` — `/settings` landing page nav structure (where the KB link lands per D-12)
- `src/plugins/knowledge-base/plugin.json` — KB plugin manifest (color stays cyan per D-02)
- `src/lib/plugins/packs.ts:255–262` — `CONNECTOR_IDS` (knowledge-base already registered as a connector)
- `src/components/canvas/connectors-panel.tsx:58–66` — Knowledge category in connector panel (already has `knowledge-base` ID)
- `src/lib/composer/constants.ts` `COMPOSER_EXAMPLES` — add D-22 prompt here
- `src/app/globals.css:48–97` — OKLCH theme tokens (`--muted`, `--border`, `--secondary`)

### Phase 27 KB API endpoints to consume
- `src/app/api/knowledge-bases/route.ts` — GET (list) + POST (create)
- `src/app/api/knowledge-bases/[id]/route.ts` — GET (detail) + PATCH (rename) + DELETE (cascade)
- `src/app/api/knowledge-bases/[id]/documents/route.ts` — POST multipart upload
- `src/app/api/knowledge-bases/[id]/documents/url/route.ts` — POST URL ingest
- `src/app/api/knowledge-bases/[id]/documents/[docId]/route.ts` — DELETE
- `src/app/api/knowledge-bases/[id]/documents/[docId]/status/route.ts` — GET (initial state seed alternative)
- `src/app/api/knowledge-bases/[id]/documents/[docId]/reindex/route.ts` — POST
- `src/app/api/knowledge-bases/[id]/events/route.ts` — SSE stream

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets

- **`useExecutionStream` SSE pattern** (`src/hooks/use-execution-stream.ts:321–399`): visibility-aware reconnect + `Last-Event-ID` resume + 3s staleness threshold — mirror this for the KB events consumer per D-14. Whether to extract `useResourceStream` as a shared hook is Claude's Discretion.
- **`LivePreviewDrawer`** (`src/components/canvas/live-preview-drawer.tsx`): drawer pattern (slide-in from right, Esc + backdrop close) — base for the chunk-viewer drawer per D-18.
- **shadcn UI kit** (`src/components/ui/*`): `Dialog`, `AlertDialog`, `Tabs`, `Badge`, `Select`, `Input`, `Textarea`, `Card`, `Separator`, `Button` — all available; no new UI primitives needed.
- **`/settings/api-keys/page.tsx`**: settings sub-page template (RSC, auth check, back arrow to /settings, separators between sections). Mirror this structure for both KB settings pages.
- **`workflow-import-dialog.tsx`**: example of `Dialog` wrapping a file input — useful pattern for the Create KB modal (header + input + footer buttons).
- **`canvas-shell.tsx` `handleDrop`** (lines 182–230): plugin-drop wiring — extend with `if (plugin.id === "knowledge-base") return createKnowledgeBaseNode(plugin)` branch per D-01.

### Established Patterns

- **RSC for `/settings/*` pages**: matches Next.js 15 App Router default; existing sub-pages (api-keys) all server-fetch. Mutations are client components calling API routes then `router.refresh()`. D-21 codifies this for Phase 28.
- **Server-side auth in pages**: `await auth()` then `redirect('/login')` if no session — see `/settings/page.tsx`. Same guard on KB pages.
- **Node type registration**: module-scope `nodeTypes` const in `canvas-shell.tsx:29` to prevent re-mounts. Adding a new node type means appending here + adding the component file under `src/components/canvas/nodes/`.
- **Connector visual treatment**: `connectors-panel.tsx:220–232` uses inline-style `backgroundColor: connector.color` for the connector badge in the sidebar. KB **panel** representation stays cyan (D-02); only the **on-canvas** badge overrides to `bg-muted`.
- **Status state machine** (from Phase 26): `queued → processing → indexed | failed`. UI consumers must handle the terminal-state pair (indexed XOR failed) and the in-flight pair (queued XOR processing).

### Integration Points

- **Canvas store** (`src/lib/canvas/store.ts`): KB node config panel calls `updateNodeData(nodeId, { kbConfig })` exactly the way specialist-node does for its configs. No store changes.
- **Plugin registry** (`src/lib/plugins/packs.ts:262`): `knowledge-base` already in `CONNECTOR_IDS` — no new registration work.
- **Worker** (`src/workers/execution.worker.ts:594–600`): existing KB branch reads `node.data.kbConfig`. D-06 adds one line; the rest of the worker file is untouched.
- **Composer** (`src/lib/composer/constants.ts`): append one prompt to `COMPOSER_EXAMPLES`. Composer page reads from this constants file at module load; no plumbing.

</code_context>

<specifics>
## Specific Ideas

### Empty-state copy (locked)

- **No KBs** — Icon: `lucide.Database`. Heading: *"No knowledge bases yet"*. Helper: *"Create one to ground specialist outputs in your own documents."* CTA: *"Create knowledge base"* (opens the Create dialog).
- **No documents** — Icon: `lucide.FileText`. Heading: *"No documents"*. Helper: *"Upload files or add a URL above to start ingesting content."* No CTA (the affordances are already on the page).
- **No chunks** (chunk viewer for a document mid-ingest or that failed) — Icon: `lucide.Layers`. Heading: *"No chunks indexed yet"*. Helper: *"Chunks appear once ingestion completes. Watch the status badge."* No CTA.
- **No retrieval results** (when a KB node runs against an empty/non-matching KB on canvas) — Icon: `lucide.SearchX`. Heading: *"No matching content"*. Helper: *"Try a different query or lower the similarity threshold."* No CTA in the node context (settings is a separate route).

### Composer prompt copy (locked)

Exact string from ROADMAP SC #5 / KB-UI-08: *"Build me a Q&A workflow that answers from my uploaded PDF"*.

### KB delete confirmation copy (locked template)

> Delete "{KB name}"? This will permanently remove {N} documents and {M} chunks. This cannot be undone.

### Status badge mapping (locked)

| Status | shadcn variant | Icon | Notes |
|--------|----------------|------|-------|
| queued | secondary | `Clock` | static |
| processing | default | `Loader2` | `animate-spin` |
| indexed | success / green-themed | `CheckCircle2` | static |
| failed | destructive | `AlertCircle` | static |

### KB node card body (recommended sketch, Claude's Discretion to refine)

```
┌──────────────────────────────┐
│ 🗄  Knowledge Base   [neutral grey badge]│
├──────────────────────────────┤
│ {Selected KB name or "Pick a KB"}        │
│ topK 5 · threshold 0.7                   │
└──────────────────────────────┘
```

</specifics>

<deferred>
## Deferred Ideas

- **Per-KB theming / `badgeColor` override field** — out of scope; YAGNI for v1.5.
- **Templating in `queryOverride` (`{{input}}`, `{{previous}}`)** — requires a templating contract the worker would have to honor; defer to v1.6 if user demand emerges.
- **Input-port reference for queryOverride source** — redundant with the existing edge model; defer indefinitely.
- **Two-step archive → permanent KB delete** — requires schema change (archived flag + retention cron); not in Phase 28 scope.
- **Type-to-confirm KB delete pattern** — heavier friction than v1.5 warrants given how often users will create/delete test KBs during early product use.
- **Illustrated empty states (custom SVGs)** — requires asset pipeline / design work not budgeted; revisit if v1.6 ships a broader empty-state system.
- **Per-row polling fallback when SSE is silent** — Phase 27 D-19/D-22 already designed SSE w/ resume to handle disconnects; polling fallback is YAGNI.
- **Zustand kbStatus global slice** — local React state is sufficient; reopen if a future feature wants live KB status on canvas nodes.
- **RSC `revalidateTag` for SSE-driven refresh** — wrong tool for sub-second status updates; local state is correct.
- **`useResourceStream` hook extraction** — flagged as Claude's Discretion in D-14; only extract if duplication ends up >50 lines.
- **Reviewed Todos (not folded):** none — no pending todos matched Phase 28.

</deferred>

---

*Phase: 28-canvas-integration-settings-ui*
*Context gathered: 2026-05-11*
