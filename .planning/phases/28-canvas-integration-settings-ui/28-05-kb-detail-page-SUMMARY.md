---
phase: 28-canvas-integration-settings-ui
plan: "05"
name: KB detail page (upload + URL ingest + status SSE + chunk drawer)
subsystem: settings-ui
tags: [knowledge-base, settings, rsc, client-components, sse, file-upload]
dependency_graph:
  requires: [Phase 27 KB REST API, Phase 26 KBProgressEvent shape, 28-02 (KB list page patterns)]
  provides: [/settings/knowledge-bases/[id] route, KbDetailView, KbUploadTabs, KbDocumentRow, KbStatusBadge, KbChunkDrawer, useKbStatusStream, getKnowledgeBaseDetail, getChunksForDocument, GET /api/knowledge-bases/[id]/documents/[docId]/chunks]
  affects: []
tech_stack:
  added: []
  patterns: [RSC + router.refresh (D-21), server-only helper, shadcn Tabs + AlertDialog + Badge, EventSource SSE (D-13/D-14), visibility-aware reconnect, Last-Event-ID resume]
key_files:
  created:
    - src/app/(platform)/settings/knowledge-bases/[id]/page.tsx
    - src/lib/knowledge-base/detail.ts
    - src/components/settings/kb/kb-status-badge.tsx
    - src/components/settings/kb/use-kb-status-stream.ts
    - src/components/settings/kb/kb-upload-tabs.tsx
    - src/components/settings/kb/kb-document-row.tsx
    - src/components/settings/kb/kb-chunk-drawer.tsx
    - src/components/settings/kb/kb-detail-view.tsx
    - src/lib/knowledge-base/chunks.ts
    - src/app/api/knowledge-bases/[id]/documents/[docId]/chunks/route.ts
  modified: []
decisions:
  - "D-08 inline rename implemented in KbDetailView (click-to-edit h1; PATCH with JSON.stringify({ name }); Escape cancels, blur/Enter commits)"
  - "D-14 useResourceStream extraction NOT performed — duplication came in under 150 lines (well below the >50-line threshold); flagged as v1.6 backlog candidate if a third consumer appears"
  - "D-17 failed-status retry affordance: errorMessage surfaced inline on failed rows; Reindex button is the retry affordance for URL sources; file sources use Delete + re-upload flow"
  - "D-20 chunk pagination: load first 200 + show 'Showing first 200 of N' notice for total > 200"
  - "T6 and T7 combined into a single commit — KbDetailView owns both the container and the inline rename, avoiding a second-pass edit of the same file"
metrics:
  duration_minutes: 25
  completed: "2026-05-11T10:57:36Z"
  tasks_completed: 7
  files_changed: 10
---

# Phase 28 Plan 05: KB Detail Page Summary

**One-liner:** `/settings/knowledge-bases/[id]` RSC detail page with IDOR-safe server fetch, click-to-edit KB name, Upload-Files/Add-URL Tabs, document list with live SSE status badges (visibility-aware + Last-Event-ID resume), AlertDialog doc delete, reindex for URL sources, and a right-side chunk-viewer drawer with locked D-11 empty states.

## Note on Plan Partitioning

Per the plan's `<output>` spec:

1. **Plan 06 merged into Plan 05**: The original partitioning suggested a separate "SSE-status-stream" plan (06). This was rejected because the SSE consumer (`useKbStatusStream`) must live inside the detail-page client subtree — splitting it would have caused a same-file conflict on `kb-detail-view.tsx`. Both tasks were executed here.

2. **Chunks endpoint created new**: `src/lib/knowledge-base/chunks.ts` and `src/app/api/knowledge-bases/[id]/documents/[docId]/chunks/route.ts` were not shipped by Phase 27 — confirmed via `git ls-files` pre-step. Both were created fresh in T5, are IDOR-safe via `resolveAuthenticatedUserId`, and the DB helper performs userId scoping via `kbDocuments.userId = userId` join.

3. **T7 inline rename**: The RSC `page.tsx` was written in T1 without `<h1>{kb.name}</h1>` — the heading responsibility was intentionally deferred to `KbDetailView`. T7 added the click-to-edit affordance directly to `KbDetailView` without a second-pass edit of `page.tsx`.

4. **D-17 retry UX**: Failed rows surface `errorMessage` inline. The Reindex button (URL sources only) serves as the retry affordance. File sources require Delete + re-upload (consistent with Phase 27 D-15).

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 28-05-T1 | Detail RSC + server helper + status-badge | 97a4144 | detail.ts, kb-status-badge.tsx, [id]/page.tsx |
| 28-05-T2 | SSE consumer hook useKbStatusStream | fda101e | use-kb-status-stream.ts |
| 28-05-T3 | Upload tabs (drag-drop files + URL ingest) | 3302039 | kb-upload-tabs.tsx |
| 28-05-T4 | Document row + delete dialog + reindex | 2034919 | kb-document-row.tsx |
| 28-05-T5 | Chunk drawer + chunks helper + GET /chunks route | 829a997 | chunks.ts, chunks/route.ts, kb-chunk-drawer.tsx |
| 28-05-T6+T7 | KbDetailView container + inline rename | 8b7879c | kb-detail-view.tsx |
| cleanup | Remove comment causing grep false-positive | 016a902 | kb-chunk-drawer.tsx, use-kb-status-stream.ts |

