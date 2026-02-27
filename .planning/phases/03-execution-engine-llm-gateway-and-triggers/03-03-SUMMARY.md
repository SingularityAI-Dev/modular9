---
phase: 03-execution-engine-llm-gateway-and-triggers
plan: 03
subsystem: infra
tags: [bullmq, worker, redis, pub-sub, execution, dag, ioredis, drizzle]

# Dependency graph
requires:
  - phase: 03-01
    provides: "topologicalSort() in dag.ts, checkTokenLimit() in limits.ts, normalizeError() in error-normalizer.ts, Phase 3 schema (executionHistory)"
  - phase: 03-02
    provides: "callLLM() unified LLM gateway with BYOK key resolution and streaming"
  - phase: 02-01
    provides: "loadSkillContent() in plugins/registry.ts, SpecialistNodeData type"
provides:
  - "BullMQ execution worker process at src/workers/execution.worker.ts — npm run worker:dev"
  - "runAgentNode() per-node orchestration in src/lib/execution/agent-runner.ts"
  - "executionQueue shared BullMQ Queue instance in src/lib/execution/queue.ts"
  - "Worker service added to docker-compose.yml"
affects:
  - 03-04-execution-api-routes
  - 03-05-sse-monitor
  - 03-06-triggers

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "BullMQ Worker uses host/port connection config (not ioredis instance) — BullMQ bundles its own internal ioredis version, passing standalone ioredis instance causes type incompatibility"
    - "Per-run ioredis clients — pub client and cancel-check client created inside job processor, disconnected in finally block (EXEC-05 isolation)"
    - "BullMQ Queue and Worker use parseRedisConnection() helper — parses REDIS_URL to host/port for cross-environment compatibility"
    - "Cancel polling pattern: GET cancel:{runId} after each node — set by POST /api/executions/[runId]/cancel"
    - "Redis pub/sub channel keyed by runId: publish to run:{runId}, SSE route subscribes to same"

key-files:
  created:
    - src/lib/execution/queue.ts
    - src/lib//execution/agent-runner.ts
    - src/workers/execution.worker.ts
  modified:
    - docker-compose.yml
    - package.json

key-decisions:
  - "BullMQ Worker connection must use host/port config object, not ioredis instance — BullMQ 5.x bundles its own ioredis internally; passing the standalone ioredis/Redis instance causes TypeScript type mismatch due to duplicate AbstractConnector classes"
  - "REDIS_URL parsed to host/port via URL constructor — more portable than relying on ioredis URL string support through BullMQ's internal ioredis"
  - "Per-run pub/cancel clients created inside job processor body — guarantees each concurrent run gets completely isolated ioredis instances, preventing cross-run subscription/state contamination"
  - "Fire-and-forget for onChunk publish — void onEvent() inside callLLM onChunk callback avoids blocking the streaming pipeline; chunk delivery errors are non-fatal"
  - "EXEC-03 skills-only scope: MCP tool loading deferred — skill markdown body loaded via loadSkillContent() as system prompt, no MCP client spawning in Phase 3"

patterns-established:
  - "Worker isolation: each run gets its own AbortController + fresh ioredis clients, never shared globals"
  - "DB update lifecycle: updateRunStatus (start) → updateRunComplete/updateRunError (finish) — always in try/catch/finally"
  - "Graceful shutdown: SIGTERM/SIGINT → worker.close() → process.exit(0)"

requirements-completed: [EXEC-01, EXEC-02, EXEC-03, EXEC-04, EXEC-05, EXEC-06]

# Metrics
duration: 4min
completed: 2026-02-27
---

# Phase 3 Plan 03: Execution Worker Summary

**BullMQ worker process traversing the workflow DAG via topological sort, calling the LLM gateway per node with skill system prompts, publishing SSE events to Redis pub/sub, and enforcing token ceiling and wall-clock timeout**

## Performance

- **Duration:** 4 min
- **Started:** 2026-02-27T21:22:51Z
- **Completed:** 2026-02-27T21:26:20Z
- **Tasks:** 2
- **Files modified:** 5

## Accomplishments

