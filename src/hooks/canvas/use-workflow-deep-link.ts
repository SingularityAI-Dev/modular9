'use client'

// Open a workflow addressed by ?workflowId= (import flow navigates here).
// Runs once per param value; loads the same neutral state as WorkflowList,
// then drops the param so refresh/back does not re-trigger the load.

import { useEffect } from 'react'
import type { Node, Edge } from '@xyflow/react'
import { useCanvasStore, stripRuntimeNodeState } from '@/lib/canvas/store'

export function useWorkflowDeepLink(workflowIdParam: string | null, onLoaded: () => void) {
  useEffect(() => {
    if (!workflowIdParam) return
    let stale = false
    ;(async () => {
      try {
        const { loadWorkflow } = await import('@/actions/workflows')
        const result = await loadWorkflow(workflowIdParam)
        if (stale) return
        const canvas = result.canvas as { nodes: Node[]; edges: Edge[] } | null
        const store = useCanvasStore.getState()
        store.setNodes(stripRuntimeNodeState(canvas?.nodes ?? []))
        store.setEdges(canvas?.edges ?? [])
        store.clearNodeFlags()
        store.clearLastGateFailures()
        store.setWorkflow({ id: result.id, name: result.name })
        store.markClean()
        onLoaded()
        window.history.replaceState({}, '', '/canvas')
      } catch (err) {
        console.error('[CanvasShell] Failed to open ?workflowId= workflow:', err)
      }
    })()
    return () => {
      stale = true
    }
    // onLoaded is a stable setState-wrapping callback; the load must key on
    // the param only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workflowIdParam])
}
