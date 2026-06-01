import type { Node, Edge } from "@xyflow/react"

export interface GraphChanges {
  nodes?: Node[]
  edges?: Edge[]
}

/**
 * Deterministic structural repair: guarantee a trigger node and wire it to roots.
 *
 * The hardened Composer prompt still intermittently drops the trigger (prompt
 * rules can't guarantee it — e.g. a 4-email card once generated
 * Email Copywriter → Data Analyst → Mailchimp with no trigger). This enforces
 * the trigger invariant in code, run on the parsed graph after JSON.parse and
 * before the AgentResponse is returned.
 *
 * Pure and minimal — no topology rewriting beyond the trigger invariant. If a
 * trigger already exists, the graph is returned untouched (same reference).
 */
export function repairTriggerInvariant(changes: GraphChanges | undefined): GraphChanges | undefined {
  if (!changes) return changes
  const nodes = changes.nodes
  const edges = changes.edges ?? []
  if (!nodes || nodes.length === 0) return changes

  // INVARIANT: if a trigger already exists, leave the graph untouched.
  if (nodes.some((n) => n.type === "trigger")) return changes

  // Place the injected trigger one column left of the leftmost node.
  const leftmost = nodes.reduce((min, n) => (n.position.x < min.position.x ? n : min), nodes[0])
  const triggerNode: Node = {
    id: crypto.randomUUID(),
    type: "trigger",
    position: { x: leftmost.position.x - 350, y: leftmost.position.y },
    data: { type: "chat", config: {}, enabled: true },
  }

  // Roots = nodes with no incoming edge. (No trigger exists yet, so every node
  // here is a non-trigger node.)
  const targets = new Set(edges.map((e) => e.target))
  const roots = nodes.filter((n) => !targets.has(n.id))

  // Wire trigger.out → root.in. Key per-edge data by edge id (project rule 58aba60).
  const newEdges: Edge[] = roots.map((root) => ({
    id: crypto.randomUUID(),
    source: triggerNode.id,
    target: root.id,
    sourceHandle: "out",
    targetHandle: "in",
    data: { filterEnabled: false, filterInstruction: null },
  }))

  return {
    nodes: [triggerNode, ...nodes],
    edges: [...edges, ...newEdges],
  }
}
