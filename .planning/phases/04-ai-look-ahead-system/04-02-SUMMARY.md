---
phase: 04-ai-look-ahead-system
plan: 02
subsystem: canvas-edges
tags: [look-ahead-filter, react-flow, custom-edge, popover, canvas-store]
dependency_graph:
  requires:
    - 04-01 (LookAheadEdgeData interface from look-ahead-filter.ts)
    - 02-04 (double-cast pattern for React Flow data types)
    - 02-05 (canvas-shell.tsx module-scope nodeTypes pattern)
  provides:
    - LookAheadEdge custom React Flow edge with midpoint funnel icon
    - EdgeFilterPopover component for inline filter instruction editing
    - updateEdgeData action in canvas store
    - edgeTypes registered at module scope in canvas-shell.tsx
    - Default LookAheadEdgeData on all new edges from onConnect
  affects:
    - 04-03 (monitor UI consuming edge:filter:complete events — already complete)
    - canvas workflow save (edge.data with filterInstruction/filterEnabled persists in JSONB)
tech_stack:
  added: []
  patterns:
    - data as unknown as LookAheadEdgeData double-cast for React Flow EdgeProps.data
    - Module-scope edgeTypes object (same pattern as nodeTypes — prevents re-mount)
    - EdgeLabelRenderer with absolute pointer-events-all nodrag nopan for midpoint overlay
    - useCanvasStore.getState() for write-only store access in edge event handlers
    - Auto-enable pattern: typing non-empty instruction auto-sets filterEnabled=true
    - Invisible wide stroke (strokeWidth=20) for larger edge click target
    - newEdge typed as Edge to satisfy addEdge TypeScript overload
key_files:
  created:
    - src/components/canvas/edges/look-ahead-edge.tsx
    - src/components/canvas/edges/edge-filter-popover.tsx
  modified:
    - src/lib/canvas/store.ts
    - src/components/canvas/canvas-shell.tsx
decisions:
  - "Invisible wide stroke (strokeWidth=20, transparent) overlays edge path for larger click target — clicking anywhere on the edge opens the popover"
  - "Funnel icon only shown when filterEnabled=true AND filterInstruction is non-null — clean edges with no active filter show no visual indicator"
  - "Auto-enable on typing: first keystroke in textarea auto-sets filterEnabled=true — zero extra clicks for the common flow"
  - "newEdge typed as Edge to resolve addEdge TS overload — spread of Connection + extra fields inferred too narrowly without explicit type annotation"
  - "PopoverAnchor uses zero-size span (pointer-events-none absolute size-0) — popover positioning driven by EdgeLabelRenderer div, not a separate trigger element"
metrics:
  duration: 2 minutes
  completed: 2026-03-01
  tasks_completed: 2
  files_modified: 4
---

# Phase 4 Plan 02: Canvas Edge Filter UI Summary

**One-liner:** Custom React Flow edge with midpoint funnel icon badge, click-to-edit popover, auto-enable on typing, and per-edge filter config persisted in edge.data via updateEdgeData store action.

## What Was Built

### Task 1: Create custom LookAheadEdge component and filter popover (commit: c88ec65)

Created `src/components/canvas/edges/edge-filter-popover.tsx`:

- Popover component wrapping shadcn `Popover`/`PopoverContent` + `Switch` (both already installed).
- Textarea for natural language filter instruction with placeholder "e.g., Extract only email addresses and names".
- Switch toggle for enable/disable, right-aligned with "Filter enabled" label.
- Auto-enable: when user types a non-empty instruction and `filterEnabled` is false, automatically sets `filterEnabled: true` — one action for the common flow: click edge, type, done.
- Uses `useCanvasStore.getState().updateEdgeData()` for write-only store access (no re-render subscription needed).
- Compact (max-w-sm), dark theme compatible. Uses `onOpenAutoFocus` prevention to avoid stealing textarea focus.

Created `src/components/canvas/edges/look-ahead-edge.tsx`:

