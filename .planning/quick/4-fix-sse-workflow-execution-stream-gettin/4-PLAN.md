---
phase: 4-fix-sse-workflow-execution-stream-gettin
plan: 1
type: execute
wave: 1
depends_on: []
files_modified:
  - src/lib/execution/inline-executor.ts
  - src/lib/execution/worker.ts
  - src/app/api/executions/[runId]/stream/route.ts
  - src/app/api/executions/[runId]/state/route.ts
  - src/app/api/executions/[runId]/events/route.ts
  - src/hooks/use-execution-stream.ts
  - src/components/canvas/execution-monitor.tsx
autonomous: true
requirements:
  - SSE-RECONNECT-01
  - SSE-RECONNECT-02
  - SSE-RECONNECT-03
must_haves:
  truths:
    - "SSE events carry monotonic integer IDs per execution"
    - "GET /api/executions/:runId/state returns full current execution state (status, nodeLogs, traceData, lastEventId) in <50ms"
    - "GET /api/executions/:runId/events?after=:id returns events emitted after that ID"
    - "When tab returns to visible and connection is dead, client fetches state, applies missed events, and reopens SSE with Last-Event-ID"
    - "If backend reports terminal status on catch-up, client renders final state without reopening SSE"
    - "UI shows 'Reconnecting...' indicator during catch-up"
  artifacts:
    - path: "src/app/api/executions/[runId]/state/route.ts"
      provides: "Current execution state snapshot endpoint"
      exports: ["GET"]
    - path: "src/app/api/executions/[runId]/events/route.ts"
      provides: "Missed events replay endpoint"
      exports: ["GET"]
    - path: "src/hooks/use-execution-stream.ts"
      provides: "Visibility-aware reconnecting SSE hook"
      contains: "visibilitychange"
  key_links:
    - from: "src/lib/execution/inline-executor.ts"
      to: "Redis List run:{runId}:events"
      via: "publish() with monotonic eventId injected into event payload"
      pattern: "eventId"
    - from: "src/app/api/executions/[runId]/stream/route.ts"
      to: "EventSource client"
      via: "SSE frame 'id: N' line + state+events replay on ?after="
      pattern: "id: "
    - from: "src/hooks/use-execution-stream.ts"
      to: "/api/executions/:runId/state and /events"
      via: "fetch on visibilitychange when connection stale"
      pattern: "document.visibilityState"
---

<objective>
Fix SSE workflow execution streams being killed when the browser tab is backgrounded. Add monotonic event IDs, backend catch-up endpoints (state + events replay), and a visibility-aware reconnecting client that seamlessly restores execution state when the tab returns.

Purpose: Users currently lose all workflow progress visibility when switching tabs for >30s — the backend finishes but the UI is stuck. This is a severe UX regression for long-running workflows.
Output: Backend event IDs, two new catch-up endpoints, and a reconnecting SSE hook with visibility detection.
</objective>

<execution_context>
@/Users/rainierpotgieter/.claude/get-shit-done/workflows/execute-plan.md
@/Users/rainierpotgieter/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@CLAUDE.md
@src/lib/execution/inline-executor.ts
@src/lib/execution/worker.ts
@src/app/api/executions/[runId]/stream/route.ts
@src/app/api/executions/[runId]/route.ts
@src/hooks/use-execution-stream.ts
@src/types/execution.ts
</context>

<tasks>

