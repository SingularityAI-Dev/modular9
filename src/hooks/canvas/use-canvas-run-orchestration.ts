'use client'

// Run lifecycle + execution monitor panel state for the canvas shell:
// activeRunId/runActive/currentNodeId/runJustCompleted, monitor open/height
// with drag-resize, and the run/stop/end/retry/close handlers. Retry errors
// surface as sonner toasts (replaced window.alert, 2026-08 remediation).

import { useState, useRef, useCallback, type RefObject } from 'react'
import { toast } from 'sonner'
import { useCanvasStore } from '@/lib/canvas/store'

const MIN_MONITOR_HEIGHT = 80
const MAX_MONITOR_RATIO = 0.75
const DEFAULT_MONITOR_HEIGHT = 280

export function useCanvasRunOrchestration(shellRef: RefObject<HTMLDivElement | null>) {
  const [monitorOpen, setMonitorOpen] = useState(false)
  const [monitorHeight, setMonitorHeight] = useState(DEFAULT_MONITOR_HEIGHT)
  const [activeRunId, setActiveRunId] = useState<string | null>(null)
  const [runActive, setRunActive] = useState(false)
  const [currentNodeId, setCurrentNodeId] = useState<string | null>(null)
  const [runJustCompleted, setRunJustCompleted] = useState(false)

  const handleRun = useCallback((runId: string) => {
    setActiveRunId(runId)
    setRunActive(true)
    setMonitorOpen(true)
    setRunJustCompleted(false)
  }, [])

  const handleStop = useCallback(() => {
    // Optimistic UI: flip the toolbar back to "Run" immediately on confirm,
    // independent of SSE delivery. The SSE run:cancelled event (from cancel
    // route, or worker as backup) still arrives and triggers handleRunEnd
    // for terminal-state bookkeeping (runJustCompleted etc.).
    setRunActive(false)
    setCurrentNodeId(null)
  }, [])

  // Called by ExecutionMonitor when the run reaches a terminal state.
  // Clears runActive so the toolbar switches from Stop back to Run.
  // activeRunId is kept so the monitor can still display results.
  const handleRunEnd = useCallback(() => {
    setRunActive(false)
    setCurrentNodeId(null)
    setRunJustCompleted(true)
  }, [])

  // Phase 32: Retry a failed node — calls the retry API and starts a new run.
  // Ref avoids a stale activeRunId closure without re-creating the callback.
  const activeRunIdRef = useRef(activeRunId)
  activeRunIdRef.current = activeRunId

  const handleRetryNode = useCallback(async (nodeId: string) => {
    const runId = activeRunIdRef.current
    if (!runId) {
      toast.error('Cannot retry — no active run. Run the workflow first.')
      return
    }
    try {
      const res = await fetch(`/api/executions/${runId}/retry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nodeId }),
      })
      if (!res.ok) {
        const text = await res.text()
        console.error('[CanvasShell] Retry failed:', res.status, text)
        toast.error(`Retry failed (${res.status})`)
        return
      }
      const data = (await res.json()) as { runId: string }
      // Start the new retry run
      setActiveRunId(data.runId)
      setRunActive(true)
      setMonitorOpen(true)
      setRunJustCompleted(false)
    } catch (err) {
      console.error('[CanvasShell] Retry request failed:', err)
      toast.error(`Retry request failed: ${err instanceof Error ? err.message : String(err)}`)
    }
  }, []) // No deps — uses ref for activeRunId

  const handleMonitorClose = useCallback(() => {
    setMonitorOpen(false)
    setActiveRunId(null)
    setRunActive(false)
    setCurrentNodeId(null)
  }, [])

  // Called by ExecutionMonitor when the active (currently-executing) node changes.
  // Drives auto-pan in CanvasFlowArea.
  const handleCurrentNodeChange = useCallback((nodeId: string | null) => {
    setCurrentNodeId(nodeId)
  }, [])

  // Called by ExecutionMonitor when a node's status changes via SSE events.
  // Runtime variant: status is not part of the definition, must not mark
  // dirty, and the store no-ops when the status is unchanged.
  const handleNodeStatusChange = useCallback(
    (nodeId: string, status: 'running' | 'complete' | 'error') => {
      useCanvasStore.getState().updateNodeRuntimeData(nodeId, { status })
    },
    []
  )

  // Drag-to-resize handler: deltaY > 0 means drag up = grow monitor
  const handleMonitorDrag = useCallback((deltaY: number) => {
    setMonitorHeight((prev) => {
      const shellHeight = shellRef.current?.clientHeight ?? 600
      const maxHeight = shellHeight * MAX_MONITOR_RATIO
      const next = prev + deltaY
      return Math.max(MIN_MONITOR_HEIGHT, Math.min(maxHeight, next))
    })
  }, [shellRef])

  return {
    monitorOpen,
    monitorHeight,
    activeRunId,
    runActive,
    currentNodeId,
    runJustCompleted,
    handleRun,
    handleStop,
    handleRunEnd,
    handleRetryNode,
    handleMonitorClose,
    handleCurrentNodeChange,
    handleNodeStatusChange,
    handleMonitorDrag,
  }
}
