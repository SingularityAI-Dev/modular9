---
phase: 27-rest-api-mcp-slash-command
plan: "01"
subsystem: test-scaffolding
tags: [vitest, test-helpers, knowledge-base, wave-0, scaffolding]
dependency_graph:
  requires: []
  provides:
    - src/__tests__/api/knowledge-bases/_helpers.ts
    - src/__tests__/api/knowledge-bases/list.test.ts
    - src/__tests__/api/knowledge-bases/create.test.ts
    - src/__tests__/api/knowledge-bases/detail.test.ts
    - src/__tests__/api/knowledge-bases/patch.test.ts
    - src/__tests__/api/knowledge-bases/delete.test.ts
    - src/__tests__/api/knowledge-bases/delete-doc.test.ts
    - src/__tests__/api/knowledge-bases/upload.test.ts
    - src/__tests__/api/knowledge-bases/url-ingest.test.ts
    - src/__tests__/api/knowledge-bases/reindex.test.ts
    - src/__tests__/api/knowledge-bases/status.test.ts
    - src/__tests__/api/knowledge-bases/sse.test.ts
    - src/__tests__/api/knowledge-bases/auth-matrix.test.ts
    - src/__tests__/workers/kb-progress-rpush.test.ts
  affects: []
tech_stack:
  added: []
  patterns:
    - vitest todo scaffolding — it.todo() placeholders for all KB-API requirements
    - shared mock helpers pattern — _helpers.ts with typed mock factories
    - chainable Drizzle query mocks — mockDbSelect/mockDbWrite return-this chains
key_files:
  created:
    - src/__tests__/api/knowledge-bases/_helpers.ts
    - src/__tests__/api/knowledge-bases/list.test.ts
    - src/__tests__/api/knowledge-bases/create.test.ts
    - src/__tests__/api/knowledge-bases/detail.test.ts
    - src/__tests__/api/knowledge-bases/patch.test.ts
    - src/__tests__/api/knowledge-bases/delete.test.ts
    - src/__tests__/api/knowledge-bases/delete-doc.test.ts
    - src/__tests__/api/knowledge-bases/upload.test.ts
    - src/__tests__/api/knowledge-bases/url-ingest.test.ts
    - src/__tests__/api/knowledge-bases/reindex.test.ts
    - src/__tests__/api/knowledge-bases/status.test.ts
    - src/__tests__/api/knowledge-bases/sse.test.ts
    - src/__tests__/api/knowledge-bases/auth-matrix.test.ts
    - src/__tests__/workers/kb-progress-rpush.test.ts
  modified: []
decisions:
  - "[Wave 0] Test scaffold only — no production code, no live traffic, no data writes"
  - "[helpers] mockRedisClient includes rpush/expire/subscribe to cover both Vercel SSE (RPUSH list) and self-host (PubSub channel) paths"
  - "[helpers] SENTINEL_USER_ID documented as OPS-03 test fixture matching production sentinel value"
metrics:
  duration: "3 minutes"
  completed: "2026-05-08T09:15:00Z"
  tasks_completed: 3
  files_created: 14
  files_modified: 0
---

# Phase 27 Plan 01: Wave 0 KB Test Scaffolding Summary

Wave 0 test scaffolding complete: 14 test files (13 KB API + 1 worker) with 63 `it.todo()` placeholders covering all KB-API-01..12 requirements plus worker D-20 patch scenarios. All imports resolve; vitest exits 0.

## What Was Built

### Task 1: Shared test helpers (`_helpers.ts`)
7 exported helpers for use across all KB API tests:
- `mockResolveSessionUserId(userId?)` — auth success mock factory
- `mockResolveSessionUserIdUnauth()` — 401 response mock factory
- `SENTINEL_USER_ID` — `00000000-0000-0000-0000-000000000000` OPS-03 sentinel constant
- `mockDbSelect<T>(rows)` — chainable Drizzle SELECT mock (from/where/leftJoin/innerJoin/groupBy/orderBy/limit/returning/then)
- `mockDbWrite<T>(returning)` — chainable Drizzle INSERT/UPDATE/DELETE mock (values/set/where/returning)
- `mockRedisClient()` — ioredis-shaped client with publish/rpush/expire/quit/disconnect/subscribe/on
- `buildMultipartRequest(opts)` — multipart Request fixture with optional Content-Length override for upload tests

