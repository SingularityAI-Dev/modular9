import { create } from 'zustand'
import { applyNodeChanges, applyEdgeChanges, addEdge } from '@xyflow/react'
import type { Node, Edge, OnNodesChange, OnEdgesChange, OnConnect } from '@xyflow/react'
import type { NodeFlag } from './execution-flags'

interface WorkflowMeta {
  id: string | null
  name: string
  isDirty: boolean
}

export interface CanvasStore {
  nodes: Node[]
  edges: Edge[]
  workflow: WorkflowMeta

  // React Flow event handlers
  onNodesChange: OnNodesChange
  onEdgesChange: OnEdgesChange
  onConnect: OnConnect

  // Node mutation actions
  addNode: (node: Node) => void
  removeNodes: (ids: string[]) => void
  updateNodeData: (id: string, data: Partial<Record<string, unknown>>) => void
  /** Runtime-only node data (execution status). Never marks the workflow dirty. */
  updateNodeRuntimeData: (id: string, data: Partial<Record<string, unknown>>) => void

  // Edge mutation actions
  updateEdgeData: (id: string, data: Partial<Record<string, unknown>>) => void

  // Bulk set (for workflow load)
  setNodes: (nodes: Node[]) => void
  setEdges: (edges: Edge[]) => void
  /** Bulk graph replacement from an external editor (AI refine). Marks dirty. */
  applyExternalGraph: (nodes: Node[], edges: Edge[]) => void

  // Workflow metadata actions
  setWorkflow: (workflow: { id: string | null; name: string }) => void
  setWorkflowName: (name: string) => void

  // Dirty state
  markDirty: () => void
  markClean: () => void

  // Reset to empty state (for new workflow)
  reset: () => void

  /** Per-node last quality-gate failure name. Cleared on new run. Powers LogicBadge 'failed' state. */
  lastGateFailures: Map<string, string>
  recordGateFailure: (nodeId: string, gateName: string) => void
  clearGateFailure: (nodeId: string) => void
  clearLastGateFailures: () => void

  /** Per-node execution-time flags derived from traceData and node error logs.
   *  Cleared on new run. Powers flag chips (Task D) and node rings (Task C). */
  nodeFlags: Map<string, NodeFlag[]>
  /** Replaces flags for one node. No-op (no new Map) if flags are shallow-equal. */
  setNodeFlags: (nodeId: string, flags: NodeFlag[]) => void
  /** Resets the entire map to empty. No-op if already empty. */
  clearNodeFlags: () => void
}

/**
 * Strips runtime execution state from nodes. node.data.status
 * (running/complete/error) is RUNTIME, not part of the workflow definition —
 * apply this on save (so stale state is never persisted) and on load (so
 * previously-saved workflows open neutral: grey edges, brand-color dots).
 * Per-node flag state lives in the store (nodeFlags / lastGateFailures), not
 * on nodes — clear those separately at load sites.
 */
export function stripRuntimeNodeState(nodes: Node[]): Node[] {
  return nodes.map((node) => {
    const data = node.data as Record<string, unknown> | undefined
    if (!data || data.status === undefined || data.status === 'idle') return node
    return { ...node, data: { ...data, status: 'idle' } }
  })
}

/** Default trigger node placed at canvas origin for every new workflow */
function createDefaultTriggerNode(): Node {
  return {
    id: crypto.randomUUID(),
    type: 'trigger',
    position: { x: 0, y: 0 },
    data: { type: 'chat', enabled: true },
  }
}

const INITIAL_STATE = {
  nodes: [createDefaultTriggerNode()] as Node[],
  edges: [] as Edge[],
  workflow: {
    id: null,
    name: 'Untitled Workflow',
    isDirty: false,
  },
  lastGateFailures: new Map<string, string>(),
  nodeFlags: new Map<string, NodeFlag[]>(),
}

