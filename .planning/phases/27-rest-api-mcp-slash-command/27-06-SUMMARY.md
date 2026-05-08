---
phase: 27-rest-api-mcp-slash-command
plan: "06"
subsystem: knowledge-base-api
tags: [kb-api, delete, status, reindex, tdd, firecrawl, bullmq]
dependency_graph:
  requires: [27-02, 27-03]
  provides: [KB-API-08, KB-API-09, KB-API-10]
  affects: [27-07, 27-10]
tech_stack:
  added: [src/lib/knowledge-base/url-validation.ts]
  patterns: [drizzle-delete-returning, drizzle-transaction, bullmq-queue-add, tdd-red-green]
key_files:
  created:
    - src/app/api/knowledge-bases/[id]/documents/[docId]/route.ts
    - src/app/api/knowledge-bases/[id]/documents/[docId]/status/route.ts
    - src/app/api/knowledge-bases/[id]/documents/[docId]/reindex/route.ts
    - src/lib/knowledge-base/url-validation.ts
  modified:
    - src/__tests__/api/knowledge-bases/delete-doc.test.ts
    - src/__tests__/api/knowledge-bases/status.test.ts
    - src/__tests__/api/knowledge-bases/reindex.test.ts
decisions:
  - "isPublicHttpUrl created in this plan (Plan 05 spec, not yet executed) — blocking import resolved as Rule 3 deviation; Plan 05 will find it pre-created"
  - "Reindex uses db.transaction() to atomically delete chunks + reset row before re-enqueue"
  - "Same documentId preserved across reindex cycle per CONTEXT D-16"
metrics:
  duration: "~5 min"
  completed: "2026-05-08T10:46:41Z"
  tasks: 2
  files: 7
---

# Phase 27 Plan 06: Per-Document Operations Summary

**One-liner:** DELETE + status poll + URL-only reindex for kb_documents rows; cascade via knowledge_chunks.document_id FK; 10 unit tests green.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Per-document DELETE + status GET routes | 7bf8dfb | route.ts, status/route.ts, delete-doc.test.ts, status.test.ts |
| 2 | Reindex route (URL-only) + url-validation helper | e424d36 | reindex/route.ts, url-validation.ts, reindex.test.ts |

## What Was Built

### KB-API-08: DELETE /api/knowledge-bases/[id]/documents/[docId]

- IDOR guard: `WHERE id=docId AND kbId=id AND userId=userId`; 404 on mismatch (never 403)
- Returns `{ok: true}` on success
- Cascade via `knowledge_chunks.document_id FK ON DELETE CASCADE` (migration 0010 from Plan 02)
- No `?confirm` gate per CONTEXT D-18 (less destructive than KB-level delete)
- `runtime="nodejs"`, `dynamic="force-dynamic"`

### KB-API-10: GET /api/knowledge-bases/[id]/documents/[docId]/status

- Returns `{documentId, status, chunkCount, errorMessage, indexedAt, createdAt}` per CONTEXT D-23
- IDOR guard on kbId + userId
- 404 if doc not owned by user

### KB-API-09: POST /api/knowledge-bases/[id]/documents/[docId]/reindex

- File source: immediate 400 `"Reindex requires re-upload for file sources"`
- URL source:
  1. Re-validate stored URL via `isPublicHttpUrl()` (defense-in-depth SSRF guard)
  2. Re-fetch via Firecrawl using user's stored credential
  3. `db.transaction()`: delete `knowledgeChunks WHERE documentId=docId` + reset `kbDocuments` to `{status: "queued", chunkCount: null, errorMessage: null, indexedAt: null}`
  4. Re-enqueue with same `documentId` (CONTEXT D-16) via `getIngestQueue().add("ingest", {...})`
  5. Returns `{documentId, jobId, status: "queued"}` 202
- `maxDuration = 300` (Firecrawl scrape)

### url-validation.ts

- `isPublicHttpUrl(raw: string): boolean` — SSRF defense guard
- Blocks: non-http(s) schemes, localhost, 127.x, 0.x, 10.x, 169.254.x, 192.168.x, 172.16-31.x, ::1, fc::/7, fe80::/10

## Test Results

```
✓ src/__tests__/api/knowledge-bases/delete-doc.test.ts (3 tests)
✓ src/__tests__/api/knowledge-bases/status.test.ts (3 tests)
✓ src/__tests__/api/knowledge-bases/reindex.test.ts (4 tests)

Test Files  3 passed (3)
     Tests  10 passed (10)
```

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Created url-validation.ts (Plan 05 dependency not yet executed)**

- **Found during:** Task 2 — reindex/route.ts imports `@/lib/knowledge-base/url-validation`
- **Issue:** Plan 05 (URL ingest route) creates `url-validation.ts` but Plan 05 hasn't been executed yet in this worktree. The import caused a module-not-found error that would have blocked the test run.
- **Fix:** Created `src/lib/knowledge-base/url-validation.ts` with the exact implementation specified in Plan 05 (implementation was present verbatim in the Plan 05 action section). Plan 05 will find it pre-created when it runs.
- **Files modified:** `src/lib/knowledge-base/url-validation.ts`
- **Commit:** e424d36

## Known Stubs

None — all routes are fully wired. Cascade behavior verified at UAT (Plan 10) via psql.

## Threat Flags

No new network endpoints beyond those modeled in the plan's threat register. All STRIDE threats (T-27-06-01 through T-27-06-06) addressed per plan disposition.

## Self-Check

## Self-Check: PASSED

| Item | Status |
|------|--------|
| src/app/api/knowledge-bases/[id]/documents/[docId]/route.ts | FOUND |
| src/app/api/knowledge-bases/[id]/documents/[docId]/status/route.ts | FOUND |
| src/app/api/knowledge-bases/[id]/documents/[docId]/reindex/route.ts | FOUND |
| src/lib/knowledge-base/url-validation.ts | FOUND |
| commit 7bf8dfb (Task 1) | FOUND |
| commit e424d36 (Task 2) | FOUND |
