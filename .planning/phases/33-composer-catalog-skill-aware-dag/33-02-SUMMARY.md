---
phase: 33-composer-catalog-skill-aware-dag
plan: "02"
subsystem: composer-client
tags: [composer, active-custom-skills, refinement-mode, sanitization]
dependency_graph:
  requires: []
  provides: [COMP-CAT-02, COMP-CAT-04]
  affects:
    - src/components/canvas/agent-chat-input.tsx
tech_stack:
  added: []
  patterns: [safe-array-cast, default-then-spread]
key_files:
  created: []
  modified:
    - src/components/canvas/agent-chat-input.tsx
decisions:
  - "Safe cast pattern (Array.isArray guard) used for activeCustomSkills in compressedNodes() to handle undefined/null data from pre-existing nodes"
  - "activeCustomSkills: [] placed before ...node.data spread in specialist sanitization to honor D-03 ordering invariant (LLM values win)"
metrics:
  duration_minutes: 5
  completed_date: "2026-05-05"
  tasks_completed: 1
  tasks_total: 1
  files_modified: 1
---

# Phase 33 Plan 02: Client-Side activeCustomSkills Preservation Summary

**One-liner:** Two-line surgical patch wires `activeCustomSkills` through `compressedNodes()` and specialist sanitization defaults so refinement-mode payloads carry existing skill stacks and LLM-omitted values default safely to `[]`.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Preserve activeCustomSkills through compressedNodes() and sanitization defaults | 7286423 | src/components/canvas/agent-chat-input.tsx |

## What Was Done

### Edit 1 — `compressedNodes()` (line 53)

Added `activeCustomSkills` to the data object returned per node:

```typescript
activeCustomSkills: (Array.isArray(d.activeCustomSkills) ? d.activeCustomSkills : []) as string[],
```

Placed after `selectedSkill` and before the `connectorConfig` spread. The `Array.isArray` guard handles pre-existing canvas nodes that predate Phase 33 (they have no `activeCustomSkills` on `n.data`).

### Edit 2 — Specialist sanitization defaults (line 117)

Added `activeCustomSkills: []` between `selectedModel: null` and `status: 'idle'`:

```typescript
selectedModel: null,
activeCustomSkills: [],      // ← inserted here
status: 'idle',
customPayload: null,
advancedSettings: DEFAULT_ADVANCED_SETTINGS,
...node.data                 // LAST — LLM-supplied values win
```

The `...node.data` spread remains the final entry, satisfying D-03's ordering invariant.

## Spread Order Verification (regression-critical)

```
                selectedModel: null,
                activeCustomSkills: [],
                status: 'idle',
                customPayload: null,
                advancedSettings: DEFAULT_ADVANCED_SETTINGS,
                ...node.data
```

`...node.data` is the last property. If the LLM returns `activeCustomSkills: ['design-md-stripe']`, it overrides the default `[]`.

## Diff Summary

```
 src/components/canvas/agent-chat-input.tsx | 2 ++
 1 file changed, 2 insertions(+)
```

Exactly two lines added, zero lines deleted. No new imports, no new hooks, no new state, no changes to `compressedEdges`, `handleSubmit`, error handling, auto-submit effect, or response bubble JSX. `src/actions/agent.ts` was not touched.

## Verification Output

```
grep -n "activeCustomSkills" src/components/canvas/agent-chat-input.tsx
53:          activeCustomSkills: (Array.isArray(d.activeCustomSkills) ? d.activeCustomSkills : []) as string[],
117:                activeCustomSkills: [],
```

Two hits — exactly one in `compressedNodes()` (line 53) and one in the specialist sanitization branch (line 117).

`pnpm tsc --noEmit` — zero errors in `agent-chat-input.tsx` (pre-existing test infrastructure errors in `src/__tests__/` for missing `@types/jest` are unrelated to this plan).

## Notes on Runtime Verification

Behavioral verification (does refinement actually preserve a skill stack? does the sanitizer's default engage when the LLM omits `activeCustomSkills`?) is Plan 03's responsibility. This plan's scope is the structural wiring only.

## Deviations from Plan

None — plan executed exactly as written. Two surgical insertions matching the exact line targets specified in D-03 and D-05.

## Known Stubs

None. Both changes are data-flow wiring, not UI placeholders.

## Threat Flags

None. No new network endpoints, auth paths, file access patterns, or schema changes introduced.

## Self-Check: PASSED

- [x] `src/components/canvas/agent-chat-input.tsx` exists and contains both `activeCustomSkills` insertions
- [x] Commit `7286423` exists: `feat(33-02): preserve activeCustomSkills through compressedNodes() and sanitization defaults`
- [x] `src/actions/agent.ts` was not modified
- [x] `...node.data` remains the last entry in the specialist data block
- [x] TypeScript: zero errors in modified file