- Custom React Flow edge using `getSmoothStepPath`, `BaseEdge`, and `EdgeLabelRenderer`.
- Invisible wide stroke (`strokeWidth=20`, transparent) overlays the visible path for a larger click target.
- Funnel icon badge (20px circle, `bg-indigo-500/20` with `hover:bg-indigo-500/40`) rendered via `EdgeLabelRenderer` only when `filterEnabled && filterInstruction` — edges without active filters show no visual indicator (per locked decision).
- `EdgeLabelRenderer` div uses required classes: `absolute pointer-events-all nodrag nopan` with `transform: translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`.
- `data` cast via `data as unknown as LookAheadEdgeData` double-cast pattern (same as SpecialistNode — React Flow types data as `Record<string,unknown>`).
- Local `useState` for popover open/close state.

### Task 2: Register edgeTypes in canvas shell and add updateEdgeData to store (commit: 6365d7b)

Updated `src/lib/canvas/store.ts`:

- Added `updateEdgeData: (id: string, data: Partial<Record<string, unknown>>) => void` to `CanvasStore` interface.
- Implemented `updateEdgeData` action — merges partial data into existing `edge.data`, marks workflow dirty (same pattern as `updateNodeData`).
- Updated `onConnect` to construct a full `Edge` object with `type: 'lookahead'` and default `data: { filterInstruction: null, filterEnabled: false }` before passing to `addEdge`.
- Used explicit `const newEdge: Edge = { ...connection, ... }` type annotation to resolve TypeScript overload conflict with `addEdge` (inferred literal type for spread was too narrow).

Updated `src/components/canvas/canvas-shell.tsx`:

- Imported `LookAheadEdge` from `./edges/look-ahead-edge`.
- Added `const edgeTypes = { lookahead: LookAheadEdge }` at module scope (right after `nodeTypes` — same Pitfall 2 pattern).
- Updated comment to reference both `nodeTypes` and `edgeTypes`.
- Added `edgeTypes={edgeTypes}` prop to `<ReactFlow>`.
- Changed `defaultEdgeOptions={{ type: 'smoothstep', animated: false }}` to `{ type: 'lookahead', animated: false }`.

## Deviations from Plan

**1. [Rule 1 - Bug] TypeScript overload conflict on addEdge call**
- **Found during:** Task 2
- **Issue:** `const newEdge = { ...connection, id: ..., type: 'lookahead', data: ... }` was inferred as a narrowly typed object whose `type` field (`'lookahead'` literal) was incompatible with `Edge[]` from `get().edges` when passed to `addEdge`. TypeScript error TS2345.
- **Fix:** Added explicit `const newEdge: Edge = { ...connection, ... }` type annotation. Widens the type to `Edge`, satisfies `addEdge` overload.
- **Files modified:** `src/lib/canvas/store.ts`
- **Commit:** 6365d7b

## Self-Check

Files created:
- `src/components/canvas/edges/look-ahead-edge.tsx` — exists
- `src/components/canvas/edges/edge-filter-popover.tsx` — exists
- `.planning/phases/04-ai-look-ahead-system/04-02-SUMMARY.md` — this file

Files modified:
- `src/lib/canvas/store.ts` — updateEdgeData present, onConnect creates edges with default LookAheadEdgeData
- `src/components/canvas/canvas-shell.tsx` — edgeTypes at module scope, edgeTypes prop passed to ReactFlow, defaultEdgeOptions type: 'lookahead'

TypeScript: compiles cleanly (npx tsc --noEmit — no errors)

Key patterns verified:
- `LookAheadEdge` export in look-ahead-edge.tsx
- `EdgeFilterPopover` export in edge-filter-popover.tsx
- `updateEdgeData` in CanvasStore interface and implementation
- `edgeTypes = { lookahead: LookAheadEdge }` at module scope
- `filterInstruction: null, filterEnabled: false` default in onConnect

Commits:
- c88ec65: feat(04-02): create LookAheadEdge and EdgeFilterPopover components
- 6365d7b: feat(04-02): register edgeTypes in canvas shell and add updateEdgeData to store
