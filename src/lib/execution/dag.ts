/**
 * DAG topological sort for workflow execution ordering.
 *
 * Implements Kahn's algorithm (BFS-based) to convert React Flow
 * nodes + edges into a deterministic, sequential execution order.
 *
 * EXEC-01: Workflows execute as sequential node traversal.
 * EXEC-06: All routing is deterministic code — no LLM involvement.
 */

import type { Node, Edge } from "@xyflow/react"

/**
 * Sorts workflow nodes into deterministic execution order using Kahn's BFS algorithm.
 *
 * Algorithm:
 * 1. Build adjacency list and in-degree map from edges
 * 2. Seed the queue with all nodes having in-degree 0 (no incoming edges)
 * 3. Process BFS: for each node dequeued, decrement in-degree of its neighbors
 * 4. If a neighbor's in-degree reaches 0, it is ready to execute — add to queue
 * 5. If sorted.length !== nodes.length, a cycle exists — throw an error
 *
 * @param nodes - React Flow node array from the serialized canvas
 * @param edges - React Flow edge array from the serialized canvas
 * @returns Nodes in deterministic execution order (source nodes first)
 * @throws Error if the graph contains a cycle (preventing infinite execution)
 */
export function topologicalSort(nodes: Node[], edges: Edge[]): Node[] {
  // Build lookup map for O(1) node access by id
  const nodeMap = new Map<string, Node>(nodes.map((n) => [n.id, n]))

  // Initialize in-degree (number of incoming edges) for each node
  const inDegree = new Map<string, number>(nodes.map((n) => [n.id, 0]))

  // Build adjacency list: source → [targets]
  const adjacency = new Map<string, string[]>(nodes.map((n) => [n.id, []]))

  for (const edge of edges) {
    // Each edge increments the in-degree of the target node
    adjacency.get(edge.source)!.push(edge.target)
    inDegree.set(edge.target, (inDegree.get(edge.target) ?? 0) + 1)
  }

  // Seed queue with all nodes that have no incoming edges (start nodes)
  const queue: string[] = nodes
    .filter((n) => inDegree.get(n.id) === 0)
    .map((n) => n.id)

  const sorted: Node[] = []

  while (queue.length > 0) {
    const nodeId = queue.shift()!
    sorted.push(nodeMap.get(nodeId)!)

    // For each outgoing neighbor, decrement in-degree
    for (const neighbor of adjacency.get(nodeId) ?? []) {
      const deg = (inDegree.get(neighbor) ?? 1) - 1
      inDegree.set(neighbor, deg)
      // When in-degree reaches 0, all predecessors are processed — ready to execute
      if (deg === 0) queue.push(neighbor)
    }
  }

  // If we couldn't sort all nodes, there's a cycle in the graph
  if (sorted.length !== nodes.length) {
    throw new Error("Workflow contains a cycle — cannot execute")
  }

  return sorted
}

/**
 * Collects the transitive ANCESTOR set of a node: every node from which the
 * given node is reachable by following edges forward (equivalently, walking
 * the node's incoming edges backwards, transitively).
 *
 * Used by the retry route (Phase 32): only completed ancestors of the retry
 * node may be replayed from cache. Nodes downstream of (or parallel to) the
 * retry point must re-execute so they consume the FRESH retry output instead
 * of replaying stale results. The node itself is never included.
 *
 * Pure function over minimal edge shape so routes can pass serialized canvas
 * edges directly and tests can drive it without React Flow types.
 */
export function collectAncestors(
  edges: Array<{ source: string; target: string }>,
  nodeId: string
): Set<string> {
  // target -> [sources] reverse adjacency
  const incoming = new Map<string, string[]>()
  for (const e of edges) {
    const sources = incoming.get(e.target)
    if (sources) sources.push(e.source)
    else incoming.set(e.target, [e.source])
  }

  const ancestors = new Set<string>()
  const stack = [...(incoming.get(nodeId) ?? [])]
  while (stack.length > 0) {
    const current = stack.pop()!
    if (ancestors.has(current)) continue
    ancestors.add(current)
    for (const parent of incoming.get(current) ?? []) {
      if (!ancestors.has(parent)) stack.push(parent)
    }
  }
  return ancestors
}
