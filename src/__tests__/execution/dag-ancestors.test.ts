/**
 * collectAncestors (src/lib/execution/dag.ts) unit tests.
 *
 * The retry route (Phase 32) uses this to restrict cachedOutputs to the retry
 * node's transitive ancestors: nodes downstream of (or parallel to) the retry
 * point must re-execute so they consume the fresh retry output instead of
 * replaying stale results.
 */

import { describe, it, expect } from "vitest"
import { collectAncestors } from "@/lib/execution/dag"

const e = (source: string, target: string) => ({ source, target })

describe("collectAncestors", () => {
  // Diamond with a trigger root:
  //   T -> A -> B -> D
  //        A -> C -> D -> E
  const diamond = [e("T", "A"), e("A", "B"), e("A", "C"), e("B", "D"), e("C", "D"), e("D", "E")]

  it("collects all transitive ancestors of a join node", () => {
    expect(collectAncestors(diamond, "D")).toEqual(new Set(["T", "A", "B", "C"]))
  })

  it("excludes the node itself, its descendants, and parallel branches", () => {
    const ancestorsOfB = collectAncestors(diamond, "B")
    expect(ancestorsOfB).toEqual(new Set(["T", "A"]))
    // Never itself
    expect(ancestorsOfB.has("B")).toBe(false)
    // Not the parallel branch (C) and not downstream (D, E)
    expect(ancestorsOfB.has("C")).toBe(false)
    expect(ancestorsOfB.has("D")).toBe(false)
    expect(ancestorsOfB.has("E")).toBe(false)
  })

  it("returns an empty set for a root node", () => {
    expect(collectAncestors(diamond, "T")).toEqual(new Set())
  })

  it("returns an empty set for a node with no edges at all", () => {
    expect(collectAncestors(diamond, "orphan")).toEqual(new Set())
  })

  it("handles empty edge lists", () => {
    expect(collectAncestors([], "A")).toEqual(new Set())
  })

  it("terminates on cyclic input instead of looping forever", () => {
    // Not a valid workflow (topologicalSort would reject it), but the helper
    // must still be safe against malformed canvas data.
    const cyclic = [e("A", "B"), e("B", "A"), e("B", "C")]
    expect(collectAncestors(cyclic, "C")).toEqual(new Set(["A", "B"]))
  })
})
