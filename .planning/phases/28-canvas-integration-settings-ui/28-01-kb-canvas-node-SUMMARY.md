---
phase: 28-canvas-integration-settings-ui
plan: "01"
name: KB canvas node + worker queryOverride patch
subsystem: canvas / knowledge-base
tags: [canvas, knowledge-base, react-flow, worker, d06]
dependency_graph:
  requires: []
  provides:
    - KnowledgeBaseNode component (src/components/canvas/nodes/knowledge-base-node.tsx)
    - knowledgeBase nodeType registered in canvas-shell
    - KBRetrievalConfig.queryOverride field (src/lib/knowledge-base/retriever.ts)
    - Worker queryOverride-aware retrieval (src/workers/execution.worker.ts)
  affects:
    - src/components/canvas/canvas-shell.tsx (nodeTypes + handleDrop + handleAddPlugin)
    - src/lib/knowledge-base/retriever.ts (interface extension)
    - src/workers/execution.worker.ts (query computation)
tech_stack:
  added: []
  patterns:
    - React Flow memo-wrapped node component (matches specialist/trigger-node pattern)
    - NodeProps without generic + data cast (matches existing specialist-node pattern)
    - Module-scope nodeTypes (React Flow re-mount prevention)
    - Early-return plugin branch in handleDrop/handleAddPlugin
key_files:
  created:
    - src/components/canvas/nodes/knowledge-base-node.tsx
  modified:
    - src/components/canvas/canvas-shell.tsx
    - src/lib/knowledge-base/retriever.ts
    - src/workers/execution.worker.ts
decisions:
  - "D-01: knowledgeBase registered as separate nodeType; handleDrop + handleAddPlugin branch on plugin.id === 'knowledge-base'"
  - "D-02: KnowledgeBaseNode uses bg-muted (neutral grey) on canvas; plugin.json #06b6d4 unchanged for sidebar"
  - "D-03: Node body shows selectedKbName / 'Pick a KB' + topK/threshold summary (Claude's Discretion)"
  - "D-06: Worker patch shipped — query = kbConfig.queryOverride?.trim() || nodeInput || ''; backwards-compatible"
metrics:
  duration_seconds: 210
  completed_date: "2026-05-11"
  tasks_completed: 3
  files_changed: 4
---

# Phase 28 Plan 01: KB Canvas Node + Worker queryOverride Patch Summary

Dedicated `KnowledgeBaseNode` React component created with neutral-grey `bg-muted` badge, Database icon, and topK/threshold/KB-name summary; registered in canvas-shell `nodeTypes` map; `handleDrop` and `handleAddPlugin` branch on `plugin.id === 'knowledge-base'` to create `type: 'knowledgeBase'` nodes; `KBRetrievalConfig` extended with `queryOverride?: string`; worker KB branch patched to honor it.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 28-01-T1 | Extend KBRetrievalConfig + patch worker KB branch (D-06) | 310fd84 | retriever.ts, execution.worker.ts |
| 28-01-T2 | Create KnowledgeBaseNode component (D-02, D-03) | bece9ce | knowledge-base-node.tsx (new) |
| 28-01-T3 | Register knowledgeBase in nodeTypes + branch handleDrop (D-01) | 0b0ba27 | canvas-shell.tsx |

## Decisions Made

- **D-01:** `handleDrop` and `handleAddPlugin` both branch early on `plugin.id === 'knowledge-base'`, creating `type: 'knowledgeBase'` nodes with `KnowledgeBaseNodeData`. All other plugins fall through to the existing specialist path unchanged.
- **D-02:** `KnowledgeBaseNode` renders with `bg-muted` Tailwind class on the outer card div. `plugin.json` color `#06b6d4` untouched — it drives sidebar/connectors-panel visuals only.
- **D-03 (Claude's Discretion):** Node body shows `selectedKbName` (hydrated by Plan 04 config panel), or `'Knowledge base'` if a KB is configured, or `'Pick a KB'` as initial state. Below that, `topK {N} · threshold {N}` gives at-a-glance config summary.
- **D-06 (Worker patch):** Single-line additive change at `execution.worker.ts:601`. `undefined` queryOverride → `nodeInput || ''` — identical to pre-Phase-28 behavior. **This is the sole runtime change in Phase 28.** Called out here per CONTEXT.md instruction.

## Implementation Notes

- `NodeProps` generic was not used — follows the exact specialist-node pattern of `NodeProps` (no generic) + `data as unknown as KnowledgeBaseNodeData` cast, which is required because React Flow's `NodeProps` generic constraint requires `Record<string, unknown>` base shape.
- `nodeTypes` remains at module scope (line 33 of canvas-shell.tsx) per the existing CRITICAL comment — adding `knowledgeBase: KnowledgeBaseNode` to the existing object without moving it.
- Both `handleDrop` and `handleAddPlugin` have symmetric KB branches with identical `kbData` shape and early `return` so specialist path is byte-identical for all other plugins.

## Deviations from Plan

None — plan executed exactly as written. The `NodeProps` generic issue was addressed inline using the same cast pattern already established in specialist-node.tsx.

## Known Stubs

- `selectedKbName` on `KnowledgeBaseNodeData` will always be `undefined` until Plan 04 (KB node config panel) ships. The node renders `'Pick a KB'` fallback in this state — intentional; Plan 04 is the wiring.
- `kbConfig` on `KnowledgeBaseNodeData` will always be `undefined` until Plan 04 ships. `topK 5 · threshold 0.7` defaults display — intentional placeholder showing sensible defaults.

## Threat Surface Scan

No new network endpoints, auth paths, file access patterns, or schema changes introduced. All changes are client-side component/type additions and a one-line additive worker patch within an existing trust boundary (node.data → worker → retriever).

## Verification

```bash
# Greps
grep -nE "queryOverride\?: string" src/lib/knowledge-base/retriever.ts
# → 25:  queryOverride?: string

grep -nE "kbConfig\.queryOverride\?\.trim\(\)" src/workers/execution.worker.ts
# → 601: const query = kbConfig.queryOverride?.trim() || nodeInput || ''

grep -q "knowledgeBase: KnowledgeBaseNode" src/components/canvas/canvas-shell.tsx && echo OK
grep -q "bg-muted" src/components/canvas/nodes/knowledge-base-node.tsx && echo OK

# TypeScript — no errors in modified files
npx tsc --noEmit 2>&1 | grep -E "^src/(lib/knowledge-base|workers/execution|components/canvas/canvas-shell|components/canvas/nodes/knowledge-base)"
# → (no output = clean)

# Lint — no new errors in modified files
npm run lint 2>&1 | grep -E "knowledge-base-node|canvas-shell"
# → canvas-shell.tsx: 2 pre-existing warnings (ExecutionStreamResult unused, stream.error missing dep)
# → knowledge-base-node.tsx: (no output = clean)
```

## Self-Check: PASSED

- `src/components/canvas/nodes/knowledge-base-node.tsx` — FOUND
- `src/lib/knowledge-base/retriever.ts` contains `queryOverride?: string` — FOUND
- `src/workers/execution.worker.ts` contains `kbConfig.queryOverride?.trim()` — FOUND
- `src/components/canvas/canvas-shell.tsx` contains `knowledgeBase: KnowledgeBaseNode` — FOUND
- Commits 310fd84, bece9ce, 0b0ba27 — all present in git log