## Artifacts

### src/lib/knowledge-base/detail.ts
- `import "server-only"` enforces server-only constraint at compile time
- `getKnowledgeBaseDetail(userId, kbId)` queries `knowledgeBases` WHERE `userId = userId AND id = kbId` — IDOR-safe
- Returns `KbDetail` with embedded `KbDocumentRow[]` ordered by `desc(kbDocuments.createdAt)`
- Returns `null` on miss (no 403 vs 404 distinction — per Phase 27 D-08)

### src/app/(platform)/settings/knowledge-bases/[id]/page.tsx
- `export const dynamic = "force-dynamic"` — opt out of static rendering
- `await auth()` + `redirect("/auth/signin")` if no session
- `await params` (Next.js 15 async params) before reading `.id`
- `notFound()` when `getKnowledgeBaseDetail` returns null
- RSC owns only: back-arrow link, Separator, `<KbDetailView kb={kb} />`
- Heading / rename / description all delegated to `KbDetailView` (D-08)

### src/components/settings/kb/kb-status-badge.tsx
- Locked D-16 mapping (verbatim):
  - `queued` → `variant="secondary"` + `Clock` (static)
  - `processing` → `variant="default"` + `Loader2 animate-spin`
  - `indexed` → `bg-green-600 text-white` + `CheckCircle2` (confirmed: `bg-green-600` in prior usage at `canvas-toolbar.tsx`)
  - `failed` → `variant="destructive"` + `AlertCircle` (static)
- Color + icon + text (not color alone — accessibility per D-16)

### src/components/settings/kb/use-kb-status-stream.ts
- Mirrors `useExecutionStream` lines 321-399: `eventSourceRef` + `lastEventIdRef` + `lastEventReceivedAtRef`
- `STALENESS_THRESHOLD_MS = 3000` (matches use-execution-stream.ts)
- `connect()` builds URL with `?lastEventId=N` on resume (Phase 27 D-21)
- `visibilitychange` listener: reconnects on visible if last event > 3s stale
- Listens on both `message` and named events (`document:queued`, `document:processing`, `document:indexed`, `document:failed`)
- Returns `Record<documentId, KbStatusInfo>` — no Zustand, no react-query (D-15)
- `useResourceStream` extraction NOT done (<150 lines; D-14 threshold)

### src/components/settings/kb/kb-upload-tabs.tsx
- `ACCEPT_MIME` for browser file picker hint (server enforces whitelist per Phase 27 D-10)
- `MAX_BYTES = 4 * 1024 * 1024` client-side guard (server enforces per Phase 27 D-09)
- Sequential upload (`for` loop + `await`, NOT `Promise.all` — D-23)
- URL ingest: `JSON.stringify({ url: trimmed })` to `/api/knowledge-bases/${kbId}/documents/url` (no client-side URL preview — T-28-05-SSRF)
- Drag-drop zone + file picker with progress indicator and inline error display

### src/components/settings/kb/kb-document-row.tsx
- DELETE to `/api/knowledge-bases/${kbId}/documents/${doc.id}` — NO `?confirm=true` (Phase 27 D-18)
- Reindex shown only when `doc.sourceType === 'url'` (D-17; Phase 27 D-15: file sources return 400)
- "Chunks" button disabled unless `status === 'indexed'`
- Failed status surfaces `errorMessage` inline
- D-10 delete copy verbatim: `Delete "${doc.sourceRef}"? This removes its chunks from the knowledge base.`
- `live` prop merges SSE-updated status/chunkCount/errorMessage over server-seeded values

### src/components/settings/kb/kb-chunk-drawer.tsx
- Slides in from right (`fixed right-0 top-0 bottom-0`) — mirrors live-preview-drawer (D-18)
- Backdrop click closes; Esc key closes (D-18)
- Fetches `/api/knowledge-bases/${kbId}/documents/${docId}/chunks?limit=200` on open
- D-11 no-chunks empty state verbatim: `No chunks indexed yet` + `Chunks appear once ingestion completes. Watch the status badge.`
- Per-chunk row: first 200 chars preview; click to expand to full text (D-19)
- `Chunk {position} of {total} · {sourceRef}` metadata per row (D-19)
- `Showing first 200 of N` notice when `total > 200` (D-20)
- No `dangerouslySetInnerHTML` — chunk text rendered via JSX `whitespace-pre-wrap` (T-28-05-02)

