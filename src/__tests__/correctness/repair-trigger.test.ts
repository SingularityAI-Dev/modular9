import { describe, it, expect } from "vitest"
import type { Node, Edge } from "@xyflow/react"
import { repairTriggerInvariant, normalizeGraphChanges } from "@/lib/composer/repair-trigger"
import { detectNamedPacks } from "@/lib/composer/system-prompt"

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

  it("wires an orphan root to an EXISTING but disconnected trigger (card 6 / contract failure)", () => {
    // LLM emitted a trigger wired to nothing; the Legal root dangles.
    const nodes = [
      { id: "trig", type: "trigger", position: { x: 0, y: 0 }, data: { type: "chat", config: {}, enabled: true } } as Node,
      specialist("legal", 350),
      specialist("email", 700),
      specialist("gmail", 1050),
    ]
    const edges = [edge("legal", "email"), edge("email", "gmail")] // trigger wired to nothing

    const out = repairTriggerInvariant({ nodes, edges })!
    const newWires = out.edges!.filter((e) => e.source === "trig")
    expect(newWires).toHaveLength(1)
    expect(newWires[0].target).toBe("legal") // the only non-trigger root
    expect(newWires[0].data).toEqual({ filterEnabled: false, filterInstruction: null })
    // No new trigger injected; pre-existing edges preserved.
    expect(out.nodes!.filter((n) => n.type === "trigger")).toHaveLength(1)
    expect(out.edges!.filter((e) => e.source !== "trig")).toHaveLength(2)
  })

  it("does NOT add spurious edges when the trigger is already wired to the sole root (card 1 fan-out)", () => {
    // trigger → writer, writer fans out to three platform nodes. Only writer is a root,
    // and it is already wired — the platform nodes must NOT get trigger edges.
    const changes = {
      nodes: [
        { id: "trig", type: "trigger", position: { x: 0, y: 0 }, data: { type: "chat", config: {}, enabled: true } } as Node,
        specialist("writer", 350),
        specialist("linkedin", 700, -200),
        specialist("x", 700),
        specialist("instagram", 700, 200),
      ],
      edges: [edge("trig", "writer"), edge("writer", "linkedin"), edge("writer", "x"), edge("writer", "instagram")],
    }
    const out = repairTriggerInvariant(changes)
    expect(out).toBe(changes) // same reference — nothing added
  })

  it("wires multiple orphan roots to the FIRST trigger when several triggers exist", () => {
    const nodes = [
      { id: "t1", type: "trigger", position: { x: 0, y: 0 }, data: { type: "chat", config: {}, enabled: true } } as Node,
      { id: "t2", type: "trigger", position: { x: 0, y: 300 }, data: { type: "chat", config: {}, enabled: true } } as Node,
      specialist("a", 350),
      specialist("b", 350, 300),
    ]
    const out = repairTriggerInvariant({ nodes, edges: [] })!
    const wiredByT1 = out.edges!.filter((e) => e.source === "t1").map((e) => e.target).sort()
    expect(wiredByT1).toEqual(["a", "b"])
    expect(out.edges!.some((e) => e.source === "t2")).toBe(false) // never the second trigger
    // Triggers are not wired to each other.
    expect(out.edges!.some((e) => e.target === "t1" || e.target === "t2")).toBe(false)
  })

  it("does not duplicate an existing trigger→root edge", () => {
    // Root has an edge from the trigger already, plus a second root that is orphaned.
    const changes = {
      nodes: [
        { id: "trig", type: "trigger", position: { x: 0, y: 0 }, data: { type: "chat", config: {}, enabled: true } } as Node,
        specialist("wired", 350),
        specialist("orphan", 350, 300),
      ],
      edges: [edge("trig", "wired")],
    }
    const out = repairTriggerInvariant(changes)!
    const toWired = out.edges!.filter((e) => e.source === "trig" && e.target === "wired")
    const toOrphan = out.edges!.filter((e) => e.source === "trig" && e.target === "orphan")
    expect(toWired).toHaveLength(1) // not duplicated
    expect(toOrphan).toHaveLength(1) // orphan now wired
  })

  it("returns undefined/empty graphs unchanged (no spurious trigger)", () => {
    expect(repairTriggerInvariant(undefined)).toBeUndefined()
    const empty = { nodes: [], edges: [] }
    expect(repairTriggerInvariant(empty)).toBe(empty)
    const noNodes = { edges: [] }
    expect(repairTriggerInvariant(noNodes)).toBe(noNodes)
  })
})

describe("normalizeGraphChanges", () => {
  it('coerces an invalid type:"connector" node to a registered specialist type', () => {
    const nodes: Node[] = [
      specialist("n1", 0),
      { id: "n2", type: "connector", position: { x: 350, y: 0 }, data: { pluginId: "youtube-connector" } },
    ]
    const out = normalizeGraphChanges({ nodes, edges: [edge("n1", "n2")] })!
    expect(out.nodes!.find((n) => n.id === "n2")!.type).toBe("specialist")
  })

  it("remaps edge handles into a knowledgeBase node from in/out to input/output", () => {
    const nodes: Node[] = [
      specialist("n1", 0),
      { id: "kb", type: "knowledgeBase", position: { x: 350, y: 0 }, data: {} },
    ]
    // Composer always emits targetHandle "in" — wrong for a KB node (expects "input").
    const out = normalizeGraphChanges({ nodes, edges: [edge("n1", "kb")] })!
    const e = out.edges![0]
    expect(e.targetHandle).toBe("input")
    expect(e.sourceHandle).toBe("out")
  })

  it("uses output as the source handle when a knowledgeBase node feeds a specialist", () => {
    const nodes: Node[] = [
      { id: "kb", type: "knowledgeBase", position: { x: 0, y: 0 }, data: {} },
      specialist("n1", 350),
    ]
    const out = normalizeGraphChanges({ nodes, edges: [edge("kb", "n1")] })!
    const e = out.edges![0]
    expect(e.sourceHandle).toBe("output")
    expect(e.targetHandle).toBe("in")
  })

  it("drops dangling edges and edges that target a trigger (no target handle)", () => {
    const nodes: Node[] = [
      { id: "t", type: "trigger", position: { x: 0, y: 0 }, data: {} },
      specialist("n1", 350),
    ]
    const edges = [edge("n1", "t"), edge("n1", "ghost")] // into-trigger + dangling
    const out = normalizeGraphChanges({ nodes, edges })!
    expect(out.edges).toHaveLength(0)
  })

  it("returns the same reference when types and handles are already canonical", () => {
    const changes = { nodes: [specialist("n1", 0), specialist("n2", 350)], edges: [edge("n1", "n2")] }
    expect(normalizeGraphChanges(changes)).toBe(changes)
  })
})

describe("detectNamedPacks", () => {
  it("matches a pack tolerant of spacing, casing, and the id hyphen", () => {
    for (const phrase of ["from the agency pack", "AgencyPack please", "use agency-pack", "agencypack"]) {
      const packs = detectNamedPacks(phrase)
      expect(packs.map((p) => p.id)).toContain("agency-pack")
    }
  })

  it("does not match when no pack is named", () => {
    expect(detectNamedPacks("write me a blog post about agency life")).toHaveLength(0)
  })
})
