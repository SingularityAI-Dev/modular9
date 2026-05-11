---
phase: 28-canvas-integration-settings-ui
plan: "04"
name: KB node config panel (selector + topK + threshold + queryOverride)
subsystem: canvas-nodes
tags: [knowledge-base, canvas, config-panel, ssot, empty-state]
one_liner: "KB node config panel with KB selector + topK + threshold + queryOverride wired via NodeToolbar; KB defaults SSOT in constants.ts; D-11 no-results empty state"
completed: "2026-05-11T10:50:22Z"
duration_minutes: 25
tasks_completed: 3
tasks_total: 3
files_created: 3
files_modified: 1

dependency_graph:
  requires:
    - "28-01 (KnowledgeBaseNode + KBRetrievalConfig with queryOverride)"
    - "Phase 27 GET /api/knowledge-bases endpoint"
  provides:
    - "KnowledgeBaseConfigPanel — config panel component for KB canvas node"
    - "DEFAULT_KB_TOP_K + DEFAULT_KB_SIMILARITY_THRESHOLD — SSOT constants"
    - "KbNoResultsEmptyState — D-11 fourth empty state component"
  affects:
    - "src/components/canvas/nodes/knowledge-base-node.tsx — NodeToolbar + constants import"

tech_stack:
  added: []
  patterns:
    - "SSOT constants file (mirrors default-model.ts pattern per CLAUDE.md)"
    - "NodeToolbar conditional render on React Flow node selection"
    - "useEffect + fetch pattern for async KB list load with cancellation token"
    - "useCallback for stable writeConfig with kbConfig patch merge"

key_files:
  created:
    - src/lib/knowledge-base/constants.ts
    - src/components/canvas/nodes/knowledge-base-config-panel.tsx
    - src/components/canvas/nodes/knowledge-base-no-results-empty-state.tsx
  modified:
    - src/components/canvas/nodes/knowledge-base-node.tsx

decisions:
  - "D-04 implemented: KB panel fields = KB Select + topK + threshold + queryOverride; contextPosition hidden and hardcoded to 'before'"
  - "D-05 implemented: empty queryOverride is OMITTED from persisted kbConfig (not stored as empty string) — guarded by rawOverride.trim().length > 0 check; D-06 worker fallback to nodeInput engages"
  - "D-11 implemented (no-results slice): KbNoResultsEmptyState with SearchX icon, 'No matching content' heading, threshold helper text — 4th and final empty state across the phase"
  - "SSOT: constants.ts is the new single source of truth for DEFAULT_KB_TOP_K=5 and DEFAULT_KB_SIMILARITY_THRESHOLD=0.7; knowledge-base-node.tsx no longer has hardcoded ?? 5 / ?? 0.7 literals"
---

# Phase 28 Plan 04: KB Node Config Panel Summary

KB node config panel with KB selector + topK + threshold + queryOverride, wired via NodeToolbar; KB defaults SSOT in `constants.ts`; D-11 no-results empty state completes the 4-empty-state set.

## Tasks Completed

| Task | Name | Commit | Key Files |
|------|------|--------|-----------|
| 28-04-T1 | KB defaults constants file + no-results empty state | ef447f4 | `src/lib/knowledge-base/constants.ts`, `knowledge-base-no-results-empty-state.tsx` |
| 28-04-T2 | KnowledgeBaseConfigPanel client component (D-04, D-05) | 36e326f | `src/components/canvas/nodes/knowledge-base-config-panel.tsx` |
| 28-04-T3 | Wire panel into KnowledgeBaseNode via NodeToolbar | 739dc41 | `src/components/canvas/nodes/knowledge-base-node.tsx` |

## Implementation Notes

### Constants SSOT (a)
`src/lib/knowledge-base/constants.ts` is the single source of truth for KB default values — same discipline as `src/lib/execution/default-model.ts` per CLAUDE.md. `DEFAULT_KB_TOP_K = 5` and `DEFAULT_KB_SIMILARITY_THRESHOLD = 0.7` are imported everywhere; no literals in component or node files.

### contextPosition hidden (b)
`contextPosition` is hardcoded to `'before'` inside `writeConfig()` in the config panel and is never rendered as a UI field per D-04. The rationale (it's plumbing, not a primary knob) is preserved for future reviewers.

### Empty queryOverride omitted (c)
When `queryOverride` is empty after `.trim()`, the field is omitted entirely from the persisted `kbConfig` object (not stored as `""`). This means `kbConfig.queryOverride` is `undefined` on the node data, which causes the D-06 worker branch (`kbConfig.queryOverride?.trim() || nodeInput || ''`) to fall back to `nodeInput`. This is the canonical D-05 behavior.

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

None — all fields are wired to live data sources:
- KB selector populates from `GET /api/knowledge-bases` (Phase 27 endpoint)
- topK and threshold read/write to `node.data.kbConfig` via Zustand `updateNodeData`
- queryOverride writes to `kbConfig.queryOverride` (empty → omitted per D-05)

## Threat Flags

None — all threat mitigations from the plan's STRIDE register are implemented:
- T-28-04-01: React JSX auto-escapes KB option names; no `dangerouslySetInnerHTML`
- T-28-04-02: `queryOverride` never rendered as HTML; stored only in node data
- T-28-04-05: topK clamped 1..50, threshold clamped 0..1, queryOverride `maxLength=500`

## Self-Check: PASSED

Files created/exist:
- FOUND: src/lib/knowledge-base/constants.ts
- FOUND: src/components/canvas/nodes/knowledge-base-config-panel.tsx
- FOUND: src/components/canvas/nodes/knowledge-base-no-results-empty-state.tsx

Commits exist:
- ef447f4 feat(28-04): KB defaults constants file + no-results empty state component
- 36e326f feat(28-04): KnowledgeBaseConfigPanel client component (D-04, D-05)
- 739dc41 feat(28-04): wire KnowledgeBaseConfigPanel into KB node via NodeToolbar

TypeScript: `npx tsc --noEmit` — no errors in plan files (pre-existing test file errors in `src/__tests__/` are out of scope)
Lint: `npm run lint` — no errors in plan files
