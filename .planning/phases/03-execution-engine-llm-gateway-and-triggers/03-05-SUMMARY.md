---
phase: 03-execution-engine-llm-gateway-and-triggers
plan: 05
subsystem: ui, execution
tags: [react, sse, eventsource, react-markdown, remark-gfm, resizable-panels, shadcn, zustand, nextjs, typescript]

# Dependency graph
requires:
  - plan: 03-04
    provides: POST /api/executions (enqueue), GET /api/executions/[runId]/stream (SSE), POST /api/executions/[runId]/cancel
  - plan: 03-03
    provides: BullMQ worker, execution event publishing via Redis pub/sub

provides:
  - useExecutionStream hook: SSE consumer with per-node state management (TRIG-01, MNTR-01, MNTR-02)
  - ExecutionCard component: expandable per-node status/output card with streaming text (MNTR-01, MNTR-02)
  - ExecutionMonitor component: resizable bottom panel with token totals and node timeline (MNTR-01, MNTR-03)
  - Run/Stop buttons in CanvasToolbar: trigger execution and confirm cancellation (TRIG-01)
  - ResizablePanelGroup in CanvasShell: canvas + monitor layout with drag handle

affects:
  - 03-06-triggers (can now see execution output; Triggers button placeholder in toolbar)
  - Phase 4 (execution monitor ready for enhancement with richer metrics)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - EventSource SSE pattern — hook watches runId, creates EventSource on change, cleans up on unmount
    - Map-based node log accumulation — Map<nodeId, NodeLogWithStreaming> avoids array scan on each chunk event
    - Streaming text append pattern — streamingOutput string grows incrementally on node:chunk events
    - ResizablePanelGroup conditional panel — monitor panel conditionally added to panel group when monitorOpen
    - Auto-save before run — toolbar saves dirty workflow before POSTing to /api/executions

key-files:
  created:
    - src/hooks/use-execution-stream.ts — SSE hook subscribing to /api/executions/[runId]/stream
    - src/components/canvas/execution-card.tsx — expandable node execution card with react-markdown output
    - src/components/canvas/execution-monitor.tsx — bottom panel monitor with header, timeline, token totals
    - src/components/ui/alert-dialog.tsx — shadcn AlertDialog (added for Stop confirmation dialog)
  modified:
    - src/components/canvas/canvas-shell.tsx — ResizablePanelGroup layout, monitor state, run/stop callbacks
    - src/components/canvas/canvas-toolbar.tsx — Run button, Stop button with AlertDialog, Triggers placeholder

key-decisions:
  - "react-resizable-panels v4 uses orientation prop (not direction) — shadcn wrapper passes GroupProps through, TypeScript enforced the correct prop name"
  - "isExecuting derived from monitorOpen && activeRunId !== null in CanvasShell — avoids tracking run status separately; monitor open = execution considered active"
  - "ExecutionMonitor uses useExecutionStream internally (not props drilling) — runId is the only prop needed to drive full SSE state"
  - "Stop confirmation uses AlertDialog (not Popover) per locked user decision — shows brief confirmation before POSTing cancel"
  - "Cost estimation defaults to OpenAI gpt-4o-mini pricing (input $0.15/1M, output $0.60/1M) — approximate display only, not persisted"
  - "Map<nodeId, NodeLogWithStreaming> accumulates node logs in insertion order — Map preserves insertion order in V8, gives deterministic timeline rendering"

patterns-established:
  - "SSE hook pattern: useEffect watches runId, creates EventSource, registers named event listeners, returns cleanup. No polling, no websocket."
  - "Streaming output pattern: streamingOutput grows via += on node:chunk, final output set on node:complete. Card renders streamingOutput while running, output after complete."

requirements-completed: [TRIG-01, MNTR-01, MNTR-02, MNTR-03]

# Metrics
duration: 12min
completed: 2026-02-27
---

# Phase 3 Plan 5: Execution Monitor UI Summary

**Real-time execution monitor with SSE streaming hook, expandable per-node cards with token-by-token output, Run/Stop toolbar buttons, and resizable canvas+monitor layout**

## Performance

- **Duration:** 12 min
- **Started:** 2026-02-27T21:30:00Z
- **Completed:** 2026-02-27T23:27:22Z
- **Tasks:** 2
- **Files modified:** 6

## Accomplishments

