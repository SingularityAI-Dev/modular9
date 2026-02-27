---
phase: 02-canvas-plugin-system
plan: 02
subsystem: ui
tags: [react-flow, xyflow, zustand, canvas, zustand-shallow, drag-drop]

# Dependency graph
requires:
  - phase: 01-foundation
    provides: Next.js platform shell (layout, sidebar, topbar) and canvas page stub

provides:
  - ReactFlow canvas at /canvas with dot-grid background, pan/zoom, snap-to-grid (16px)
  - Zustand canvas store (useCanvasStore) managing nodes, edges, and workflow metadata
  - ReactFlowProvider scoped to canvas route layout for useReactFlow() access
  - Dark mode canvas matching platform theme with empty-state hint text
  - Performance foundation: module-scope nodeTypes, useShallow selectors, isDirty on dragStop only

affects:
  - 02-03 (plugin library sidebar - needs ReactFlowProvider + useCanvasStore)
  - 02-04 (specialist node component - adds to nodeTypes in canvas-shell.tsx)
  - 02-05 (drag-from-sidebar - uses useReactFlow().screenToFlowPosition)
  - 02-06 (workflow persistence - uses useCanvasStore setNodes/setEdges/setWorkflow)

# Tech tracking
tech-stack:
  added:
    - "@xyflow/react@12.10.1 — ReactFlow canvas, Background, Controls, BackgroundVariant"
    - "zustand@5.0.11 — canvas state management"
  patterns:
    - "Zustand store with React Flow: onNodesChange/onEdgesChange/onConnect handlers"
    - "useShallow from zustand/react/shallow (zustand v5 API — not shallow from zustand/shallow)"
    - "nodeTypes defined at module scope to prevent React Flow node re-mount warning"
    - "isDirty only set on explicit actions, not onNodesChange drag events"
    - "ReactFlowProvider in layout.tsx (not page.tsx) to cover future sidebar drag logic"

key-files:
  created:
    - src/lib/canvas/store.ts
    - src/components/canvas/canvas-shell.tsx
    - src/app/(platform)/canvas/layout.tsx
  modified:
    - src/app/(platform)/canvas/page.tsx
    - src/app/globals.css
    - package.json
    - package-lock.json

key-decisions:
  - "useShallow from zustand/react/shallow (not shallow from zustand/shallow) — zustand v5 API changed; two-argument create selector removed"
  - "ReactFlowProvider in canvas layout.tsx (not wrapped in canvas-shell.tsx) — scopes provider to entire canvas route so plugin library sidebar can use useReactFlow() for drag coordinates"
  - "onNodesChange does NOT set isDirty — position events fire continuously during drag; markDirty() called from onNodeDragStop only"
  - "@xyflow/react CSS import added to globals.css before tailwindcss — React Flow requires its base styles to render correctly"

patterns-established:
  - "Pattern 1: Zustand canvas store with React Flow applyNodeChanges/applyEdgeChanges/addEdge handlers"
  - "Pattern 2: useShallow (zustand v5) for selective store subscriptions in canvas components"
  - "Pattern 3: Module-scope nodeTypes object to prevent React Flow re-mount warning (Pitfall 2)"

requirements-completed: [CANV-01, CANV-02, CANV-03, CANV-04, CANV-05, CANV-06]

# Metrics
duration: 2min
completed: 2026-02-27
---

# Phase 2 Plan 02: Canvas Infrastructure Summary

**@xyflow/react canvas at /canvas with Zustand store, dot-grid dark mode, snap-to-grid, pan/zoom, and ReactFlowProvider layout scoped to canvas route**

## Performance

- **Duration:** 2 min
- **Started:** 2026-02-27T19:45:57Z
- **Completed:** 2026-02-27T19:48:00Z
- **Tasks:** 2
- **Files modified:** 7

## Accomplishments