<task type="auto">
  <name>Task 1: Backend — event IDs + state/events catch-up endpoints</name>
  <files>
    src/lib/execution/inline-executor.ts
    src/lib/execution/worker.ts
    src/app/api/executions/[runId]/stream/route.ts
    src/app/api/executions/[runId]/state/route.ts
    src/app/api/executions/[runId]/events/route.ts
  </files>
  <action>
    Add monotonic event IDs and two catch-up endpoints. DO NOT refactor the existing dual-path (Upstash polling vs ioredis pub/sub) — extend it.

    1. **Event ID assignment (inline-executor.ts — Vercel path):**
       - The Upstash Redis List `run:{runId}:events` is already append-only; the index in the list IS the monotonic ID (0-based). No schema change needed — when publishing, read the return value of `RPUSH` (which is the new list length) and treat `length - 1` as that event's ID. Store ID onto a locally tracked counter AND include it as `_eventId` on the published JSON payload so downstream (SSE route) can read it without re-querying.
       - Modify the `publish()` closure: maintain `let nextEventId = 0`, wrap event as `{ ...event, _eventId: nextEventId++ }` before `JSON.stringify` + `rpush`. This guarantees monotonic IDs even if RPUSH is racy.

    2. **Event ID assignment (worker.ts — BullMQ/ioredis path):**
       - Find the publish helper that does `redis.publish(\`run:${runId}\`, ...)`. Mirror the same `nextEventId++` counter approach. Additionally, `RPUSH` the same `{ ...event, _eventId }` payload to `run:{runId}:events` list (with a TTL via `EXPIRE` of 1 hour) so the replay endpoint has a single source of truth regardless of execution path. This is the key architectural call: both paths now produce the same Redis List, and pub/sub remains only for low-latency fanout in the Docker path.
       - Add `EXPIRE run:{runId}:events 3600` once per run on the first publish.

    3. **SSE stream route — emit `id:` frames:**
       - In both `buildUpstashPollingStream` and `buildRedisStream`, modify `send(event, data)` to accept an optional `id` and emit `id: ${id}\n` before the `event:` line when present. Pull `_eventId` off the event payload (remove it before sending `data:` to avoid leaking internals, OR leave it — simpler: leave it; client ignores unknown fields).
       - Handle `Last-Event-ID` header on the GET: if present, before starting the live stream, fetch `LRANGE run:{runId}:events (lastEventId+1) -1` and flush those events first, then continue live. For the Upstash path, initialize `lastIndex = parseInt(lastEventIdHeader) + 1` instead of 0. For the Redis path, do an `LRANGE` once at connect, flush, then subscribe (may double-deliver the latest few — client must dedupe by `_eventId`).
       - Backward compat: events without `_eventId` are still sent normally (no `id:` line); existing clients keep working.

    4. **NEW GET /api/executions/[runId]/state/route.ts:**
       - Auth-gated (use `getSessionUserId` + IDOR check against `executionHistory` like the existing `/route.ts`). Must run on `runtime = "nodejs"`.
       - Return JSON: `{ runId, status, nodeLogs, traceData, lastEventId, totalTokens, errorMessage }`.
       - Source of truth: read the Redis List `run:{runId}:events` via Upstash (or ioredis for Docker — reuse the env detection from stream route). Scan all events, reconstruct `nodeLogs` map, `traceData` map, `totalTokens`, `status` from terminal event, and set `lastEventId = list.length - 1`. If list is empty OR execution is terminal in DB, fall back to `executionHistory.nodeLogs` JSONB column + DB status, and set `lastEventId = -1`.
       - Target <50ms: the LRANGE is a single round trip; reconstruction is in-memory.

    5. **NEW GET /api/executions/[runId]/events/route.ts:**
       - Auth-gated + IDOR. Accept `?after=N` query param. Return `{ events: [...], lastEventId: M }` — LRANGE `run:{runId}:events (after+1) -1`. Each event keeps its `_eventId`. If list missing (terminal + TTL expired), return `{ events: [], lastEventId: after, terminal: true }`.

    Avoid: Do NOT introduce a new Redis key schema; reuse `run:{runId}:events`. Do NOT add event IDs to the TypeScript `ExecutionEvent` union — `_eventId` is a transport-layer field injected by publish and stripped/ignored at consume.
  </action>
  <verify>
    <automated>cd /Users/rainierpotgieter/development/modular9 &amp;&amp; pnpm tsc --noEmit</automated>
    <manual>
      1. Start a workflow locally. curl GET /api/executions/{runId}/state → returns JSON with lastEventId &gt;= 0 and populated nodeLogs.
      2. curl GET /api/executions/{runId}/events?after=0 → returns events after index 0.
      3. curl -N /api/executions/{runId}/stream with header `Last-Event-ID: 2` → stream begins by replaying events 3+.
      4. Inspect raw SSE frames — confirm `id: N` lines appear before `event:` lines.
    </manual>
    <sampling_rate>run after task commits</sampling_rate>
  </verify>
  <done>
    TypeScript compiles. Both state and events endpoints return valid JSON with correct shapes and respect IDOR. SSE stream emits `id:` lines and honors `Last-Event-ID` by replaying from the Redis List. Inline-executor and worker both tag published events with monotonic `_eventId` and worker additionally RPUSHes to the events list.
  </done>
