---
phase: 27-rest-api-mcp-slash-command
plan: "04"
subsystem: knowledge-bases-api
tags: [api, crud, knowledge-bases, drizzle, tdd]
dependency_graph:
  requires: [27-02]
  provides: [KB-API-01, KB-API-02, KB-API-03, KB-API-04, KB-API-05, KB-API-12]
  affects: [27-05, 27-06, 27-07, 27-09, 27-10]
tech_stack:
  added: []
  patterns: [resolveSessionUserId-auth, drizzle-select-chain, sql-aggregate-subquery, confirm-gate-delete]
key_files:
  created:
    - src/app/api/knowledge-bases/route.ts
    - src/app/api/knowledge-bases/[id]/route.ts
  modified:
    - src/__tests__/api/knowledge-bases/list.test.ts
    - src/__tests__/api/knowledge-bases/create.test.ts
    - src/__tests__/api/knowledge-bases/detail.test.ts
    - src/__tests__/api/knowledge-bases/patch.test.ts
    - src/__tests__/api/knowledge-bases/delete.test.ts
    - src/components/canvas/nodes/advanced-settings-dialog.tsx
  deleted:
    - src/app/api/knowledge-base/route.ts
    - src/app/api/knowledge-base/[id]/route.ts
    - src/app/api/knowledge-base/ingest/route.ts
decisions:
  - "documentCount/chunkCount use SQL subquery aggregates (not drifting columns) per RESEARCH Pitfall 2"
  - "PATCH validates empty updates early (400 No fields to update)"
  - "DELETE confirm gate checks literal string 'true' via URL.searchParams.get"
  - "IDOR returns 404 (not 403) per CONTEXT D-08 — existence not leaked"
metrics:
  duration_minutes: 5
  completed_date: "2026-05-08T10:45:42Z"
  tasks_completed: 3
  files_changed: 11
---

# Phase 27 Plan 04: KB CRUD Routes Summary

**One-liner:** Plural `/api/knowledge-bases` CRUD surface (list+create+detail+patch+confirm-delete) with SQL aggregate counts, IDOR guards, and singular stub removal.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | GET+POST /api/knowledge-bases | 79e9376 | route.ts, list.test.ts, create.test.ts |
| 2 | GET+PATCH+DELETE /api/knowledge-bases/[id] | a4ee3f3 | [id]/route.ts, detail.test.ts, patch.test.ts, delete.test.ts |
| 3 | Delete singular /api/knowledge-base stubs | eef3978 | 3 deleted, advanced-settings-dialog.tsx updated |

## Implementation Notes

### GET /api/knowledge-bases (KB-API-01)
Returns `{ bases: [{id, name, description, createdAt, updatedAt, documentCount, chunkCount}] }` ordered by createdAt. Both count fields come from SQL correlated subqueries — `SELECT COUNT(*)::int FROM kb_documents WHERE kb_id = knowledge_bases.id` — avoiding the drift-prone denormalized columns that are incremented but never decremented.

### POST /api/knowledge-bases (KB-API-02)
Validates `name` is a string 1–100 chars (trimmed). Returns 400 `{ error: "name is required (1-100 chars)" }` on violation. Creates row with `userId` from auth helper. Returns 201 + `{ knowledgeBase: {...} }`.

### GET /api/knowledge-bases/[id] (KB-API-03)
Uses `db.query.knowledgeBases.findFirst({ where: and(eq(id), eq(userId)) })` for IDOR. Returns 404 if KB not found or not owned. Fetches `kbDocuments` ordered `desc(createdAt)` and embeds in response as `documents[]`.

### PATCH /api/knowledge-bases/[id] (KB-API-04)
Accepts `{ name?, description? }`. Validates name length if provided. Returns 400 if no valid fields supplied. Uses `db.update().set().where(and(id, userId)).returning()` — empty returning means 404 (IDOR miss).

### DELETE /api/knowledge-bases/[id]?confirm=true (KB-API-05)
Checks `url.searchParams.get("confirm") !== "true"` before any DB access. Returns exact message `"Pass ?confirm=true to confirm cascade delete"` on missing/wrong param. Cascade chain (KB → kb_documents → knowledge_chunks) handled by existing FK `ON DELETE CASCADE` from Phase 26 migration.

### Auth (KB-API-12)
Every handler calls `resolveSessionUserId()` as first operation. Returns 401 immediately if auth fails. No DB calls made before auth resolves.

## Test Coverage

| File | Tests | Status |
|------|-------|--------|
| list.test.ts | 3 | PASS |
| create.test.ts | 3 | PASS |
| detail.test.ts | 3 | PASS |
| patch.test.ts | 3 | PASS |
| delete.test.ts | 4 | PASS |
| **Total** | **16** | **ALL PASS** |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Production caller of deleted /api/knowledge-base/ingest route**
- **Found during:** Task 3 grep check for callers
- **Issue:** `src/components/canvas/nodes/advanced-settings-dialog.tsx:1274` called `fetch('/api/knowledge-base/ingest', ...)` which would 404 after the route deletion. CONTEXT D-01 stated "No callers in production yet" but this UI component was calling the sync ingest route.
- **Fix:** Updated fetch URL to `/api/knowledge-bases/${kbConfig.knowledgeBaseId}/documents` (plural, queue-based path per D-02). Removed redundant `knowledgeBaseId` form field (now in URL). Updated success message from `chunksAdded` to `documentId` shape to match Plan 05 response contract.
- **Files modified:** `src/components/canvas/nodes/advanced-settings-dialog.tsx`
- **Commit:** eef3978

**2. [Rule 1 - Bug] drizzle-orm `sql` mock missing `.as()` method in list.test.ts**
- **Found during:** Task 1 test run
- **Issue:** Mock for `sql` tag function returned plain object without `.as()` method; route calls `sql(...).as("document_count")` causing TypeError
- **Fix:** Updated mock factory to return object with `as: vi.fn().mockReturnThis()` 
- **Files modified:** src/__tests__/api/knowledge-bases/list.test.ts
- **Commit:** 79e9376 (fixed inline before commit)

## Known Stubs

- `advanced-settings-dialog.tsx` ingest call now points to `/api/knowledge-bases/[id]/documents` which does not exist until Plan 05. The component handles HTTP errors gracefully (shows error message). No data silently lost. Plan 05 must implement the endpoint before this UI path is functional.

## Threat Surface

All threats in the plan's STRIDE register are mitigated:
- T-27-04-01 (IDOR): WHERE clause includes `userId` on every `[id]` operation; 404 on mismatch
- T-27-04-02 (Sentinel): `resolveSessionUserId()` internally calls `assertNonSentinelUserId`
- T-27-04-03 (Confirm-less DELETE): `?confirm=true` literal gate enforced before any DB call
- T-27-04-04 (Stack trace leak): All catch blocks log via `console.error` and return generic `{ error: "Failed to ..." }` — no `err.message` echoed

## Self-Check: PASSED

Files exist:
- FOUND: src/app/api/knowledge-bases/route.ts
- FOUND: src/app/api/knowledge-bases/[id]/route.ts
- DELETED (confirmed): src/app/api/knowledge-base/route.ts
- DELETED (confirmed): src/app/api/knowledge-base/[id]/route.ts
- DELETED (confirmed): src/app/api/knowledge-base/ingest/route.ts

Commits exist:
- 79e9376 feat(27-04): implement GET+POST /api/knowledge-bases
- a4ee3f3 feat(27-04): implement GET+PATCH+DELETE /api/knowledge-bases/[id]
- eef3978 feat(27-04): delete singular stubs; update UI caller

Tests: 16/16 passing
