---
phase: 03-execution-engine-llm-gateway-and-triggers
plan: 07
subsystem: ui
tags: [react, nextjs, shadcn, xyflow, zustand, sse, triggers, cron, webhook, chat, canvas]

# Dependency graph
requires:
  - phase: 03-execution-engine-llm-gateway-and-triggers
    provides: "03-05: ExecutionMonitor, useExecutionStream SSE hook, canvas shell with resizable panels"
  - phase: 03-execution-engine-llm-gateway-and-triggers
    provides: "03-06: trigger CRUD server actions, cron/webhook/chat backends, CRON_PRESETS constant"
provides:
  - TriggersPopover component with full CRUD for cron/webhook/chat triggers
  - ChatTriggerInput component sending natural language to /api/chat
  - Specialist node glowing border animations (blue=running, green=complete, red=error)
  - Canvas auto-pan to center the currently executing node via setCenter
  - SSE node status events wired to canvas store updateNodeData for live animations
affects:
  - 04-optimization-cache-and-evaluation
  - 05-api-keys-settings-and-billing

# Tech tracking
tech-stack:
  added:
    - "@radix-ui/react-popover (via shadcn popover)"
    - "@radix-ui/react-switch (via shadcn switch)"
  patterns:
    - "Callback bubbling: ExecutionMonitor exposes onCurrentNodeChange/onNodeStatusChange, CanvasShell owns the state and passes down"
    - "Fetch-on-open: triggers loaded when popover opens (not on component mount) to avoid unnecessary API calls"
    - "Shadow prop naming: renamed local workflowId in handleRun to savedId to avoid shadowing prop"

key-files:
  created:
    - src/components/canvas/triggers-popover.tsx
    - src/components/canvas/chat-trigger-input.tsx
    - src/components/ui/popover.tsx
    - src/components/ui/switch.tsx
  modified:
    - src/components/canvas/nodes/specialist-node.tsx
    - src/components/canvas/canvas-shell.tsx
    - src/components/canvas/canvas-toolbar.tsx
    - src/components/canvas/execution-monitor.tsx

key-decisions:
  - "ExecutionMonitor exposes onCurrentNodeChange + onNodeStatusChange callbacks — CanvasShell owns currentNodeId state to drive auto-pan without prop drilling through ReactFlow"
  - "Triggers popover fetches on popover open (not on mount) — avoids unnecessary getTriggers server action calls when user never opens the popover"
  - "ChatTriggerInput placed in toolbar (not monitor panel) — toolbar layout: Chat input | TriggersPopover | Run/Stop | Save"
  - "Webhook form shows HMAC secret only at creation time (TriggerRecord.config.webhookSecret) — secret is in the server response but masked in the UI with reveal toggle"
  - "getStatusClasses() replaces raw className array — pure function makes status-to-class mapping explicit and testable"

patterns-established:
  - "Canvas SSE bridge: ExecutionMonitor → callback → CanvasShell → updateNodeData() — SSE events in monitor panel drive visual state on canvas nodes"
  - "Auto-pan pattern: useEffect watches currentNodeId, calls getNode() then setCenter(x, y, { zoom: 1, duration: 600 })"

requirements-completed:
  - TRIG-02
  - TRIG-03
  - TRIG-04
  - MNTR-01
  - MNTR-05

# Metrics
duration: 7min
completed: 2026-02-28
---

# Phase 3 Plan 07: Trigger UI, Node Glow Animations, and Execution Auto-Pan Summary

**Shadcn Popover trigger CRUD UI (cron/webhook/chat), canvas node glowing border animations per SSE status events, and auto-pan to active node via useReactFlow setCenter**

## Performance

- **Duration:** 7 min
- **Started:** 2026-02-28T00:55:06Z
- **Completed:** 2026-02-28T01:01:58Z
- **Tasks:** 2
- **Files modified:** 8 (4 created, 4 modified)

## Accomplishments
- TriggersPopover: full CRUD popover with cron (presets + advanced), webhook (auto-URL + HMAC secret), and chat (one-click enable) trigger types
- ChatTriggerInput: natural language message input in toolbar that POSTs to /api/chat and shows match result
- specialist-node: `getStatusClasses()` adds blue pulse (running), green glow (complete), red glow (error) border animations
- canvas-shell: auto-pan via `setCenter` when `currentNodeId` changes, driven by SSE events bubbled up through ExecutionMonitor callbacks
- SSE bridge: ExecutionMonitor `onNodeStatusChange` → `useCanvasStore.getState().updateNodeData()` drives canvas node animations from execution events

## Task Commits

Each task was committed atomically:

1. **Task 1: Create triggers popover and chat trigger input** - `87cd66c` (feat)
2. **Task 2: Add node execution animations, auto-pan, and wire triggers to toolbar** - `7fa4ccd` (feat)

**Plan metadata:** `4624dc6` (docs: complete trigger UI and execution animation plan)

## Files Created/Modified
- `src/components/canvas/triggers-popover.tsx` - CRUD popover with cron/webhook/chat forms, toggle switch, delete
- `src/components/canvas/chat-trigger-input.tsx` - Natural language chat input with match result feedback
- `src/components/ui/popover.tsx` - shadcn Popover component (installed via CLI)
- `src/components/ui/switch.tsx` - shadcn Switch component (installed via CLI)
- `src/components/canvas/nodes/specialist-node.tsx` - Added `getStatusClasses()` for status-based glow border animations
- `src/components/canvas/canvas-shell.tsx` - Auto-pan via setCenter, node status callbacks, workflowId subscription for triggers
- `src/components/canvas/canvas-toolbar.tsx` - Replaced Triggers placeholder with TriggersPopover; added ChatTriggerInput
- `src/components/canvas/execution-monitor.tsx` - Added onCurrentNodeChange + onNodeStatusChange callback props

## Decisions Made
- ExecutionMonitor exposes `onCurrentNodeChange` and `onNodeStatusChange` callbacks — CanvasShell owns `currentNodeId` state to drive auto-pan without prop drilling through ReactFlow provider
- Triggers popover fetches on popover open (not on mount) — avoids unnecessary `getTriggers` server action calls when user never opens the popover
- ChatTriggerInput placed in toolbar area (not monitor panel) — keeps trigger controls co-located with Run/Stop
- Webhook form shows HMAC secret in-band at creation time (from TriggerRecord.config.webhookSecret) — masked by default with reveal toggle; user must copy before closing
- Renamed local `workflowId` variable in `handleRun` to `savedId` to avoid shadowing the `workflowId` prop

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- All trigger types have both backend (03-06) and UI (03-07)
- Canvas provides full visual execution feedback: node glow animations + auto-pan
- Phase 3 plans 03-01 through 03-07 complete; plan 03-08 is the final plan in this phase
- No blockers for Phase 4 (Optimization, Cache, and Evaluation)

---
*Phase: 03-execution-engine-llm-gateway-and-triggers*
*Completed: 2026-02-28*
