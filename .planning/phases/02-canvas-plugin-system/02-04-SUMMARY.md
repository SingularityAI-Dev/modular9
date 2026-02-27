---
phase: 02-canvas-plugin-system
plan: "04"
subsystem: ui
tags: [react-flow, xyflow, zustand, canvas, specialist-node, tabs, select, shadcn]

# Dependency graph
requires:
  - phase: 02-canvas-plugin-system
    plan: "01"
    provides: PluginManifest type, /api/plugins endpoint returning 4 MVP plugins
  - phase: 02-canvas-plugin-system
    plan: "02"
    provides: ReactFlow canvas with Zustand store, nodeTypes at module scope, useCanvasStore with updateNodeData

provides:
  - SpecialistNode custom React Flow node component with inline Plugin/Skill/Model tabs
  - SpecialistNodeData interface for typed node data
  - usePlugins() hook with module-level cache for /api/plugins fetching
  - IN handle (target, Position.Left) and OUT handle (source, Position.Right) per node
  - Status indicator dot with idle/pending/running/complete/error states
  - JSON and Settings icon buttons (console placeholders for Phase 3/v2 features)
  - nodeTypes = { specialist: SpecialistNode } registered at module scope in canvas-shell.tsx
  - shadcn Tabs component (tabs.tsx)

affects:
  - 02-05 (drag-from-sidebar creates specialist nodes — must set SpecialistNodeData fields)
  - 02-06 (workflow persistence saves/loads nodes with SpecialistNodeData — must handle all fields)
  - 03-agent-runner (reads pluginId, selectedSkill, selectedModel from SpecialistNodeData to run agents)

# Tech tracking
tech-stack:
  added:
    - "@radix-ui/react-tabs (via radix-ui meta-package, already installed) — shadcn Tabs component"
  patterns:
    - "nodrag CSS class on all interactive elements inside React Flow nodes — prevents click→drag race"
    - "nowheel CSS class on Select dropdowns inside React Flow — prevents canvas zoom when scrolling dropdowns"
    - "data as unknown as SpecialistNodeData — React Flow NodeProps uses Record<string,unknown> for data; double cast required"
    - "Module-level pluginCache variable — avoids repeated /api/plugins fetches across multiple nodes"
    - "useCanvasStore.getState().updateNodeData() — direct store access (not hook) avoids subscription overhead for write-only operations"

key-files:
  created:
    - src/components/canvas/nodes/specialist-node.tsx
    - src/components/ui/tabs.tsx
  modified:
    - src/components/canvas/canvas-shell.tsx

key-decisions:
  - "data as unknown as SpecialistNodeData double cast required — React Flow NodeProps.data is typed as Record<string,unknown> and cannot be directly cast to a concrete interface without the intermediate unknown cast"
  - "usePlugins() module-level cache (pluginCache variable) — simple approach with no extra dependency; avoids redundant fetches when multiple specialist nodes are on canvas simultaneously"
  - "Status dot is visual placeholder only — Phase 3 agent runner will drive actual status transitions via updateNodeData()"
  - "JSON and Settings buttons log to console — ADVF-01 (JSON editor) deferred to v2 per REQUIREMENTS.md; Phase 3 adds node settings"

patterns-established:
  - "Pattern 1: nodrag + nowheel on interactive elements inside React Flow nodes — required for correct click/scroll behavior"
  - "Pattern 2: SpecialistNodeData as typed data interface — future nodes should define their own typed data interface and use the same double-cast pattern"
  - "Pattern 3: useCanvasStore.getState() for write-only store access inside node event handlers — avoids re-render subscription"

requirements-completed: [NODE-01, NODE-02, NODE-03, NODE-04, NODE-05, NODE-06, NODE-07]

# Metrics
duration: 3min
completed: 2026-02-27
---

# Phase 2 Plan 04: Specialist Node Component Summary

**React Flow specialist node with inline Plugin/Skill/Model tabs, colored header strip, IN/OUT handles, status dot, and JSON/settings buttons — registered in canvas shell nodeTypes at module scope**

## Performance

- **Duration:** 3 min
- **Started:** 2026-02-27T19:56:53Z
- **Completed:** 2026-02-27T20:00:02Z
- **Tasks:** 2
- **Files modified:** 3

