---
phase: 03-execution-engine-llm-gateway-and-triggers
plan: 04
subsystem: api, execution
tags: [bullmq, ioredis, sse, redis-pubsub, nextjs-routes, auth, typescript]

# Dependency graph
requires:
  - plan: 03-01
    provides: executionHistory schema, ExecutionJobData type, workflowTriggers table
  - plan: 03-03
    provides: executionQueue (BullMQ Queue instance), shared queue configuration

provides:
  - POST /api/executions: enqueue workflow execution job, return runId (EXEC-02, TRIG-01)
  - GET /api/executions/[runId]: run status, nodeLogs, tokenUsed, errorMessage (MNTR-03)
  - GET /api/executions/[runId]/stream: SSE real-time events via Redis pub/sub (MNTR-01, MNTR-02)
  - POST /api/executions/[runId]/cancel: sets Redis cancel key for worker detection (EXEC-04)

affects:
  - 03-05-monitor-ui (consumes SSE stream from /stream route)
  - 03-06-triggers (cron/webhook/chat triggers all POST to /api/executions)
  - Future: worker reads cancel:{runId} key to detect user abort

# Tech tracking
tech-stack:
  added: []
  patterns:
    - SSE ReadableStream start() pattern — Response returned immediately, stream enqueues async (avoids buffering pitfall)
    - Redis cancel key pattern — cancel:{runId} SET with TTL for cross-process worker signaling
    - IDOR protection at DB layer — all queries scope by both id AND userId
    - Dedicated ioredis subscriber per SSE connection — required by ioredis pub/sub mode
    - 10-minute SSE safety timeout — prevents zombie connections if worker crashes

key-files:
  created:
    - src/app/api/executions/route.ts — POST: enqueue execution job, return runId
    - src/app/api/executions/[runId]/route.ts — GET: run status and logs
    - src/app/api/executions/[runId]/stream/route.ts — GET SSE: Redis pub/sub → text/event-stream
    - src/app/api/executions/[runId]/cancel/route.ts — POST: Redis cancel key for worker abort

key-decisions:
  - "SSE route exports runtime='nodejs' and dynamic='force-dynamic' at file top — both required: nodejs for ioredis TCP support, force-dynamic to prevent Next.js caching the streaming response"
  - "cancel:{runId} Redis key with 5-minute TTL rather than BullMQ job.abort() — cross-process signal that works even when worker is mid-node-execution; worker polls after each node"
  - "Optimistic DB status update to cancelled in cancel endpoint — immediate UI feedback without waiting for worker to detect and update"
  - "SSE initial 'connected' heartbeat before subscribing — client knows connection is alive before worker starts publishing"
  - "X-Accel-Buffering: no header added — prevents nginx/Cloudflare proxy from buffering the SSE stream"

# Metrics
duration: 3min
completed: 2026-02-27
---

# Phase 3 Plan 4: Execution API Routes Summary

**Four auth-gated REST routes form the complete execution lifecycle API: POST to enqueue BullMQ jobs, GET status/logs, GET SSE stream via Redis pub/sub, and POST to signal worker cancellation via Redis cancel key**

## Performance

- **Duration:** 3 min
- **Started:** 2026-02-27T21:22:53Z
- **Completed:** 2026-02-27T21:25:48Z
- **Tasks:** 2
- **Files modified:** 4

## Accomplishments

- Created `POST /api/executions` — validates workflowId with Zod, loads workflow scoped to userId (IDOR), creates executionHistory record with status='pending', enqueues BullMQ job with full canvas data (nodes+edges), returns runId with 201
- Created `GET /api/executions/[runId]` — returns full execution record including nodeLogs (JSONB), tokenUsed, errorMessage, and all timestamp fields for the monitor panel
- Created `GET /api/executions/[runId]/stream` — dedicated ioredis subscriber per connection, ReadableStream start() pattern (no await before returning Response), forwards Redis pub/sub events as SSE, 10-minute safety timeout, client disconnect cleanup, initial `connected` heartbeat
- Created `POST /api/executions/[runId]/cancel` — sets `cancel:{runId}` Redis key with 5-minute TTL, rejects already-terminal states with 409, optimistic DB update to 'cancelled' for immediate UI feedback

## Task Commits

Each task was committed atomically:

1. **Task 1: Create execution enqueue and status API routes** - `7033e59` (feat)
2. **Task 2: Create SSE streaming and cancel API routes** - `ba2aafd` (feat)

**Plan metadata:** (this commit) (docs: complete plan)

## Files Created/Modified

- `src/app/api/executions/route.ts` - POST enqueue handler with auth, Zod validation, IDOR protection, BullMQ enqueue
- `src/app/api/executions/[runId]/route.ts` - GET run status with full log fields
- `src/app/api/executions/[runId]/stream/route.ts` - GET SSE: nodejs runtime, force-dynamic, Redis pub/sub bridge
- `src/app/api/executions/[runId]/cancel/route.ts` - POST cancel with Redis key and optimistic DB update

## Decisions Made

- SSE route requires both `runtime = 'nodejs'` (ioredis needs TCP, not available in Edge runtime) and `dynamic = 'force-dynamic'` (without it, Next.js may cache the response, breaking SSE silently).
- Cross-process cancellation uses a Redis key `cancel:{runId}` with a 5-minute TTL rather than BullMQ's `job.abort()`. This works reliably even when the worker is mid-execution inside a node — the worker polls the key before each node iteration and calls `controller.abort()` when found.
- Optimistic status update to 'cancelled' happens in the API route immediately, before the worker detects the cancel key. This gives instant UI feedback without a polling delay.
- SSE sends an initial `connected` event with the runId before subscribing to Redis. This tells the client the connection is established and the runId is correct — useful for early error detection if the worker never starts publishing.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking Issue] queue.ts already existed from 03-03**
- **Found during:** Pre-execution inspection
- **Issue:** Plan 03-03 was executed but no SUMMARY.md was created; however, `src/lib/execution/queue.ts` and `src/lib/execution/agent-runner.ts` were already present from that execution
- **Fix:** Used existing queue.ts without modification — no deviation in functionality
- **Outcome:** No blocking issue in practice; 03-03 artifacts present on disk

## Issues Encountered

None — all 4 routes compiled cleanly on first pass. TypeScript verified with `npx tsc --noEmit`.

## User Setup Required

None — all changes are server-side route handlers. No new env vars or external services required beyond what was already configured (Redis URL via REDIS_URL env var).

## Next Phase Readiness

- 03-05 (execution monitor UI) can now consume `/api/executions/${runId}/stream` via EventSource
- 03-05 can fetch initial run state from `GET /api/executions/${runId}`
- 03-06 (triggers) can POST to `/api/executions` to enqueue cron/webhook/chat-triggered runs
- The Run button in the canvas toolbar should POST to `/api/executions` with `{ workflowId }` and open the SSE stream with the returned `runId`

---
*Phase: 03-execution-engine-llm-gateway-and-triggers*
*Completed: 2026-02-27*

## Self-Check: PASSED

- FOUND: src/app/api/executions/route.ts
- FOUND: src/app/api/executions/[runId]/route.ts
- FOUND: src/app/api/executions/[runId]/stream/route.ts
- FOUND: src/app/api/executions/[runId]/cancel/route.ts
- FOUND commit: 7033e59 (Task 1)
- FOUND commit: ba2aafd (Task 2)
