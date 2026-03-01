---
phase: 04-ai-look-ahead-system
plan: 03
subsystem: execution-monitor
tags: [look-ahead-filter, execution-monitor, edge-filter-card, sse, timeline, react]
dependency_graph:
  requires:
    - 04-01 (edge:filter:complete SSE event type, EdgeFilterLog interface)
    - 03-05 (ExecutionMonitor, ExecutionCard, useExecutionStream)
  provides:
    - EdgeFilterCard component with side-by-side diff view and cache badge
    - timelineOrder interleaved rendering in ExecutionMonitor
    - lookAheadTokens tracking in useExecutionStream
    - Combined node + filter token cost display in monitor header
  affects:
    - 04-04 (canvas edge UI will coexist with monitor edge filter cards)
tech_stack:
  added: []
  patterns:
    - timelineOrder array for insertion-order interleaved node+edge rendering
    - Map-based data lookup (nodeLogs, edgeFilterLogs) for O(1) access
    - Indigo/purple accent color system for edge filter visual distinction
    - Side-by-side diff panels with red/green tinted backgrounds
    - Backward-compatible nodeLogsArray preserved for consumer compatibility
key_files:
  created:
    - src/components/canvas/edges/edge-filter-card.tsx
  modified:
    - src/hooks/use-execution-stream.ts
    - src/components/canvas/execution-monitor.tsx
decisions:
  - "timelineOrder as ordered array of { type, id } references — Maps hold actual data; avoids stale closures from direct object references in timeline items"
  - "EdgeFilterCard default collapsed state — header-only view avoids visual noise for large graphs with many filter edges"
  - "Filter token cost uses same gpt-4o-mini pricing as node cost display — consistent mental model for users"
  - "Combined token display branches on filterTotalCount > 0 — workflows without filters show same header as before (zero regression)"
metrics:
  duration: 3 minutes
  completed: 2026-03-01
  tasks_completed: 2
  files_modified: 3
---

# Phase 4 Plan 03: Look-Ahead Filter Monitor Visibility Summary

**One-liner:** Edge filter timeline cards with side-by-side diff view, cache badge, and interleaved monitor rendering driven by timelineOrder Map references.

## What Was Built

### Task 1: Extend useExecutionStream for Edge Filter Events (commit: a826d84)

Extended `src/hooks/use-execution-stream.ts`:

- **`EdgeFilterLogEntry` interface**: Typed shape for edge filter data stored in the hook (mirrors `EdgeFilterLog` from `execution.ts` but adds `type: 'edge'` discriminator).
- **`TimelineItem` union type**: `{ type: 'node'; nodeId: string } | { type: 'edge'; edgeId: string }` — lightweight reference type that avoids storing duplicate data in timeline.
- **`ExecutionStreamState` extended**: Added `edgeFilterLogs: Map<string, EdgeFilterLogEntry>`, `timelineOrder: TimelineItem[]`, and `lookAheadTokens: { prompt: number; completion: number }`.
- **`INITIAL_STATE` updated**: All three new fields initialized (empty Map, empty array, zero tokens).
- **`node:start` handler updated**: Now also appends `{ type: 'node', nodeId }` to `timelineOrder` on each new node event.
- **`edge:filter:complete` handler (NEW)**: Parses SSE event, stores in `edgeFilterLogs` Map keyed by `edgeId`, appends `{ type: 'edge', edgeId }` to `timelineOrder`, accumulates `lookAheadTokens`.
- **`nodeLogsArray` preserved**: Backward compat — existing consumers that only use node logs are unaffected.

### Task 2: Create EdgeFilterCard and Integrate Monitor Timeline (commit: 2ea5fe8)

Created `src/components/canvas/edges/edge-filter-card.tsx` (179 lines):

- **Header row**: Filter/funnel icon (indigo-400) + "Filter: {sourceShort} → {targetShort}" label, "Cached" indigo pill badge on `fromCache === true`, token count, estimated cost.
- **Side-by-side diff view (collapsible)**: Left panel "Raw Input" with red-tinted background (`bg-red-500/5`, `border-red-500/10`), right panel "Filtered Output" with green-tinted background (`bg-green-500/5`, `border-green-500/10`). Both in monospace with 500-char truncation.
- **Cache hit pricing**: `estimateFilterCost()` returns `'$0.00'` when `fromCache === true`; otherwise uses gpt-4o-mini pricing.
- **Accent styling**: `border-l-2 border-l-indigo-500`, `bg-indigo-500/5`, `border-indigo-500/30` — visually distinct from node cards.
- **Token breakdown**: Prompt/Completion/Total row with cache-served note when applicable.
- **Default collapsed**: Only header visible until clicked; reduces visual noise for multi-edge graphs.

Updated `src/components/canvas/execution-monitor.tsx`:

- **Import EdgeFilterCard** from `./edges/edge-filter-card`.
- **Destructure new hook fields**: `nodeLogs`, `edgeFilterLogs`, `timelineOrder`, `lookAheadTokens` alongside existing fields.
- **Timeline rendering replaced**: `nodeLogsArray.map(...)` → `timelineOrder.map(item => ...)` with type-based branching. Node items look up data from `nodeLogs` Map; edge items look up from `edgeFilterLogs` Map.
- **Combined header token display**: When `filterTotalCount > 0`, shows `"{N} node + {M} filter = {total} tokens (~$X node, ~$Y filter)"`. When no filter events, shows original `"Total: {N} tokens (~$X)"` — zero visual regression for Phase 3 workflows.

## Deviations from Plan

None — plan executed exactly as written.

## Self-Check

Files created:
- `src/components/canvas/edges/edge-filter-card.tsx` — exists (179 lines, >50 min)

Files modified:
- `src/hooks/use-execution-stream.ts` — edge:filter:complete listener, timelineOrder, lookAheadTokens present
- `src/components/canvas/execution-monitor.tsx` — EdgeFilterCard import and usage present

TypeScript: `npx tsc --noEmit` exits with code 0 — no errors.

Key link verification:
- `use-execution-stream.ts` → `execution.ts` via `Extract<ExecutionEvent, { event: 'edge:filter:complete' }>` ✓
- `execution-monitor.tsx` → `edge-filter-card.tsx` via `EdgeFilterCard` import ✓
- `execution-monitor.tsx` → `use-execution-stream.ts` via `timelineOrder` consumption ✓

Commits:
- a826d84: feat(04-03): extend useExecutionStream for edge filter events and timeline ordering
- 2ea5fe8: feat(04-03): create EdgeFilterCard and integrate into execution monitor timeline

## Self-Check: PASSED
