# GSD Debug Knowledge Base

Resolved debug sessions. Used by `gsd-debugger` to surface known-pattern hypotheses at the start of new investigations.

---

## multi-parent-fan-in-filter-handoff — filteredInputs keyed by target node id caused last-writer-wins collision on join nodes
- **Date:** 2026-04-24
- **Error patterns:** fan-in, join node, filter, empty input, no input, no output, filteredInputs, multi-parent, silent data loss
- **Root cause:** `filteredInputs` Map was keyed by target node id (`outEdge.target`). For a join node with N parents, N filter writes all used the same key, so only the last-processed edge's filtered output survived. The join-node read loop then read the same survivor value N times (using `filteredInputs.get(node.id)`) instead of each edge's distinct value, silently dropping N-1 filter outputs.
- **Fix:** Re-key `filteredInputs` by edge id (`outEdge.id` on writes, `inEdge.id` on reads). 19 sites changed across `execution.worker.ts` and `inline-executor.ts`.
- **Files changed:** src/workers/execution.worker.ts, src/lib/execution/inline-executor.ts
---