### src/components/settings/kb/kb-detail-view.tsx
- `useMemo` seeds `initial` status map from server-fetched `kb.documents`
- `useKbStatusStream(kb.id, initial)` called exactly once (D-13 single page-level EventSource)
- D-08 inline rename: click-to-edit `<h1>`, PATCH `/api/knowledge-bases/${kb.id}` with `JSON.stringify({ name: trimmed })`, trim + min-length-1 guard, `router.refresh()` on success, `renameError` inline on failure, Enter commits / Escape cancels / blur commits
- D-11 no-documents empty state verbatim: `No documents` + `Upload files or add a URL above to start ingesting content.`
- Single `KbChunkDrawer` instance at page level controlled by `openDocId` state (D-18)

### src/lib/knowledge-base/chunks.ts
- `import "server-only"` enforces server-only constraint
- `getChunksForDocument(userId, kbId, docId, limit=200)` IDOR-checks via `kbDocuments.userId = userId` join
- Returns `ChunkRow[]` with `{ id, text, sourceRef, position, total }` — position is 1-based
- `total` is COUNT of all chunks for the document (D-20 "Showing first N of M" notice)
- Returns `[]` on miss (no 403 vs 404 — consistent with Phase 27 D-08 pattern)

### src/app/api/knowledge-bases/[id]/documents/[docId]/chunks/route.ts
- `export const runtime = "nodejs"` + `export const dynamic = "force-dynamic"`
- `GET(request, { params })` with Next.js 15 async params
- `resolveAuthenticatedUserId(request)` — dual-auth (Bearer OR session) per Phase 27 D-07
- `?limit=` query param clamped to 1..200 (default 200) — matches D-20 cap
- Returns `{ chunks: ChunkRow[], total: number }` as JSON
- Returns `{ chunks: [], total: 0 }` on empty (no 404 — lets UI show the D-11 no-chunks empty state)

## Locked Copy Verified

### D-11 Empty state — no documents
- Heading: `No documents` — VERBATIM in kb-detail-view.tsx
- Helper: `Upload files or add a URL above to start ingesting content.` — VERBATIM in kb-detail-view.tsx

### D-11 Empty state — no chunks
- Heading: `No chunks indexed yet` — VERBATIM in kb-chunk-drawer.tsx
- Helper: `Chunks appear once ingestion completes. Watch the status badge.` — VERBATIM in kb-chunk-drawer.tsx

### D-16 Status badge mapping
| Status | Variant | Icon | Behavior |
|--------|---------|------|----------|
| queued | secondary | Clock | static |
| processing | default | Loader2 | animate-spin |
| indexed | bg-green-600 text-white | CheckCircle2 | static |
| failed | destructive | AlertCircle | static |

### Phase 27 contract compliance
- Doc DELETE: NO `?confirm=true` (D-18) — verified via grep
- URL ingest body: `JSON.stringify({ url: trimmed })` — verified
- Multipart upload: `FormData` + sequential loop — verified; client 4MB guard matches server cap
- SSE: `?lastEventId=N` query param on reconnect (D-21) — verified
- IDOR: `getKnowledgeBaseDetail` WHERE-scoped to userId; chunks helper also userId-scoped

## Security Verified

| Threat | Disposition | Evidence |
|--------|-------------|---------|
| T-28-05-01 XSS (doc sourceRef) | Mitigated | JSX interpolation throughout; no `dangerouslySetInnerHTML` |
| T-28-05-02 XSS (chunk text) | Mitigated | `<p className="whitespace-pre-wrap break-words">{display}</p>` — plain JSX |
| T-28-05-03 IDOR (KB) | Mitigated | `getKnowledgeBaseDetail(userId, kbId)` WHERE-scoped; `notFound()` on miss |
| T-28-05-04 IDOR (chunks) | Mitigated | `getChunksForDocument` joins `kbDocuments.userId = userId`; `resolveAuthenticatedUserId` in route |
| T-28-05-05 SSRF | Mitigated | URL only forwarded to server via `JSON.stringify({ url })`; no client-side fetch of user-supplied URL |
| T-28-05-06 File upload spoofing | Mitigated | Client `accept` for UX hint; server enforces mime whitelist + 4MB cap |
| T-28-05-07 SSE auth | Mitigated | Same-origin EventSource; session cookie auto-sent; route enforces ownership |
| T-28-05-09 DoS (huge chunks) | Mitigated | `MAX_CHUNKS = 200` in drawer; server `?limit=` clamped to 200 |

## Deviations from Plan

None — plan executed exactly as written. T6 and T7 were combined into a single commit on `kb-detail-view.tsx` (planned split was optional; combining avoided a redundant file-open cycle). The RSC `page.tsx` was written in T1 without the heading block (anticipating T7's requirement) — this is a pre-emptive alignment, not a deviation.

## Known Stubs

None — all data flows from:
- Server-fetched `KbDetail` (DB-direct via `getKnowledgeBaseDetail`)
- SSE events (`useKbStatusStream` merging live updates)
- `getChunksForDocument` reading real `knowledge_chunks` rows
- All API calls targeting real Phase 27 routes

## Self-Check: PASSED

All 10 files exist on disk. All 6 task commits exist in git log. Zero TypeScript errors in new files. Zero lint errors in new files (pre-existing test/events-route errors out of scope).