- Standalone BullMQ worker (`npm run worker:dev`) processes jobs from `workflow-executions` queue, completely outside Next.js
- DAG traversal via `topologicalSort()` ensures deterministic execution order — no LLM routing (EXEC-01, EXEC-06)
- `runAgentNode()` loads plugin skill as system prompt, calls LLM gateway with streaming, emits `node:chunk` events (EXEC-03 partial — skills only)
- Per-run `AbortController` for wall-clock timeout; `checkTokenLimit()` after each node (EXEC-04)
- Redis pub/sub channel `run:{runId}` receives `node:start`, `node:chunk`, `node:complete`, `node:error`, `run:complete`, `run:error` events (EXEC-02)
- Each run gets isolated `AbortController` + fresh ioredis clients — no cross-run state (EXEC-05)
- Worker service added to `docker-compose.yml` — depends on `migrate` and `redis` health checks

## Task Commits

Each task was committed atomically:

1. **Task 1: Create shared queue instance and agent runner** - `4c83454` (feat)
2. **Task 2: Create BullMQ worker process and add to docker-compose** - `5f5c823` (feat)

**Plan metadata:** (combined with state update commit)

## Files Created/Modified

- `src/lib/execution/queue.ts` — Shared BullMQ Queue instance (`executionQueue`) for `workflow-executions`; REDIS_URL-aware connection
- `src/lib/execution/agent-runner.ts` — `runAgentNode()`: validates node config, loads skill, calls `callLLM()`, emits SSE events
- `src/workers/execution.worker.ts` — BullMQ Worker process: DAG traversal, per-node execution, SSE publishing, DB updates, graceful shutdown
- `docker-compose.yml` — Added `worker` service (reuses app Dockerfile target, `npm run worker:dev`)
- `package.json` — Added `worker` and `worker:dev` npm scripts

## Decisions Made

- **BullMQ host/port connection:** Passing an ioredis instance to BullMQ Worker causes TypeScript type conflicts because BullMQ 5.x bundles its own internal ioredis version. The fix is to pass a plain `{ host, port }` config object and let BullMQ construct its own ioredis instance internally. `REDIS_URL` is parsed via `new URL()` to extract host/port.
- **Per-run ioredis clients:** The pub client and cancel-check client are created inside the job processor body (not at module level) so each concurrent run gets completely fresh clients. Disconnected in the `finally` block.
- **Fire-and-forget `onChunk` publish:** The `onChunk` callback inside `callLLM` fires on every streaming text delta. Publishing is async but `void onEvent()` is used to avoid blocking the streaming pipeline — chunk delivery errors are non-fatal (the chunk was already generated).
- **Skills-only EXEC-03 scope:** MCP tool loading deferred per RESEARCH.md Open Question #4. The skill's markdown body (from `loadSkillContent()`) serves as the complete system prompt in Phase 3.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] BullMQ Worker `connection` type conflict with standalone ioredis**
- **Found during:** Task 2 (create execution.worker.ts) during `npx tsc --noEmit`
- **Issue:** TypeScript error TS2322 — `Redis` (standalone ioredis) is not assignable to `ConnectionOptions` because BullMQ 5.x ships with its own bundled ioredis. The `AbstractConnector.connecting` property is `protected` in both but they are treated as different classes.
- **Fix:** Changed from `createRedisClient()` for BullMQ Worker `connection` to a `getRedisConnectionConfig()` helper returning `{ host, port }`. BullMQ constructs its own ioredis instance internally using this plain config. Per-run pub/cancel clients continue to use standalone ioredis (fine — those are plain `publish`/`get` calls, not BullMQ internals).
- **Files modified:** `src/workers/execution.worker.ts`
- **Verification:** `npx tsc --noEmit` passes cleanly after fix
- **Committed in:** `5f5c823` (part of Task 2 commit)

---

**Total deviations:** 1 auto-fixed (Rule 1 - bug: BullMQ/ioredis version conflict)
**Impact on plan:** Required fix for compilation. No scope creep. All plan requirements met.

## Issues Encountered

None beyond the ioredis version conflict documented above.

## Next Phase Readiness

- Worker is ready to receive jobs — needs `executionQueue.add('run', jobData)` from a Next.js API route
- SSE endpoint (plan 03-05) can subscribe to `run:{runId}` Redis channel
- `cancel:{runId}` key polling is in place — cancel API route (plan 03-04) just needs to `SET cancel:{runId} 1`
- All EXEC-01 through EXEC-06 requirements completed (EXEC-03 partial — skills-only, MCP tools deferred)
- TypeScript compiles cleanly with no errors

---
*Phase: 03-execution-engine-llm-gateway-and-triggers*
*Completed: 2026-02-27*
