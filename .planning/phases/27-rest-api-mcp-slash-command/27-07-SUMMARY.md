---
phase: 27-rest-api-mcp-slash-command
plan: "07"
subsystem: api
tags: [sse, knowledge-base, redis, upstash, ioredis, wave-2]
dependency_graph:
  requires: [27-03]
  provides:
    - src/app/api/knowledge-bases/[id]/events/route.ts
  affects: [27-10-uat]
tech_stack:
  added: []
  patterns:
    - dual-path SSE stream (Vercel Upstash LRANGE polling + self-host ioredis pub/sub)
    - Last-Event-ID replay from Redis List
    - 10-minute safety timeout + request.signal abort cleanup
    - IDOR check before stream open (knowledgeBases.userId)
key_files:
  created:
    - src/app/api/knowledge-bases/[id]/events/route.ts
  modified:
    - src/__tests__/api/knowledge-bases/sse.test.ts
decisions:
  - "Verbatim mirror of executions/[runId]/stream with 3 surgical substitutions — no logic invented"
  - "Race-recovery DB re-check block removed: KB events are per-document (multiple in-flight per KB); checking single status is ambiguous; RPUSH+EXPIRE 600s replay covers the race window"
  - "event id for Vercel path uses list-index arithmetic (lastIndex - newEvents.length + i) since KBProgressEvent has no _eventId field"
  - "Vercel path test uses real timers + poll loop (50ms intervals up to 1500ms) because dynamic import inside initAndPoll makes fake timer advancement unreliable"
metrics:
  duration: "18 minutes"
  completed_date: "2026-05-08T12:45:00Z"
  tasks_completed: 1
  files_created: 1
  files_modified: 1
---

# Phase 27 Plan 07: KB SSE Events Endpoint Summary

**One-liner:** SSE endpoint `GET /api/knowledge-bases/[id]/events` mirrors the executions stream with three surgical substitutions: `kb:${kbId}:events` list key, `kb:${kbId}:progress` channel, and terminal events `type==='indexed'||'failed'`.

## What Was Built

### Task 1: SSE route + tests (commit 19f53b0)

**`src/app/api/knowledge-bases/[id]/events/route.ts`** — New file, ~280 lines.

Exports: `runtime = "nodejs"`, `dynamic = "force-dynamic"`, `maxDuration = 300`, `GET`.

**GET handler flow:**
1. `resolveSessionUserId()` → 401 if unauth
2. IDOR check: `db.query.knowledgeBases.findFirst({ where: and(eq(id, kbId), eq(userId, userId)) })` → 404 if not found
3. Parse `Last-Event-ID` header and `?lastEventId=N` query param
4. `isVercelEnvironment()` → route to Vercel or self-host path
5. Return `Response` with `Content-Type: text/event-stream`

**Vercel path (`buildUpstashPollingStream`):**
- Lazy dynamic `import("@upstash/redis")`, polls `kb:${kbId}:events` via LRANGE every 500ms
- Uses list-index arithmetic for event ids (`lastIndex - newEvents.length + i`)
- Closes on `event.type === "indexed" || event.type === "failed"` with 100ms flush delay
- 10-minute `SSE_TIMEOUT_MS` safety timeout

**Self-host path (`buildRedisStream`):**
- Dynamic `import("ioredis")`, two connections: `subscriber` + `replayClient`
- Replay via `replayClient.lrange(EVENT_LIST_KEY(kbId), replayStart, -1)` before subscribing
- Subscribe to `kb:${kbId}:progress`; message handler checks `channel !== \`kb:${kbId}:progress\`` guard
- Closes on `parsed.type === "indexed" || parsed.type === "failed"`
- Race-recovery DB re-check block intentionally omitted (see decisions)

**Initial event:** `send("connected", { kbId })` on both paths.

**`src/__tests__/api/knowledge-bases/sse.test.ts`** — Replaced 4 `it.todo()` with real tests:

| Test | Assertion |
|------|-----------|
| IDOR 404 | `mockFindFirst` returns `undefined` → `res.status === 404`, ioredis constructor not called |
| Auth 401 | `resolveSessionUserId` returns response → `res.status === 401`, DB not queried |
| Vercel path | `VERCEL=1`, poll until `mockLrange` called with `kb:kb-test-uuid:events` |
| Self-host path | ioredis `subscribe` called with `kb:kb-test-uuid:progress` |

## Deviations from Plan

### Auto-fixed Issues

None — plan executed exactly as written with one minor test strategy adjustment.

**Test timing adjustment (not a deviation — implementation detail):**
The plan suggested `vi.useFakeTimers()` for the Vercel path test, but `initAndPoll` uses a dynamic import (`import("@upstash/redis")`) inside the polling stream, and vitest fake timers do not advance async microtask resolution for dynamic imports reliably. Used real timers with a 50ms poll loop (up to 1500ms timeout) instead — same smoke-level coverage, deterministic pass.

## Known Stubs

None. The route is fully wired. The Vercel path is inert until Plan 03's `publishKBProgress` RPUSH lands (Plan 03 already merged — dependency satisfied).

## Threat Flags

No new threat surface beyond what is documented in the plan's threat model (T-27-07-01 through T-27-07-06). All `mitigate` dispositions are implemented:
- T-27-07-01: `resolveSessionUserId` at top of GET, 401 before any IO
- T-27-07-02: `knowledgeBases.findFirst` with `AND userId` clause, 404 on mismatch
- T-27-07-03: `SSE_TIMEOUT_MS = 10 * 60 * 1000` + `maxDuration = 300`
- T-27-07-06: LRANGE scoped by `kb:${kbId}:events` — kbId from IDOR-checked URL params

## Verification

```bash
# Acceptance criteria checks (all pass)
grep 'maxDuration = 300' src/app/api/knowledge-bases/\[id\]/events/route.ts
grep 'kb:.*kbId.*:events' src/app/api/knowledge-bases/\[id\]/events/route.ts
grep 'kb:.*kbId.*:progress' src/app/api/knowledge-bases/\[id\]/events/route.ts
grep '"indexed"\|"failed"' src/app/api/knowledge-bases/\[id\]/events/route.ts
grep -c 'run:complete\|run:error\|run:cancelled' src/app/api/knowledge-bases/\[id\]/events/route.ts  # → 0
grep 'knowledgeBases.userId' src/app/api/knowledge-bases/\[id\]/events/route.ts

# Tests: 4/4 passing
node_modules/.bin/vitest run --root .claude/worktrees/agent-aadce86999743bc50 \
  --config .claude/worktrees/agent-aadce86999743bc50/vitest.config.ts \
  src/__tests__/api/knowledge-bases/sse.test.ts

# TypeScript: 0 errors in production code
npx tsc --noEmit 2>&1 | grep -v __tests__ | grep -v node_modules | wc -l  # → 0
```

End-to-end behavior (streaming bytes during real ingest, auto-close on indexed/failed, Last-Event-ID reconnect replay) is covered by Plan 10 UAT.

## Self-Check: PASSED

- [x] `src/app/api/knowledge-bases/[id]/events/route.ts` exists
- [x] `src/__tests__/api/knowledge-bases/sse.test.ts` updated (4 real tests)
- [x] Commit `19f53b0` exists: `feat(27-07): SSE endpoint GET /api/knowledge-bases/[id]/events`
- [x] 4/4 tests pass
- [x] 0 production typecheck errors
