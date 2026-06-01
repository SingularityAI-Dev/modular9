import { describe, it, expect } from "vitest"
import type { Node, Edge } from "@xyflow/react"
import { repairTriggerInvariant } from "@/lib/composer/repair-trigger"

/**
 * Composer trigger-invariant repair tests.
 *
 * The hardened Composer prompt still intermittently drops the trigger node.
 * repairTriggerInvariant() enforces it deterministically after JSON.parse. These
 * tests exercise the pure function directly — far stronger coverage of the
 * dropped-trigger case than the live LLM, which produces it only intermittently.
 */

function specialist(id: string, x: number, y = 0): Node {
  return {
    id,
    type: "specialist",
    position: { x, y },
    data: { pluginName: id },
  }
}

function edge(source: string, target: string): Edge {
  return {
    id: `e-${source}-${target}`,
    source,
    target,
    sourceHandle: "out",
    targetHandle: "in",
    data: { filterEnabled: false, filterInstruction: null },
  }
}

describe("repairTriggerInvariant", () => {
  it("injects a trigger and wires the single root for the reported failure (Email Copywriter → Data Analyst → Mailchimp, no trigger)", () => {
    const nodes = [specialist("copy", 0), specialist("analyst", 350), specialist("mailchimp", 700)]
    const edges = [edge("copy", "analyst"), edge("analyst", "mailchimp")]

    const out = repairTriggerInvariant({ nodes, edges })!
    const triggers = out.nodes!.filter((n) => n.type === "trigger")

    expect(triggers).toHaveLength(1)
    const trigger = triggers[0]
    // Only the chain's root (copy) has no incoming edge → exactly one new wire.
    const newWires = out.edges!.filter((e) => e.source === trigger.id)
    expect(newWires).toHaveLength(1)
    expect(newWires[0].target).toBe("copy")
    expect(newWires[0].sourceHandle).toBe("out")
    expect(newWires[0].targetHandle).toBe("in")
    expect(newWires[0].data).toEqual({ filterEnabled: false, filterInstruction: null })
    // Pre-existing edges preserved.
    expect(out.edges!.filter((e) => e.source !== trigger.id)).toHaveLength(2)
  })

  it("wires EVERY root when the graph has multiple roots (fan-out, no trigger)", () => {
    // Two independent roots both feeding a shared sink — both must be wired.
    const nodes = [specialist("a", 0), specialist("b", 0, 200), specialist("sink", 350)]
    const edges = [edge("a", "sink"), edge("b", "sink")]

    const out = repairTriggerInvariant({ nodes, edges })!
    const trigger = out.nodes!.find((n) => n.type === "trigger")!
    const wiredTargets = out.edges!.filter((e) => e.source === trigger.id).map((e) => e.target).sort()

    expect(wiredTargets).toEqual(["a", "b"])
  })

  it("wires all nodes when there are no edges at all (every node is a root)", () => {
    const nodes = [specialist("a", 0), specialist("b", 350), specialist("c", 700)]
    const out = repairTriggerInvariant({ nodes, edges: [] })!
    const trigger = out.nodes!.find((n) => n.type === "trigger")!
    expect(out.edges!.map((e) => e.target).sort()).toEqual(["a", "b", "c"])
    expect(out.edges!.every((e) => e.source === trigger.id)).toBe(true)
  })

  it("leaves the graph UNTOUCHED (same reference) when a trigger already exists", () => {
    const changes = {
      nodes: [
        { id: "t", type: "trigger", position: { x: 0, y: 0 }, data: { type: "chat", config: {}, enabled: true } } as Node,
        specialist("a", 350),
      ],
      edges: [edge("t", "a")],
    }
    const out = repairTriggerInvariant(changes)
    expect(out).toBe(changes)
  })

  it("places the injected trigger one column left of the leftmost node, at its y", () => {
    const nodes = [specialist("right", 700, 50), specialist("left", 350, 120)]
    const out = repairTriggerInvariant({ nodes, edges: [] })!
    const trigger = out.nodes!.find((n) => n.type === "trigger")!
    expect(trigger.position).toEqual({ x: 0, y: 120 }) // 350 - 350, leftmost.y
  })

  it("emits the canonical trigger data shape { type: chat, config: {}, enabled: true }", () => {
    const out = repairTriggerInvariant({ nodes: [specialist("a", 0)], edges: [] })!
    const trigger = out.nodes!.find((n) => n.type === "trigger")!
    expect(trigger.data).toEqual({ type: "chat", config: {}, enabled: true })
  })

  it("keys each injected edge by a unique edge id (project rule 58aba60)", () => {
    const nodes = [specialist("a", 0), specialist("b", 0, 200), specialist("c", 0, 400)]
    const out = repairTriggerInvariant({ nodes, edges: [] })!
    const ids = out.edges!.map((e) => e.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.every((id) => typeof id === "string" && id.length > 0)).toBe(true)
  })

  it("prepends the trigger so it is the first node, preserving original node order", () => {
    const nodes = [specialist("a", 0), specialist("b", 350)]
    const out = repairTriggerInvariant({ nodes, edges: [] })!
    expect(out.nodes![0].type).toBe("trigger")
    expect(out.nodes!.slice(1).map((n) => n.id)).toEqual(["a", "b"])
  })

  it("returns undefined/empty graphs unchanged (no spurious trigger)", () => {
    expect(repairTriggerInvariant(undefined)).toBeUndefined()
    const empty = { nodes: [], edges: [] }
    expect(repairTriggerInvariant(empty)).toBe(empty)
    const noNodes = { edges: [] }
    expect(repairTriggerInvariant(noNodes)).toBe(noNodes)
  })
})
