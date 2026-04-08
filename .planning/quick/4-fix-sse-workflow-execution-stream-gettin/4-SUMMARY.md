---
phase: 4-fix-sse-workflow-execution-stream-gettin
plan: 1
subsystem: execution-monitoring
tags: [sse, reconnect, visibility, redis, streaming]
requires:
  - Upstash Redis (Vercel path) / ioredis (Docker path)
  - executionHistory table (IDOR auth)
  - EventSource (browser)
provides:
  - Monotonic event IDs on every published execution event
  - GET /api/executions/[runId]/state snapshot endpoint
  - GET /api/executions/[runId]/events?after=N replay endpoint
  - SSE stream honors Last-Event-ID (header + ?lastEventId query)
  - Visibility-aware reconnecting SSE hook with state catch-up
affects:
  - src/hooks/use-execution-stream.ts (refactored into shared dispatcher)
  - src/components/canvas/execution-monitor.tsx (reconnecting indicator)
tech-stack:
  added: []
  patterns:
    - Transport-layer _eventId field injected by publish, stripped/ignored by client (not in ExecutionEvent union)
    - Single Redis list (run:{runId}:events) as source of truth for both Vercel + Docker paths
    - EventSource lastEventId ref (not state) to avoid re-render storms
    - Shared pure dispatcher function for live SSE + replayed events
key-files:
  created:
    - src/app/api/executions/[runId]/state/route.ts
    - src/app/api/executions/[runId]/events/route.ts
  modified:
    - src/lib/execution/inline-executor.ts
    - src/workers/execution.worker.ts
    - src/app/api/executions/[runId]/stream/route.ts
    - src/hooks/use-execution-stream.ts
    - src/components/canvas/execution-monitor.tsx
