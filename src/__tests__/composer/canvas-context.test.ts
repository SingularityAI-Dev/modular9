import { describe, it, expect } from "vitest"
import { buildCanvasContext } from "@/lib/composer/canvas-context"
import type { CompressedNode, CompressedEdge } from "@/lib/composer/types"

function node(id: string, over: Partial<CompressedNode["data"]> = {}): CompressedNode {
  return {
    id,
    type: "specialist",
    position: { x: 100, y: 200 },
    data: { pluginId: "code-review", pluginName: "Code Review", ...over },
  }
}

describe("buildCanvasContext", () => {
  it("greenfield: empty context, no refinement instructions", () => {
    const result = buildCanvasContext([], [])
    expect(result).toEqual({ isRefinement: false, canvasContext: "", refinementInstructions: "" })
  })

  it("refinement: summarises nodes with skills and connector action", () => {
    const nodes = [
      node("n1"),
      node("n2", {
        pluginName: "GitHub",
        activeCustomSkills: ["tdd", "security"],
        connectorConfig: { action: "create_issue" },
      }),
    ]
    const edges: CompressedEdge[] = [
      { id: "e1", source: "n1", target: "n2", data: { filterInstruction: "only criticals" } },
      { id: "e2", source: "n2", target: "n1" },
    ]
    const { isRefinement, canvasContext, refinementInstructions } = buildCanvasContext(nodes, edges)
    expect(isRefinement).toBe(true)
    expect(canvasContext).toContain("CURRENT CANVAS (2 nodes, 2 edges)")
    expect(canvasContext).toContain("- n1: Code Review at (100, 200)")
    expect(canvasContext).toContain("- n2: GitHub + tdd + security (action: create_issue) at (100, 200)")
    expect(canvasContext).toContain('- n1 → n2 [filter: "only criticals"]')
    expect(canvasContext).toContain("- n2 → n1")
    expect(refinementInstructions).toContain("REFINEMENT MODE")
    expect(refinementInstructions).toContain("PRESERVE all existing node IDs")
  })

  it("falls back to the node type when pluginName is null", () => {
    const trigger: CompressedNode = {
      id: "t1",
      type: "trigger",
      position: { x: 0, y: 0 },
      data: { pluginId: null, pluginName: null },
    }
    const { canvasContext } = buildCanvasContext([trigger], [])
    expect(canvasContext).toContain("- t1: trigger at (0, 0)")
  })
})
