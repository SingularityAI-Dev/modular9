import { create } from 'zustand'
import { applyNodeChanges, applyEdgeChanges, addEdge } from '@xyflow/react'
import type { Node, Edge, OnNodesChange, OnEdgesChange, OnConnect } from '@xyflow/react'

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

  // Edge mutation actions
  updateEdgeData: (id: string, data: Partial<Record<string, unknown>>) => void

  // Bulk set (for workflow load)
  setNodes: (nodes: Node[]) => void
  setEdges: (edges: Edge[]) => void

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
}

export const useCanvasStore = create<CanvasStore>((set, get) => ({
  ...INITIAL_STATE,

  // NOTE (Pitfall 5): onNodesChange does NOT set isDirty.
  // Position-change events fire continuously during drag.
  // Callers should invoke markDirty() from onNodeDragStop in the canvas shell.
  onNodesChange: (changes) => {
    set({ nodes: applyNodeChanges(changes, get().nodes) })
  },

  // Edge changes (delete, reconnect) are always intentional — mark dirty
  onEdgesChange: (changes) => {
    set({
      edges: applyEdgeChanges(changes, get().edges),
      workflow: { ...get().workflow, isDirty: true },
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
