---
phase: 27-rest-api-mcp-slash-command
plan: "08"
subsystem: knowledge-base-api-tests
tags: [auth, testing, kb-api, parametrized-matrix]
dependency_graph:
  requires: [27-04, 27-05, 27-06, 27-07]
  provides: [KB-API-12-coverage]
  affects: []
tech_stack:
  added: []
  patterns: [parametrized-vitest-matrix, vi.mock-module-factory]
key_files:
  created: []
  modified:
    - src/__tests__/api/knowledge-bases/auth-matrix.test.ts
decisions:
  - "Parametrized matrix over 11 individual test files — one line to add a new route"
  - "Sentinel rejection validated via same mock (resolveSessionUserId returns {response}) — proven correct against api-key-auth.ts:135-142"
metrics:
  duration: "~5 minutes"
  completed: "2026-05-08"
  tasks_completed: 1
  files_modified: 1
---

# Phase 27 Plan 08: KB Auth Matrix Summary

**One-liner:** Single parametrized vitest matrix covering all 11 KB API routes for 401 unauth and sentinel userId rejection, replacing 13 it.todo stubs with 13 live passing tests.

## What Was Built

Replaced the skeleton `auth-matrix.test.ts` (13 `it.todo` stubs from Plan 01) with a fully-wired parametrized matrix covering KB-API-12:

- **`routes[]` array (11 entries):** One entry per KB API route from Plans 04-07, each with a `load()` dynamic import, `buildRequest()`, and optional `buildContext()`.
- **Describe block 1 — "401 unauth matrix":** 11 parametrized `it()` tests. Each mocks `resolveSessionUserId` to return `{ response: 401 NextResponse }` and asserts `handler(req, ctx).status === 401`. Zero DB writes, zero Firecrawl calls.
- **Describe block 2 — "sentinel userId rejection":** 2 explicit tests on write paths (POST create, POST upload). Proves that both routes short-circuit on `{ response }` return — validating the integration with `api-key-auth.ts:135-142`.
- Total: **13 tests passing**, full KB suite **57/57 green**.

## Routes Covered

| # | Route | Handler |
|---|-------|---------|
| 1 | GET /api/knowledge-bases | `mod.GET` |
| 2 | POST /api/knowledge-bases | `mod.POST` |
| 3 | GET /api/knowledge-bases/[id] | `mod.GET` |
| 4 | PATCH /api/knowledge-bases/[id] | `mod.PATCH` |
| 5 | DELETE /api/knowledge-bases/[id] | `mod.DELETE` |
| 6 | POST /api/knowledge-bases/[id]/documents | `mod.POST` |
| 7 | POST /api/knowledge-bases/[id]/documents/url | `mod.POST` |
| 8 | DELETE /api/knowledge-bases/[id]/documents/[docId] | `mod.DELETE` |
| 9 | GET /api/knowledge-bases/[id]/documents/[docId]/status | `mod.GET` |
| 10 | POST /api/knowledge-bases/[id]/documents/[docId]/reindex | `mod.POST` |
| 11 | GET /api/knowledge-bases/[id]/events | `mod.GET` |

## Verification

```
Tests  13 passed (13)   ← auth-matrix.test.ts
Tests  57 passed (57)   ← full KB suite (12 files)
grep -c "it.todo" auth-matrix.test.ts → 0
grep routes array entries → 11
```

## Deviations from Plan

None — plan executed exactly as written. The action block in the plan contained the complete implementation; applied verbatim.

## Known Stubs

None — all 13 tests are live and passing.

## Self-Check: PASSED

- [x] `src/__tests__/api/knowledge-bases/auth-matrix.test.ts` exists and contains 218 net-new lines
- [x] Commit `e5220a4` exists: `test(27-08): wire KB-API-12 auth matrix across all 11 routes`
- [x] 0 `it.todo` remaining
- [x] 13 tests passing
- [x] Full KB suite 57/57 green
