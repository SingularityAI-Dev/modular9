---
status: resolved
trigger: "multi-parent fan-in filter handoff — filter nodes show no input/output, join specialist receives empty input"
created: 2026-04-24T00:00:00Z
updated: 2026-04-24T12:00:00Z
---

## Current Focus

hypothesis: filteredInputs Map is keyed by target node id, so N parent filter writes for the same join node all overwrite the same key — only the last-writer survives; the join-node read loop reads that same single value N times instead of N distinct values
test: verified by code reading — all filteredInputs.set() calls use outEdge.target (target node id), and the join-node branch reads filteredInputs.get(node.id) inside a loop over incomingEdges
expecting: confirmed root cause; fix is to re-key the map by edge id
next_action: REPORT ONLY — await user approval before patching

## Symptoms

expected: In a multi-parent fan-in workflow a join node (>1 incoming edges) receives the filtered output of EVERY parent, concatenated as input. Filters show their input and output in the UI.
actual: Only one parent's filtered output survives. Join node receives the same (often empty) value N times. Filters show "no input, no output". Specialist at the join receives empty or near-empty input. Single-parent flows unaffected.
errors: No runtime error — silent data loss.
reproduction: Run the "Cathy" template (any workflow with a specialist having >1 parent edges where filters are in play). Observe filter nodes show blank IO and the fan-in specialist receives empty input.
started: Bug surfaced during recent testing of multi-parent workflows. Single-parent has always worked.

## Eliminated

- hypothesis: runtime error or SSE event shape mismatch
  evidence: no error thrown; symptom is silent data loss
  timestamp: 2026-04-24

- hypothesis: topological sort ordering issue
  evidence: sort is correct — single-parent paths work fine; problem is purely the Map keying scheme
  timestamp: 2026-04-24

## Evidence

- timestamp: 2026-04-24
  checked: execution.worker.ts line 313
  found: `const filteredInputs = new Map<string, string>()` — type annotation says Map<string, string>; comment says "Maps nodeId → input text after filtering". Keyed by node id by design (and by bug).
  implication: The declared intent is wrong for multi-parent scenarios.

- timestamp: 2026-04-24
  checked: execution.worker.ts line 764 — the filter write path
  found: `filteredInputs.set(outEdge.target, filterResult.filteredOutput)` — key is outEdge.target (the join node's id). For a join node with 2 parents, this runs twice and the second call silently overwrites the first.
  implication: Only the last-processed parent's filter output survives in the map.

- timestamp: 2026-04-24
  checked: execution.worker.ts lines 496-508 — join-node input assembly (the read path)
  found:
    ```
    } else {
      // Join node: multiple predecessors — concatenate all filtered inputs with newline separator
      const parts: string[] = []
      for (const inEdge of incomingEdges) {
        const filteredForThisTarget = filteredInputs.get(node.id)   // ← SAME KEY every iteration
        const rawFromSource = nodeOutputs.get(inEdge.source)
        if (filteredForThisTarget != null) {
          parts.push(filteredForThisTarget)                          // ← pushes survivor N times
        } else if (rawFromSource != null) {
          parts.push(rawFromSource)
        }
      }
      nodeInput = parts.length > 0 ? parts.join("\n\n") : null
    }
    ```
  implication: The loop over incomingEdges calls `filteredInputs.get(node.id)` on every iteration — always the same key. It returns the last-writer-wins value on every pass. Either the survivor is pushed N times (duplicate content), or when the survivor is empty, null is returned and `rawFromSource` is used — or parts is empty entirely.

- timestamp: 2026-04-24
  checked: execution.worker.ts lines 440-444 — pinnedOutput join-node branch
  found: Identical pattern:
    ```
    for (const inEdge of incomingEdges) {
      const fi = filteredInputs.get(node.id)  // ← same key every iteration
      ...
    }
    ```
  implication: Same bug exists in the pinnedOutput fast-path for multi-parent nodes.

- timestamp: 2026-04-24
  checked: execution.worker.ts lines 373, 413, 469, 556, 625 — OTHER write sites (trigger, cached-replay, pinnedOutput downstream, connector, KB)
  found: All five write via `filteredInputs.set(outEdge.target, ...)`. They don't run the look-ahead filter LLM but they still populate the map by target node id. Same collision can occur if two non-LLM nodes both point to the same join node.
  implication: The bug is not isolated to the LLM filter path. Any two nodes converging on the same join node will collide.

- timestamp: 2026-04-24
  checked: inline-executor.ts — full filteredInputs usage
  found: Exact mirror of the worker bug. Lines 259 (declaration), 324 (trigger write), 343 (single-parent read), 349 (join-node read — same `get(node.id)` inside loop), 405 (connector write), 474 (connector write), 606 (filter write), 626 (no-redis passthrough write). ALL the same keying problems.
  implication: inline-executor.ts must be patched identically to execution.worker.ts.

- timestamp: 2026-04-24
  checked: edge id stability
  found: Edge ids are assigned at canvas save time (React Flow UUIDs) and do not change during a run. They are passed into the worker as part of the `edges` array and are available as `outEdge.id` throughout. `runLookAheadFilter` already receives `edgeId: outEdge.id` (worker line 743) — the id is already threaded through, just not used as the map key.
  implication: Per-edge keying is safe. Edge ids are stable and unique across the execution lifecycle.

- timestamp: 2026-04-24
  checked: edgeFilterLogs (the UI display path)
  found: `edgeFilterLogs` is already keyed by edge (uses outEdge.id). The `EdgeFilterCard` component receives `edgeId`, `sourceNodeId`, `targetNodeId`, `rawInput`, `filteredOutput` — all edge-level data. UI display is already correct; the silent data loss is purely in the Map used for node input assembly.
  implication: No SSE event shape changes needed; the UI filter display fix is free — it already stores per-edge data correctly.

## Resolution

root_cause: `filteredInputs` is a `Map<targetNodeId, string>`. For a join node with N parents, N filter writes (one per incoming edge) all use the same key (`outEdge.target` = the join node's id), so only the last-processed edge's filtered output survives. The join-node read path (both the main path and the pinnedOutput fast-path) then calls `filteredInputs.get(node.id)` inside a `for (inEdge of incomingEdges)` loop, reading the same survivor value on every iteration instead of each edge's distinct value. In the worst case (e.g. filter returns empty for the last edge), parts is empty and the join specialist receives null. In the best case it receives the same content duplicated N times. The bug exists identically in both `execution.worker.ts` and `inline-executor.ts`.

fix: Applied 2026-04-24. Re-keyed filteredInputs by edge id (`Map<edgeId, string>`). 19 sites changed across both files: all writes changed from `filteredInputs.set(outEdge.target, …)` to `filteredInputs.set(outEdge.id, …)`; single-parent reads changed from `filteredInputs.get(node.id)` to `filteredInputs.get(inEdge.id)`; join-node loop reads changed from `filteredInputs.get(node.id)` to `filteredInputs.get(inEdge.id)`.

verification: pnpm tsc --noEmit — zero errors in patched files (pre-existing test runner type errors in src/__tests__/security/ unrelated to this fix). Grep confirms zero `filteredInputs.set(outEdge.target` or `filteredInputs.get(node.id)` remaining. Committed 58aba60 and pushed to origin/main.
files_changed:
  - src/workers/execution.worker.ts
  - src/lib/execution/inline-executor.ts