decisions:
  - _eventId is a transport-layer field (not added to ExecutionEvent union) to minimize type churn
  - Worker now RPUSHes to run:{runId}:events list (1h TTL) in addition to pub/sub — single replay source across both execution paths
  - Separate ioredis replay client in SSE Docker path (cannot LRANGE on a subscribed connection)
  - lastEventId passed as ?lastEventId query param (EventSource constructor can't set headers); backend still reads Last-Event-ID header as fallback
  - Snapshot reconstruction preferred over DB row (captures streamingOutput + traceData + lookAheadTokens); DB fallback only when list TTL expired
metrics:
  duration: ~5 minutes
  completed: 2026-04-08
  tasks: 2
  files: 7
---

# Phase quick-4 Plan 1: Fix SSE Workflow Execution Stream Summary

Backgrounded-tab SSE reconnection using monotonic event IDs, Redis-list replay, and a visibility-aware client hook.

## What Shipped

### Backend (Task 1 — commit `bbee814`)

1. **Monotonic `_eventId` injection** — both `inline-executor.ts` (Vercel) and `execution.worker.ts` (Docker) now maintain a `nextEventId` counter and wrap every published event as `{ ...event, _eventId: N }` before serialization. Guarantees stable ordering even under racy RPUSH.

2. **Unified event list** — `execution.worker.ts` now RPUSHes every published event to `run:{runId}:events` (with a one-shot `EXPIRE 3600`) in addition to the existing pub/sub publish. The Vercel path already used this list. Result: a single Redis key schema serves as replay source of truth regardless of execution path.

3. **SSE stream route** (`src/app/api/executions/[runId]/stream/route.ts`):
   - `send()` now accepts an optional `id` param and emits an `id: N\n` line before `event:` when present — this populates `EventSource.lastEventId` on the client.
   - Reads `Last-Event-ID` header OR `?lastEventId=N` query param (EventSource constructors cannot set custom headers).
   - Upstash path initializes `lastIndex = lastEventId + 1` to skip already-delivered events.
   - Docker path does a one-shot `LRANGE run:{runId}:events lastEventId+1 -1` on a dedicated replay ioredis client before subscribing to pub/sub, then flushes each replayed event with its `_eventId`.

4. **NEW `GET /api/executions/[runId]/state`** — auth-gated + IDOR-checked. Performs one LRANGE on the events list and reconstructs `{ status, nodeLogs, traceData, totalTokens, lookAheadTokens, lastEventId, errorMessage }` in memory. Falls back to `executionHistory` DB row (with `lastEventId: -1`) when the list is missing (terminal + TTL expired).

5. **NEW `GET /api/executions/[runId]/events?after=N`** — auth-gated + IDOR-checked. Returns `{ events, lastEventId, terminal? }` via `LRANGE run:{runId}:events after+1 -1`. Returns `{ events: [], terminal: true }` when the list is missing and DB shows a terminal status.

### Frontend (Task 2 — commit `c29e54e`)

1. **Refactored `useExecutionStream`**:
   - Extracted `dispatchEvent(prev, event)` as a pure state-transition function shared by live SSE handlers and catch-up replay — single codepath for all event → state transitions.
   - `lastEventIdRef` (ref, not state) tracks the most recent event ID from native `EventSource.lastEventId` (populated from `id:` frames) — avoids re-render storms.
   - `statusRef` mirrors `state.status` for the visibility listener closure.
   - Added `reconnecting: boolean` and `reconnectAttempts: number` to state shape.
   - Extracted `connect()` inside the effect; on reconnect, passes `?lastEventId=N` query param.

2. **Catch-up flow**:
   - `catchUp()`: fetch `/state` → `mergeSnapshot` (replaces nodeLogs/traceData/tokens, rebuilds timelineOrder from nodeLog order, detects currentNodeId) → if terminal, stop. Else fetch `/events?after=lastEventId` → apply each via shared `dispatchEvent` → reopen SSE via `connect()`.
   - `catchUpWithRetry()`: max 3 attempts, delays 500/1500/4000ms. Final failure sets `status: 'error'`.

3. **Visibility listener**: On `document.visibilityState === 'visible'`, if `EventSource.readyState === CLOSED` AND status is `running`/`connecting`/`error`, triggers `catchUpWithRetry()`.

4. **UI indicator**: `execution-monitor.tsx` header now renders a pulsing amber "Reconnecting…" label next to the status badge when `stream.reconnecting === true`.

5. **Backward compat**: If SSE frames lack `id:` lines (old backend), `lastEventIdRef` stays at `-1`, `/state` returns `lastEventId: -1`, `/events?after=-1` returns everything from index 0 — end-to-end still works, just with a full replay on reconnect.

## Deviations from Plan

None. Plan executed as written. One minor embellishment: added a `statusRef` to let the visibilitychange listener read fresh status without re-registering the handler on every status change (plan suggested `[runId, state.status]` deps but that would re-open/close the listener unnecessarily).

## Verification

- `pnpm tsc --noEmit` — no new errors in modified files. Pre-existing test-runner type errors in `src/__tests__/security/**` are out of scope (missing `@types/jest`, flagged as deferred in earlier phases).
- Manual reconnect test was not executed (requires running dev server + multi-minute workflow); plan designates it as the primary acceptance gate.

## Deferred / Out of Scope

- Pre-existing `@types/jest` missing in `src/__tests__/security/**` — unchanged by this plan.
- No tests added (manual QA is the designated acceptance path per plan).

## Self-Check: PASSED

Files created:
- FOUND: src/app/api/executions/[runId]/state/route.ts
- FOUND: src/app/api/executions/[runId]/events/route.ts

Files modified:
- FOUND: src/lib/execution/inline-executor.ts
- FOUND: src/workers/execution.worker.ts
- FOUND: src/app/api/executions/[runId]/stream/route.ts
- FOUND: src/hooks/use-execution-stream.ts
- FOUND: src/components/canvas/execution-monitor.tsx

Commits:
- FOUND: bbee814 (Task 1 — backend)
- FOUND: c29e54e (Task 2 — frontend)