## Accomplishments
- SpecialistNode component: React.memo wrapped, 290+ lines, covers all 7 NODE requirements
- Inline Plugin/Skill/Model tabs using shadcn Tabs + Select with nodrag/nowheel guards preventing React Flow event conflicts
- Visible IN/OUT port handles using xyflow Handle component at Position.Left and Position.Right with pluginColor-matched styling
- Status indicator dot with 5 states (idle/pending/running/complete/error) including pulse animation for running
- usePlugins() hook with module-level cache — /api/plugins fetched once, shared across all nodes
- Canvas shell updated: specialist node registered in module-scope nodeTypes (no React Flow re-mount warning)

## Task Commits

Each task was committed atomically:

1. **Task 1: Create specialist node component with inline tabs and handles** - `76e4cf2` (feat)
2. **Task 2: Register specialist node type in canvas shell** - `ba8bd57` (feat)

**Plan metadata:** (docs commit — see below)

## Files Created/Modified
- `src/components/canvas/nodes/specialist-node.tsx` - SpecialistNode memo component: SpecialistNodeData interface, inline Tabs, Select dropdowns, Handle IN/OUT, status dot, JSON/settings buttons, usePlugins hook
- `src/components/ui/tabs.tsx` - shadcn Tabs component added (TabsList, TabsTrigger, TabsContent)
- `src/components/canvas/canvas-shell.tsx` - Added SpecialistNode import and `specialist: SpecialistNode` to module-scope nodeTypes

## Decisions Made
- **Double cast for NodeProps.data:** React Flow types `data` as `Record<string, unknown>` in NodeProps. Direct cast to `SpecialistNodeData` fails TypeScript. Used `data as unknown as SpecialistNodeData` — the standard pattern for React Flow custom nodes with typed data.
- **Module-level pluginCache:** Rather than using SWR or React Query (not in the project), implemented a simple module-level `pluginCache` variable. This ensures `/api/plugins` is fetched at most once per page load, even with many specialist nodes on the canvas.
- **useCanvasStore.getState() for writes:** Event handlers call `useCanvasStore.getState().updateNodeData()` directly instead of subscribing via hook. This is correct for write-only operations — avoids adding unnecessary re-render subscriptions.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Added shadcn Tabs component before creating specialist node**
- **Found during:** Task 1 (creating specialist-node.tsx)
- **Issue:** Plan requires shadcn `Tabs`, `TabsList`, `TabsTrigger`, `TabsContent` but `src/components/ui/tabs.tsx` did not exist yet
- **Fix:** Ran `npx shadcn@latest add tabs --yes` to generate tabs.tsx; @radix-ui/react-tabs was already installed via radix-ui meta-package
- **Files modified:** src/components/ui/tabs.tsx (created)
- **Verification:** `npx tsc --noEmit` passes with zero errors
- **Committed in:** 76e4cf2 (Task 1 commit)

---

**Total deviations:** 1 auto-fixed (Rule 1 — missing shadcn component generated before use)
**Impact on plan:** Expected setup step, not scope creep. Tabs component is standard project infrastructure.

## Issues Encountered
None — TypeScript passed on first check after the double-cast fix for NodeProps.data.

## User Setup Required
None - no external service configuration required. To test: add a specialist node to the canvas store via browser console:
```js
useCanvasStore.getState().addNode({ id: '1', type: 'specialist', position: { x: 100, y: 100 }, data: { pluginId: null, pluginName: null, pluginColor: '#8b5cf6', pluginIcon: 'megaphone', skills: [], selectedSkill: null, selectedModel: null, status: 'idle' } })
```

## Next Phase Readiness
- Specialist node is fully registered and renderable on the canvas
- Plan 05 (drag-from-sidebar) can now create specialist nodes with SpecialistNodeData — the type interface is defined
- Plan 06 (workflow persistence) serializes/deserializes nodes including SpecialistNodeData fields — all fields defined
- Phase 3 agent runner reads pluginId, selectedSkill, selectedModel from SpecialistNodeData to dispatch agent executions
- Status dot is wired to `data.status` — Phase 3 just needs to call `updateNodeData(id, { status: 'running' })` to activate

## Self-Check: PASSED

- FOUND: src/components/canvas/nodes/specialist-node.tsx
- FOUND: src/components/ui/tabs.tsx
- FOUND: .planning/phases/02-canvas-plugin-system/02-04-SUMMARY.md
- FOUND: commit 76e4cf2 (Task 1)
- FOUND: commit ba8bd57 (Task 2)

---
*Phase: 02-canvas-plugin-system*
*Completed: 2026-02-27*
