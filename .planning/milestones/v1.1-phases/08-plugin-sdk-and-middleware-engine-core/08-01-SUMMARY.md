---
phase: 08-plugin-sdk-and-middleware-engine-core
plan: 01
subsystem: plugin
tags: [logic-md, plugin-system, registry, zod, typescript, workspace]

# Dependency graph
requires:
  - phase: 02-canvas-plugin-system
    provides: PluginManifest type and registry pattern used here
provides:
  - "@logic-md/core npm workspace link — importable from all Modular9 source files"
  - "PluginManifest.logic (optional string) and PluginManifest.logicSpec (optional LogicSpec) fields"
  - "loadPluginLogicSpec(pluginId) exported function in registry.ts"
  - "Inline LOGIC.md loading in both loadNewFormatPlugin and loadLegacyPlugin"
  - "SpecialistNodeData.logicConfig (optional LogicSpec) field for per-node overrides"
affects:
  - 08-02-middleware-engine
  - 10-visual-logic-editor
  - specialist-node
  - registry

# Tech tracking
tech-stack:
  added:
    - "@logic-md/core (file: workspace link from /development/logic-md/packages/core)"
  patterns:
    - "LOGIC.md loading follows the same read-file/parse/attach pattern as skill loading"
    - "Graceful skip: parse failures log a warning and leave logicSpec undefined, never crash plugin load"
    - "z.any() for logicSpec field — LogicSpec is validated by @logic-md/core's own parser, not Zod"

key-files:
  created: []
  modified:
    - package.json
    - src/types/plugin.ts
    - src/lib/plugins/registry.ts
    - src/components/canvas/nodes/specialist-node.tsx

key-decisions:
  - "Used z.any() for logicSpec in PluginManifestSchema — @logic-md/core validates its own types internally"
  - "Inline LOGIC.md loading in both plugin loaders (not deferred) — logicSpec available at loadPlugins() return time"
  - "loadPluginLogicSpec() exported for ad-hoc per-plugin loading by middleware without re-loading the full manifest"

patterns-established:
  - "LOGIC.md loading pattern: fileExists check → readFile → parse() → attach to manifest on .ok, warn and skip on !.ok"

requirements-completed: [SDK-01, SDK-02, SDK-03, SDK-04]

# Metrics
duration: 7min
completed: 2026-04-02
---

# Phase 8 Plan 01: Plugin SDK and Middleware Engine Core Summary

**@logic-md/core workspace-linked with PluginManifest logic field, registry LOGIC.md loader, and SpecialistNodeData logicConfig — full type and loading foundation for Logic-MD middleware**

## Performance

- **Duration:** 7 min
- **Started:** 2026-04-02T19:48:00Z
- **Completed:** 2026-04-02T19:55:31Z
- **Tasks:** 2
- **Files modified:** 4

## Accomplishments
- Added @logic-md/core as a file-based npm workspace dependency — importable from all Modular9 source files
- Extended PluginManifestSchema with optional `logic` (path string) and `logicSpec` (parsed LogicSpec) fields without breaking any existing plugin
- Added LOGIC.md loading inline in both new-format and legacy plugin loaders — logicSpec populated at load time when declared
- Exported `loadPluginLogicSpec()` standalone function for ad-hoc LOGIC.md loading by middleware
- Added `logicConfig?: LogicSpec` to `SpecialistNodeData` interface for per-node override storage (visual editor / middleware use)

## Task Commits

Each task was committed atomically:

1. **Task 1: Workspace link and plugin manifest schema extension** - `892530c` (feat)
2. **Task 2: Registry LOGIC.md loader and backward compatibility** - `18a4404` (feat)

**Plan metadata:** (docs commit pending)

## Files Created/Modified
- `package.json` - Added workspaces field and @logic-md/core file dependency
- `src/types/plugin.ts` - Added optional logic and logicSpec fields to PluginManifestSchema
- `src/lib/plugins/registry.ts` - Imported parse/LogicSpec from @logic-md/core, added loadPluginLogicSpec(), added inline LOGIC.md loading in both loaders
- `src/components/canvas/nodes/specialist-node.tsx` - Added LogicSpec import and logicConfig field to SpecialistNodeData

## Decisions Made
- Used `z.any()` for `logicSpec` in `PluginManifestSchema` because LogicSpec is validated by @logic-md/core's own parser, not Zod. This avoids duplicating schema logic and keeps the Zod schema as a thin wrapper.
- Inline loading in both plugin loaders (not deferred) so that `logicSpec` is immediately available when `loadPlugins()` returns — middleware (Plan 02) can read it without a second async call.
- Exported `loadPluginLogicSpec()` as a standalone function for cases where middleware needs LOGIC.md for a single plugin without re-loading the full registry.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Foundation complete: @logic-md/core importable, type system extended, registry loads LOGIC.md
- Plan 02 (Middleware Engine) can now import `parse`, `compileStep`, `compileWorkflow` from @logic-md/core
- Plan 02 can read `logicSpec` from plugin manifests at execution time
- Phase 10 (Visual Logic Editor) can write `logicConfig` to SpecialistNodeData via the existing node store

---
*Phase: 08-plugin-sdk-and-middleware-engine-core*
*Completed: 2026-04-02*

## Self-Check: PASSED

- FOUND: package.json
- FOUND: src/types/plugin.ts
- FOUND: src/lib/plugins/registry.ts
- FOUND: src/components/canvas/nodes/specialist-node.tsx
- FOUND: 08-01-SUMMARY.md
- FOUND: commit 892530c (Task 1)
- FOUND: commit 18a4404 (Task 2)
- Build: Compiled successfully