</task>

<task type="auto">
  <name>Task 2: Frontend — visibility-aware reconnecting SSE hook + UI indicator</name>
  <files>
    src/hooks/use-execution-stream.ts
    src/components/canvas/execution-monitor.tsx
  </files>
  <action>
    Refactor `useExecutionStream` to support visibility-aware reconnection with state catch-up. This is the bulk of the frontend work.

    1. **Track `lastEventId` in a ref (not state — avoids re-render storms):**
       - Add `const lastEventIdRef = useRef&lt;number&gt;(-1)`. On every SSE event handler, parse `e.lastEventId` (native EventSource property populated from `id:` frames) and update the ref: `if (e.lastEventId) lastEventIdRef.current = parseInt(e.lastEventId, 10)`.
       - Also add `reconnecting: boolean` and `reconnectAttempts: number` to `ExecutionStreamState`, initialized to false/0.

    2. **Extract connection setup into a stable `connect()` function:**
       - Move the EventSource creation + all `addEventListener` calls into a `connect()` closure inside the effect. Call it initially. This makes reconnection a single function call.
       - The `EventSource` constructor does NOT support custom headers (so `Last-Event-ID` cannot be set directly). Instead, pass it as a query param: `new EventSource(\`/api/executions/${runId}/stream?lastEventId=${lastEventIdRef.current}\`)` and have the backend read it from the URL in addition to the header. Update Task 1's stream route to accept `?lastEventId=N` query param as a fallback. (Amend Task 1 if this wasn't handled — add it to the route's URL parsing.)

    3. **Add a `catchUp()` async function:**
       ```
       async function catchUp() {
         setState(prev => ({ ...prev, reconnecting: true }))
         // 1. Fetch state snapshot
         const stateRes = await fetch(`/api/executions/${runId}/state`)
         if (!stateRes.ok) throw new Error('state fetch failed')
         const snapshot = await stateRes.json()
         // 2. Merge snapshot into local state (nodeLogs, traceData, status, totalTokens)
         setState(prev => mergeSnapshot(prev, snapshot))
         lastEventIdRef.current = snapshot.lastEventId
         // 3. If terminal, stop — no SSE reconnect
         if (['complete','error','cancelled'].includes(snapshot.status)) {
           setState(prev => ({ ...prev, reconnecting: false, status: snapshot.status }))
           return
         }
         // 4. Fetch missed events since lastEventId
         const eventsRes = await fetch(`/api/executions/${runId}/events?after=${snapshot.lastEventId}`)
         const { events, lastEventId } = await eventsRes.json()
         // 5. Apply each missed event via the same handler logic (extract handlers into a dispatch(event) function)
         for (const ev of events) dispatchEvent(ev)
         lastEventIdRef.current = lastEventId
         // 6. Reopen SSE with lastEventId query param
         setState(prev => ({ ...prev, reconnecting: false }))
         connect()
       }
       ```
       - `dispatchEvent(ev)` is a new pure function that takes an `ExecutionEvent` and performs the same state mutations as the `es.addEventListener` callbacks. Refactor existing handlers to delegate to this function so catch-up and live SSE share exactly one codepath.
       - `mergeSnapshot` hydrates `nodeLogs` Map, `traceData` Map, `timelineOrder`, `totalTokens`, and `currentNodeId` from the state endpoint payload.

    4. **visibilitychange listener:**
       ```
       useEffect(() => {
         if (!runId) return
         const onVisible = () => {
           if (document.visibilityState !== 'visible') return
           const es = eventSourceRef.current
           const isDead = !es || es.readyState === EventSource.CLOSED
           const isActive = state.status === 'running' || state.status === 'connecting' || state.status === 'error'
           if (isDead &amp;&amp; isActive) {
             void catchUpWithRetry()
           }
         }
         document.addEventListener('visibilitychange', onVisible)
         return () => document.removeEventListener('visibilitychange', onVisible)
       }, [runId, state.status])
       ```

    5. **Retry with backoff:**
       - `catchUpWithRetry` wraps `catchUp` with max 3 attempts, delays 500ms / 1500ms / 4000ms. On final failure, set `status: 'error'`, `error: 'Reconnection failed after 3 attempts'`.
       - Increment `reconnectAttempts` in state for each retry.

    6. **UI indicator (execution-monitor.tsx):**
       - Read `reconnecting` from the hook return. Render a small badge near the status indicator: `{reconnecting &amp;&amp; &lt;span className="text-xs text-amber-400 animate-pulse"&gt;Reconnecting...&lt;/span&gt;}`. Place it next to the existing status display — find the header/toolbar area of the monitor.
       - If execution-monitor.tsx doesn't currently render status, add the badge wherever `useExecutionStream` is consumed. Use Grep to find the consumer if the file path differs.

    7. **Backward compat:** If `e.lastEventId` is empty (old backend), `lastEventIdRef.current` stays at `-1`, state endpoint returns `lastEventId: -1`, events endpoint returns from index 0. System still works end-to-end, just replays from start on reconnect.

    Avoid: Do NOT use `window.focus` — spec requires `document.visibilityState`. Do NOT add dependencies (no react-use, no SWR for polling). Do NOT retry on terminal status.
  </action>
  <verify>
    <automated>cd /Users/rainierpotgieter/development/modular9 &amp;&amp; pnpm tsc --noEmit &amp;&amp; pnpm lint src/hooks/use-execution-stream.ts</automated>
    <manual>
      1. Start dev server, kick off a workflow with 3+ nodes (each taking ~30s).
      2. Switch to another tab for 2+ minutes.
      3. Return to the Modular9 tab — observe "Reconnecting..." indicator briefly, then full state restoration (all completed nodes visible, current node up-to-date, or run:complete if finished).
      4. Check DevTools Network: single /state call, single /events call, single new EventSource connection.
      5. DevTools Console: no duplicate event errors (dedupe by _eventId works).
    </manual>
    <sampling_rate>run after task commits; manual verification is the primary acceptance test</sampling_rate>
  </verify>
  <done>
    Hook listens for visibilitychange; on return with dead connection, fetches state + missed events, applies them through the shared dispatcher, and reopens SSE with lastEventId. UI shows Reconnecting indicator. Max 3 retries with backoff. Terminal executions skip reconnect. `pnpm tsc --noEmit` passes. Manual 2-minute background test restores state correctly.
  </done>
</task>

</tasks>

<verification>
- `pnpm tsc --noEmit` passes
- `pnpm lint` passes on modified files
- End-to-end manual test: start workflow → background tab 2min → return → state fully restored
- Backward compat: existing executions (no _eventId) still stream normally
- Terminal executions don't reconnect
</verification>

<success_criteria>
- Backend emits monotonic event IDs via SSE `id:` frames
- GET /state and /events endpoints return correct, auth-gated data in <50ms typical
- Frontend detects visibility return, catches up state, and resumes SSE seamlessly
- User can background the tab for 2+ minutes and see full workflow state on return
- No new runtime dependencies added
</success_criteria>

<output>
After completion, create `.planning/quick/4-fix-sse-workflow-execution-stream-gettin/4-SUMMARY.md`
</output>
