---
phase: 10-visual-logic-md-editor
plan: 01
subsystem: ui
tags: [react, tailwind, shadcn, logic-md, zustand, specialist-node]

# Dependency graph
requires:
  - phase: 08-plugin-sdk-and-middleware-engine-core
    provides: "@logic-md/core package with LogicSpec, ReasoningStrategy, Reasoning types"
  - phase: 09-contract-validation-quality-gates-circuit-breaker
    provides: "LogicMiddleware, quality gates, contract validation — the runtime that consumes logicConfig"

provides:
  - "Logic tab section inside node advanced settings dialog (non-connector nodes only)"
  - "StrategySelector dropdown with 6 strategies and description tooltips"
  - "LogicTab component with 4 sub-tabs: Strategy (functional), Contracts/Gates/Raw YAML (placeholders)"
  - "logicConfig persisted to canvas store via updateNodeData on Save"
  - "types.ts with STRATEGIES constant and LogicEditorProps shared type"

affects: [10-02-plan, 10-03-plan, specialist-node, advanced-settings-dialog]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Logic editor components in src/components/canvas/nodes/logic-editor/ subdirectory"
    - "LogicConfig persisted alongside other node data in canvas store via updateNodeData"
    - "Connector nodes excluded from Logic section via isConnectorNode guard"

key-files:
  created:
    - src/components/canvas/nodes/logic-editor/types.ts
    - src/components/canvas/nodes/logic-editor/strategy-selector.tsx
    - src/components/canvas/nodes/logic-editor/logic-tab.tsx
  modified:
    - src/components/canvas/nodes/advanced-settings-dialog.tsx

key-decisions:
  - "Logic section is a plain section within the existing scroll dialog — NOT a separate dialog tab or route"
  - "Connector nodes (isConnectorNode) are excluded from Logic Configuration section — pass-through, no reasoning"
  - "logicConfig persists only when non-null to avoid clobbering undefined state for nodes that never set it"
  - "StrategySelector preserves all existing Reasoning fields when strategy changes (spread + override pattern)"

patterns-established:
  - "LogicEditorProps type in types.ts is the shared interface for all logic editor sub-components"
  - "STRATEGIES constant provides single source of truth for strategy metadata (value, label, description)"

requirements-completed: [VE-01, VE-02]

# Metrics
duration: 3min
completed: 2026-04-03
---

# Phase 10 Plan 01: Visual Logic MD Editor — Logic Tab and Strategy Selector Summary

**Logic Configuration section added to node advanced settings dialog with a 6-strategy dropdown (cot/react/tot/got/plan-execute/custom) wired to canvas store via LogicSpec**

## Performance

- **Duration:** 3 min
- **Started:** 2026-04-03T09:36:44Z
- **Completed:** 2026-04-03T09:40:00Z
- **Tasks:** 2
- **Files modified:** 4

## Accomplishments
- Created `logic-editor/types.ts` with typed STRATEGIES constant (6 strategies, labels, descriptions) and shared LogicEditorProps type
- Created `logic-editor/strategy-selector.tsx` with Select dropdown, per-item Tooltip descriptions (side="right"), and optional max_iterations/temperature inputs
- Created `logic-editor/logic-tab.tsx` with Tabs container (Strategy active, 3 placeholder sub-tabs) wired to StrategySelector
- Integrated LogicTab into `advanced-settings-dialog.tsx` with new initialLogicConfig prop, state sync on open, and persistence via updateNodeData on Save

## Task Commits

Each task was committed atomically:

1. **Task 1: Logic editor types, STRATEGIES constant, and StrategySelector component** - `1266d59` (feat)
2. **Task 2: LogicTab component and integration into advanced settings dialog** - `79f8032` (feat)

**Plan metadata:** (docs commit follows)

## Files Created/Modified
- `src/components/canvas/nodes/logic-editor/types.ts` - STRATEGIES const and LogicEditorProps type
- `src/components/canvas/nodes/logic-editor/strategy-selector.tsx` - Strategy dropdown with Tooltip descriptions and reasoning parameter inputs
- `src/components/canvas/nodes/logic-editor/logic-tab.tsx` - 4-sub-tab Logic editor root component
- `src/components/canvas/nodes/advanced-settings-dialog.tsx` - Added Logic Configuration section, initialLogicConfig prop, logicConfig state, Save persistence

## Decisions Made
- Logic section is a plain scroll section (not a dialog tab) — consistent with Knowledge Base and Connector Config sections
- Connector nodes excluded via existing `isConnectorNode` guard — same pattern used for LLM params and custom skills
- `logicConfig` persists only when non-null — avoids overwriting undefined for nodes that never opened the Logic section
- StrategySelector uses spread-then-override (`{ ...reasoning, strategy: value }`) to preserve max_iterations and temperature

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None — pre-existing TypeScript errors in `src/__tests__/` (missing jest type definitions) were present before this plan and are out of scope.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- Logic tab with Strategy sub-tab is fully functional and persists to canvas store
- Plan 02 can implement Contracts and Gates sub-tabs (currently placeholders)
- Plan 03 can implement Raw YAML view with live validation
- All 6 strategy types from @logic-md/core are exposed with descriptions

## Self-Check: PASSED

All files confirmed present on disk. Both task commits (1266d59, 79f8032) verified in git log.

---
*Phase: 10-visual-logic-md-editor*
*Completed: 2026-04-03*
