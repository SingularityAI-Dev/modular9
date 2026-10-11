/**
 * Structural cover for the Video Pre-production template.
 *
 * The template only works if: every plugin it names exists, the graph is
 * acyclic, each reviewer receives the brief directly as well as the shot list
 * (so critics judge against the source, not a paraphrase), and the final
 * manifest is a declared contract with a per-shot item schema a renderer can
 * rely on.
 */
import { describe, it, expect } from "vitest"
import { existsSync } from "node:fs"
import { join } from "node:path"
import { WORKFLOW_TEMPLATES } from "@/lib/templates"
import { buildJsonSchemaFromContractFields } from "@/lib/execution/contract-validator"
import type { LogicSpec } from "@logic-md/core"

const template = WORKFLOW_TEMPLATES.find((t) => t.id === "video-preproduction")!
const nodes = template.canvas.nodes
const edges = template.canvas.edges

function parentsOf(id: string): string[] {
  return edges.filter((e) => e.target === id).map((e) => e.source).sort()
}

function outputsOf(id: string) {
  const spec = (nodes.find((n) => n.id === id)!.data as { logicConfig?: LogicSpec }).logicConfig
  return spec?.contracts?.outputs ?? []
}

describe("video-preproduction template", () => {
  it("is registered", () => {
    expect(template).toBeDefined()
  })

  it("names only plugins that exist on disk, and lists each one in pluginIds", () => {
    const used = nodes
      .filter((n) => n.type === "specialist")
      .map((n) => (n.data as { pluginId: string }).pluginId)
    for (const pluginId of used) {
      expect(existsSync(join(process.cwd(), "src/plugins", pluginId, "plugin.json")), pluginId).toBe(true)
      expect(template.pluginIds).toContain(pluginId)
    }
  })

  it("has edges that reference existing nodes and no cycle", () => {
    const ids = new Set(nodes.map((n) => n.id))
    for (const e of edges) {
      expect(ids.has(e.source)).toBe(true)
      expect(ids.has(e.target)).toBe(true)
    }
    // Kahn's algorithm: every node must be removable.
    const indegree = new Map([...ids].map((id) => [id, parentsOf(id).length]))
    const queue = [...ids].filter((id) => indegree.get(id) === 0)
    let removed = 0
    while (queue.length) {
      const id = queue.shift()!
      removed++
      for (const e of edges.filter((x) => x.source === id)) {
        indegree.set(e.target, indegree.get(e.target)! - 1)
        if (indegree.get(e.target) === 0) queue.push(e.target)
      }
    }
    expect(removed).toBe(ids.size)
  })

  it("gives each reviewer the brief directly as well as the shot list", () => {
    expect(parentsOf("c1")).toEqual(["n1", "t1"])
    expect(parentsOf("c2")).toEqual(["n1", "t1"])
    expect(parentsOf("s1")).toEqual(["c1", "c2", "n1", "t1"])
  })

  it("declares the final manifest with a per-shot item schema", () => {
    const outputs = outputsOf("s1")
    expect(outputs.map((o) => o.name)).toEqual(["shots", "open_issues", "approvals_needed"])
    const schema = buildJsonSchemaFromContractFields(outputs) as {
      properties: { shots: { items: { required: string[] } } }
      required: string[]
    }
    expect(schema.required).toEqual(["shots", "open_issues", "approvals_needed"])
    expect(schema.properties.shots.items.required).toEqual(["id", "duration_seconds", "narration", "visual"])
  })

  it("uses the same shot schema for the draft and the final manifest", () => {
    const draft = outputsOf("n1").find((o) => o.name === "shots") as { items?: unknown }
    const final = outputsOf("s1").find((o) => o.name === "shots") as { items?: unknown }
    expect(draft.items).toEqual(final.items)
  })
})