### Task 2: 12 KB API skeleton test files
All files under `src/__tests__/api/knowledge-bases/`:

| File | Covers | todos |
|------|--------|-------|
| list.test.ts | KB-API-01 GET list | 3 |
| create.test.ts | KB-API-02 POST create | 3 |
| detail.test.ts | KB-API-03 GET detail | 3 |
| patch.test.ts | KB-API-04 PATCH update | 3 |
| delete.test.ts | KB-API-05 DELETE KB | 4 |
| upload.test.ts | KB-API-06 multipart upload | 7 |
| url-ingest.test.ts | KB-API-07 URL ingest | 7 |
| delete-doc.test.ts | KB-API-08 DELETE document | 3 |
| reindex.test.ts | KB-API-09 POST reindex | 4 |
| status.test.ts | KB-API-10 GET status | 3 |
| sse.test.ts | KB-API-11 GET SSE events | 4 |
| auth-matrix.test.ts | KB-API-12 401 coverage | 13 |

Total: 57 todos across 12 files.

### Task 3: Worker RPUSH skeleton test
`src/__tests__/workers/kb-progress-rpush.test.ts` — 6 todos covering:
- publishKBProgress publish/rpush/expire behavior (D-20 patch)
- rpush failure isolation
- documentId pass-through and retry cleanup

## Verification

```
pnpm test src/__tests__/api/knowledge-bases --run
→ Test Files  12 skipped (12)
→ Tests  57 todo (57)
→ Exit 0

pnpm test src/__tests__/workers/kb-progress-rpush --run
→ Test Files  1 skipped (1)
→ Tests  6 todo (6)
→ Exit 0
```

## Commits

| Task | Commit | Description |
|------|--------|-------------|
| Task 1 | eabbe96 | feat(27-01): add shared test helpers for KB API tests |
| Task 2 | 42e6c2d | feat(27-01): add skeleton test files for all 12 KB API routes |
| Task 3 | fe7c15d | feat(27-01): add skeleton test for worker KB progress RPUSH (D-20 patch) |

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

None — this plan is pure test scaffolding with `it.todo()` placeholders. No production code stubs.

## Threat Flags

None — Wave 0 scaffolding only. No production code, no live traffic, no data writes. SENTINEL_USER_ID is a documented test fixture (T-27-00-01 accepted in threat register).

## Self-Check: PASSED

Files exist:
- src/__tests__/api/knowledge-bases/_helpers.ts: FOUND
- src/__tests__/api/knowledge-bases/list.test.ts: FOUND
- src/__tests__/api/knowledge-bases/create.test.ts: FOUND
- src/__tests__/api/knowledge-bases/detail.test.ts: FOUND
- src/__tests__/api/knowledge-bases/patch.test.ts: FOUND
- src/__tests__/api/knowledge-bases/delete.test.ts: FOUND
- src/__tests__/api/knowledge-bases/delete-doc.test.ts: FOUND
- src/__tests__/api/knowledge-bases/upload.test.ts: FOUND
- src/__tests__/api/knowledge-bases/url-ingest.test.ts: FOUND
- src/__tests__/api/knowledge-bases/reindex.test.ts: FOUND
- src/__tests__/api/knowledge-bases/status.test.ts: FOUND
- src/__tests__/api/knowledge-bases/sse.test.ts: FOUND
- src/__tests__/api/knowledge-bases/auth-matrix.test.ts: FOUND
- src/__tests__/workers/kb-progress-rpush.test.ts: FOUND

Commits exist:
- eabbe96: FOUND
- 42e6c2d: FOUND
- fe7c15d: FOUND