export const useCanvasStore = create<CanvasStore>((set, get) => ({
  ...INITIAL_STATE,

  // NOTE (Pitfall 5): position changes do NOT set isDirty here.
  // They fire continuously during drag; the canvas shell marks dirty from
  // onNodeDragStop instead. Structural changes (remove via Backspace, add,
  // replace from useReactFlow().setNodes as trigger-node config edits) ARE
  // user intent and must mark dirty, or Save stays disabled after them.
  onNodesChange: (changes) => {
    const structural = changes.some(
      (c) => c.type === 'remove' || c.type === 'add' || c.type === 'replace'
    )
    set({
      nodes: applyNodeChanges(changes, get().nodes),
      ...(structural ? { workflow: { ...get().workflow, isDirty: true } } : {}),
    })
  },

  // Edge changes: remove/add/replace are intentional edits; select is not
  // (clicking an edge must not arm the unsaved-changes confirm).
  onEdgesChange: (changes) => {
    const structural = changes.some(
      (c) => c.type === 'remove' || c.type === 'add' || c.type === 'replace'
    )
    set({
      edges: applyEdgeChanges(changes, get().edges),
      ...(structural ? { workflow: { ...get().workflow, isDirty: true } } : {}),
    })
  },

  onConnect: (connection) => {
    // Block self-connections (node output wired back to its own input)
    if (connection.source === connection.target) return

    const newEdge: Edge = {
      ...connection,
      id: `${connection.source}-${connection.target}`,
      type: 'lookahead',
      data: { filterInstruction: null, filterEnabled: false },
    }
    set({
      edges: addEdge(newEdge, get().edges),
      workflow: { ...get().workflow, isDirty: true },
    })
  },

  addNode: (node) => {
    set({
      nodes: [...get().nodes, node],
      workflow: { ...get().workflow, isDirty: true },
    })
  },

  removeNodes: (ids) => {
    set({
      nodes: get().nodes.filter((n) => !ids.includes(n.id)),
      workflow: { ...get().workflow, isDirty: true },
    })
  },

  updateNodeData: (id, data) => {
    set({
      nodes: get().nodes.map((n) =>
        n.id === id ? { ...n, data: { ...n.data, ...data } } : n
      ),
      workflow: { ...get().workflow, isDirty: true },
    })
  },

  updateNodeRuntimeData: (id, data) => {
    // Skip the write entirely when every value is unchanged: this runs per
    // SSE event and an unconditional rebuild re-renders the whole canvas.
    const node = get().nodes.find((n) => n.id === id)
    if (!node) return
    const current = node.data as Record<string, unknown>
    const changed = Object.entries(data).some(([k, v]) => current[k] !== v)
    if (!changed) return
    set({
      nodes: get().nodes.map((n) =>
        n.id === id ? { ...n, data: { ...n.data, ...data } } : n
      ),
    })
  },

  recordGateFailure: (nodeId, gateName) => {
    if (get().lastGateFailures.get(nodeId) === gateName) return
    const next = new Map(get().lastGateFailures)
    next.set(nodeId, gateName)
    set({ lastGateFailures: next })
  },
  clearGateFailure: (nodeId) => {
    if (!get().lastGateFailures.has(nodeId)) return
    const next = new Map(get().lastGateFailures)
    next.delete(nodeId)
    set({ lastGateFailures: next })
  },
  clearLastGateFailures: () => {
    set({ lastGateFailures: new Map() })
  },

  setNodeFlags: (nodeId, flags) => {
    const existing = get().nodeFlags.get(nodeId)
    // Shallow-equal check: same length and each flag matches by identity fields.
    if (
      existing !== undefined &&
      existing.length === flags.length &&
      existing.every(
        (f, i) =>
          f.gateName === flags[i]!.gateName &&
          f.severity === flags[i]!.severity &&
          f.failureMessage === flags[i]!.failureMessage &&
          f.actionTaken === flags[i]!.actionTaken
      )
    ) {
      return
    }
    const next = new Map(get().nodeFlags)
    next.set(nodeId, flags)
    set({ nodeFlags: next })
  },
  clearNodeFlags: () => {
    if (get().nodeFlags.size === 0) return
    set({ nodeFlags: new Map() })
  },

  updateEdgeData: (id, data) => {
    set({
      edges: get().edges.map((e) =>
        e.id === id ? { ...e, data: { ...e.data, ...data } } : e
      ),
      workflow: { ...get().workflow, isDirty: true },
    })
  },

  setNodes: (nodes) => {
    set({ nodes })
  },

  setEdges: (edges) => {
    set({ edges })
  },

  applyExternalGraph: (nodes, edges) => {
    set({
      nodes,
      edges,
      workflow: { ...get().workflow, isDirty: true },
    })
  },

  setWorkflow: (workflow) => {
    set({
      workflow: { ...workflow, isDirty: false },
    })
  },

  setWorkflowName: (name) => {
    set((s) => ({
      workflow: { ...s.workflow, name, isDirty: true },
    }))
  },

  markDirty: () => {
    set((s) => ({
      workflow: { ...s.workflow, isDirty: true },
    }))
  },

  markClean: () => {
    set((s) => ({
      workflow: { ...s.workflow, isDirty: false },
    }))
  },

  reset: () => {
    // Spread INITIAL_STATE so future slice additions are automatically reset,
    // then override nodes with a fresh trigger node (INITIAL_STATE.nodes is
    // created once at module load; createDefaultTriggerNode() gives a new UUID).
    set({
      ...INITIAL_STATE,
      nodes: [createDefaultTriggerNode()],
    })
  },
}))
