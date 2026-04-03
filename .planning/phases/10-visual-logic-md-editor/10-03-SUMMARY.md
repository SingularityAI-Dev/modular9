---
phase: 10-visual-logic-md-editor
plan: "03"
subsystem: ui
tags: [yaml, react, logic-editor, import-export, validation, next.js]

# Dependency graph
requires:
  - phase: 10-visual-logic-md-editor/10-02
    provides: ContractEditor, QualityGateBuilder, sub-tab structure in LogicTab
  - phase: 10-visual-logic-md-editor/10-01
    provides: StrategySelector, LogicTab shell, types, @logic-md/core integration

provides:
  - RawYamlTab: monospace YAML editor with client-side validation and error display
  - ImportExportBar: file import (FileReader) and client-side download (Blob URL) for LOGIC.md files
  - Fully wired Logic tab with all four sub-tabs synchronized

affects: [phase 11, middleware-execution, specialist-node]

# Tech tracking
tech-stack:
  added: [yaml npm package (client-safe YAML serialization/deserialization)]
  patterns:
    - externalUpdateRef guard pattern for distinguishing external vs user-driven textarea changes
    - Client-side YAML frontmatter extraction (--- delimiters) for .md file import
    - Blob URL programmatic download pattern for client-side file export

key-files:
  created:
    - src/components/canvas/nodes/logic-editor/raw-yaml-tab.tsx
    - src/components/canvas/nodes/logic-editor/import-export.tsx
  modified:
    - src/components/canvas/nodes/logic-editor/logic-tab.tsx

key-decisions:
  - "Client-side validation in RawYamlTab uses lightweight field checks instead of @logic-md/core validate() which requires Node.js fs (server-only)"
  - "Import replaces entire logicConfig (not merge) — importing a file means 'use this config'"
  - "externalUpdateRef guards RawYamlTab against triggering onChange when config syncs from external tab changes"

patterns-established:
  - "externalUpdateRef pattern: use a ref to suppress onChange callbacks during externally-driven state sync"
  - "Blob URL download: create object URL, programmatically click anchor, immediately revoke URL"
  - "YAML frontmatter extraction: regex match --- delimiters before falling back to full-content parse"

requirements-completed: [VE-05, VE-06]

# Metrics
duration: 8min
completed: 2026-04-03
---

# Phase 10 Plan 03: Raw YAML Tab and Import/Export Summary

**YAML-based power-user view with client-side schema validation, file import from disk, and LOGIC.md export — completing all four Logic sub-tabs (Strategy, Contracts, Gates, Raw YAML)**

## Performance

- **Duration:** ~8 min
- **Started:** 2026-04-03T00:00:00Z
- **Completed:** 2026-04-03T00:08:00Z
- **Tasks:** 2
- **Files modified:** 3 (plus package.json/package-lock.json)

## Accomplishments

- RawYamlTab renders current LogicSpec as YAML in a monospace textarea, validates on blur with client-side checks (spec_version, name, reasoning.strategy, contracts arrays, quality gate entries), shows inline error list with JSON Pointer paths
- ImportExportBar reads .md/.yaml/.yml files via FileReader, extracts YAML frontmatter or raw YAML, validates required fields, and replaces the full config on successful import; Export serializes config as YAML wrapped in --- delimiters and downloads as {name}.md via Blob URL
- All four Logic sub-tabs (Strategy, Contracts, Gates, Raw YAML) are now fully wired and stay in sync through shared config state in LogicTab

## Task Commits

Each task was committed atomically:

1. **Task 1: Raw YAML tab with syntax highlighting and live schema validation** - `a3ca41e` (feat)
2. **Task 2: Import/Export bar and final Logic tab wiring** - `5225a4a` (feat)

**Plan metadata:** (docs commit follows)

## Files Created/Modified

- `src/components/canvas/nodes/logic-editor/raw-yaml-tab.tsx` - YAML textarea with client-side validation, error display, and external config sync guard
- `src/components/canvas/nodes/logic-editor/import-export.tsx` - Import (FileReader + YAML parse) and Export (Blob URL download) buttons
- `src/components/canvas/nodes/logic-editor/logic-tab.tsx` - Wired RawYamlTab into Raw YAML sub-tab, added ImportExportBar above sub-tabs, updated updateConfig to accept full LogicSpec replacements

## Decisions Made

- **Client-side YAML validation**: `validate()` from @logic-md/core uses Node.js `fs` to load schema.json and is server-only. Used a lightweight client-side check instead (spec_version, name, strategy enum, contracts shape, quality gate entry fields). Full schema validation runs server-side at execution time.
- **Import replaces, does not merge**: Importing a file means "use this config entirely" — not merging fields. This is intentional and documented in the plan.
- **externalUpdateRef guard**: When external config changes flow into RawYamlTab (from other sub-tabs), the `externalUpdateRef` is set to prevent the blur handler from re-triggering onChange on the already-updated config, avoiding infinite sync loops.

## Deviations from Plan

None - plan executed exactly as written. The simpler Textarea approach (no overlay syntax highlighting) was chosen per the plan's ALTERNATIVE note — the validation feedback is the critical feature. The yaml package was installed as a fresh dependency (Rule 3 would apply but this was planned in Task 1).

## Issues Encountered

None. Pre-existing TypeScript errors in `src/__tests__/correctness/` test files (missing jest type definitions) are out-of-scope pre-existing issues unrelated to this plan.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Phase 10 complete: all three plans (StrategySelector, ContractEditor/QualityGateBuilder, RawYamlTab/ImportExportBar) delivered
- Logic tab is fully functional: power users can edit YAML directly, import from files, export for sharing, and use structured editors
- Ready for Phase 11 (if planned) or deployment

## Self-Check: PASSED

- `src/components/canvas/nodes/logic-editor/raw-yaml-tab.tsx` — FOUND
- `src/components/canvas/nodes/logic-editor/import-export.tsx` — FOUND
- `.planning/phases/10-visual-logic-md-editor/10-03-SUMMARY.md` — FOUND
- Task 1 commit `a3ca41e` — FOUND
- Task 2 commit `5225a4a` — FOUND

---
*Phase: 10-visual-logic-md-editor*
*Completed: 2026-04-03*