- Created `useExecutionStream` hook that subscribes to `/api/executions/[runId]/stream` via EventSource, accumulates per-node logs with streaming output (Map-based for O(1) updates), handles all ExecutionEvent types, and cleans up on unmount or runId change
- Created `ExecutionCard` component with collapsible header (status dot, name, duration, token count) and expanded body (input monospace, streaming/rendered markdown output with react-markdown+remark-gfm, error display, token breakdown with raw/rendered toggle)
- Created `ExecutionMonitor` bottom panel showing VS Code-style monitor header (status badge, token total with cost estimate, close button) and scrollable timeline of ExecutionCards
- Updated `CanvasShell` with vertical `ResizablePanelGroup` — canvas panel (70% default) + conditional monitor panel (30% default, 10-60% range, collapsible), wired run/stop state
- Updated `CanvasToolbar` with green Run button (auto-saves dirty workflow, POSTs to `/api/executions`), red Stop button (AlertDialog confirmation before POSTing `/cancel`), and Triggers placeholder (Plan 06)

## Task Commits

Each task was committed atomically:

1. **Task 1: Create SSE hook and execution card component** - `103aea6` (feat)
2. **Task 2: Create execution monitor panel and integrate into canvas shell** - `2b995a1` (feat)

**Plan metadata:** (this commit) (docs: complete plan)

## Files Created/Modified

- `src/hooks/use-execution-stream.ts` — EventSource SSE consumer; accumulates ExecutionStreamState with Map<nodeId, NodeLogWithStreaming>
- `src/components/canvas/execution-card.tsx` — Collapsible node card; react-markdown+remark-gfm for output; blinking cursor during streaming; raw/rendered toggle
- `src/components/canvas/execution-monitor.tsx` — Monitor panel; useExecutionStream; token cost estimation; ordered node timeline
- `src/components/ui/alert-dialog.tsx` — shadcn AlertDialog component (added for Stop confirmation)
- `src/components/canvas/canvas-shell.tsx` — ResizablePanelGroup with orientation="vertical"; monitorOpen/activeRunId state; run/stop callbacks to toolbar
- `src/components/canvas/canvas-toolbar.tsx` — Run + Stop + Triggers buttons; AlertDialog for stop confirmation; auto-save before run

## Decisions Made

- `orientation="vertical"` (not `direction="vertical"`) — react-resizable-panels v4 renamed the prop; TypeScript caught the error immediately during type check.
- `isExecuting` derived from `monitorOpen && activeRunId !== null` — avoids duplicating execution status tracking; the monitor being open with a runId is the ground truth for whether execution is active in the UI.
- `ExecutionMonitor` calls `useExecutionStream(runId)` internally — runId is the only coupling point. No prop drilling of event state through CanvasShell.
- Stop button uses `AlertDialog` (modal) not `Popover` — per locked user decision: "One-click stop with brief confirmation dialog."
- Token cost defaults to OpenAI gpt-4o-mini pricing — approximate display for user awareness; denominated model pricing not exposed in current execution events.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed react-resizable-panels orientation prop name**
- **Found during:** Task 2 (canvas-shell.tsx ResizablePanelGroup)
- **Issue:** Plan specified `direction="vertical"` but react-resizable-panels v4 uses `orientation="vertical"` — TypeScript error TS2322 caught this immediately
- **Fix:** Changed `direction` to `orientation` in ResizablePanelGroup
- **Files modified:** src/components/canvas/canvas-shell.tsx
- **Verification:** `npx tsc --noEmit` passed cleanly after fix
- **Committed in:** `2b995a1` (Task 2 commit)

---

**Total deviations:** 1 auto-fixed (Rule 1 - Bug)
**Impact on plan:** Necessary fix — wrong prop name would cause silent layout failure (no vertical flex direction applied). No scope creep.

## Issues Encountered

None beyond the orientation prop name fix above.

## User Setup Required

None — all changes are client-side UI components. No new env vars, external services, or database migrations required.

## Next Phase Readiness

- 03-06 (Triggers) can use the Triggers placeholder button added to toolbar as the entry point
- Execution monitor is fully wired to the SSE stream — ready for production use
- Token cost display in monitor header provides real-time feedback to users
- Run/Stop flow is end-to-end: Run → POST /api/executions → SSE stream → monitor updates → Stop → AlertDialog → POST /cancel

---
*Phase: 03-execution-engine-llm-gateway-and-triggers*
*Completed: 2026-02-27*

## Self-Check: PASSED

- FOUND: src/hooks/use-execution-stream.ts
- FOUND: src/components/canvas/execution-card.tsx
- FOUND: src/components/canvas/execution-monitor.tsx
- FOUND: src/components/canvas/canvas-shell.tsx
- FOUND: 03-05-SUMMARY.md
- FOUND commit: 103aea6 (Task 1)
- FOUND commit: 2b995a1 (Task 2)