- Installed @xyflow/react@12.10.1 and zustand@5.0.11 with all required canvas dependencies
- Created Zustand canvas store with nodes, edges, workflow metadata, and all CRUD actions for node/edge management
- Built CanvasShell component with ReactFlow dark mode, dot-grid background (16px gap, slate-700), Controls, snap-to-grid, empty state hint, and keyboard delete support
- Scoped ReactFlowProvider to canvas layout.tsx so the entire canvas route (including future sidebar) has provider context

## Task Commits

Each task was committed atomically:

1. **Task 1: Install dependencies and create Zustand canvas store** - `741baa4` (feat)
2. **Task 2: Create canvas page, layout, and shell component** - `f940b22` (feat)

**Plan metadata:** (docs commit — see below)

## Files Created/Modified

- `src/lib/canvas/store.ts` - Zustand store: nodes, edges, workflow metadata, onNodesChange/onEdgesChange/onConnect, addNode, removeNodes, updateNodeData, setNodes, setEdges, setWorkflow, setWorkflowName, markDirty, markClean, reset
- `src/components/canvas/canvas-shell.tsx` - ReactFlow canvas with BackgroundVariant.Dots, Controls, colorMode=dark, snapToGrid 16px, empty state hint, deleteKeyCode, onNodeDragStop markDirty
- `src/app/(platform)/canvas/layout.tsx` - Client component wrapping children in ReactFlowProvider
- `src/app/(platform)/canvas/page.tsx` - Replaced placeholder with CanvasShell inside h-full w-full div
- `src/app/globals.css` - Added @xyflow/react CSS import before tailwindcss
- `package.json` / `package-lock.json` - Added @xyflow/react and zustand

## Decisions Made

- **useShallow (zustand v5 API):** The plan referenced `shallow` from `zustand/shallow` as the second argument to the store selector. Zustand v5 removed the two-argument `create` selector API. Fixed by using `useShallow` from `zustand/react/shallow` wrapped around the selector function. This is the correct zustand v5 pattern.
- **ReactFlowProvider in layout.tsx:** Placed the provider at the layout level (not inside canvas-shell.tsx) so future Plan 05 drag-from-sidebar logic in the plugin library can use `useReactFlow().screenToFlowPosition()` without provider being too narrow (Pitfall 1 in RESEARCH.md).
- **No @xyflow/react CSS import in component file:** Added to globals.css before tailwindcss per plan instructions — ensures React Flow base styles load before Tailwind can override.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed zustand/shallow shallow selector API for zustand v5**
- **Found during:** Task 2 (canvas-shell.tsx TypeScript check)
- **Issue:** Plan specified `useCanvasStore(selector, shallow)` two-argument pattern, which was removed in zustand v5. TypeScript errors: "Property 'nodes' does not exist on type 'unknown'" and "Expected 0-1 arguments, but got 2"
- **Fix:** Replaced `shallow` import from `zustand/shallow` with `useShallow` from `zustand/react/shallow`, and wrapped selector with `useShallow(...)` as a single-argument pattern
- **Files modified:** `src/components/canvas/canvas-shell.tsx`
- **Verification:** `npx tsc --noEmit` passes with zero errors
- **Committed in:** f940b22 (Task 2 commit)

---

**Total deviations:** 1 auto-fixed (Rule 1 — bug in plan's zustand API usage)
**Impact on plan:** Single-line fix to match zustand v5 API. No scope creep. Functionally identical behavior.

## Issues Encountered

None beyond the zustand v5 API deviation documented above.

## User Setup Required

None - no external service configuration required. Canvas renders at /canvas immediately (requires authenticated session from Phase 1).

## Next Phase Readiness

- Canvas infrastructure is fully operational — ReactFlow rendering at /canvas
- Zustand store ready to receive nodes from Plan 04 (specialist node) and Plan 05 (drag-from-sidebar)
- ReactFlowProvider scope covers entire canvas route including sidebar area
- Performance foundation in place: module-scope nodeTypes, useShallow selectors, isDirty on dragStop only
- Plan 03 (plugin library sidebar) can begin immediately — no blockers

---
*Phase: 02-canvas-plugin-system*
*Completed: 2026-02-27*
