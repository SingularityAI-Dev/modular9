'use client'

// Applies the pure deriveFlagSync result to the canvas store so LogicBadge
// and the node flag strips subscribe via the store instead of prop drilling.
// Reset fires on activeRunId change (synchronously, before traceData arrives)
// so a new run never races the derive effect below.

import { useEffect } from 'react'
import { useCanvasStore } from '@/lib/canvas/store'
import { deriveFlagSync } from '@/lib/canvas/execution-flag-sync'
import type { ExecutionStreamResult } from '@/hooks/use-execution-stream'

export function useExecutionFlagSync(
  stream: Pick<ExecutionStreamResult, 'traceData' | 'nodeLogsArray'>,
  activeRunId: string | null,
) {
  const recordGateFailure = useCanvasStore((s) => s.recordGateFailure)
  const clearGateFailure = useCanvasStore((s) => s.clearGateFailure)
  const clearLastGateFailures = useCanvasStore((s) => s.clearLastGateFailures)
  const setNodeFlags = useCanvasStore((s) => s.setNodeFlags)
  const clearNodeFlags = useCanvasStore((s) => s.clearNodeFlags)

  // New run starting: reset all prior gate failures and node flags.
  useEffect(() => {
    clearLastGateFailures()
    clearNodeFlags()
  }, [activeRunId, clearLastGateFailures, clearNodeFlags])

  useEffect(() => {
    const { nodeFlags } = useCanvasStore.getState()
    const { gateFailures, flags } = deriveFlagSync({
      traceData: stream.traceData,
      nodeLogs: stream.nodeLogsArray,
      previouslyFlagged: nodeFlags.keys(),
    })
    for (const [nodeId, gateName] of gateFailures) {
      if (gateName) {
        recordGateFailure(nodeId, gateName)
      } else {
        clearGateFailure(nodeId)
      }
    }
    // Write the complete desired state, including empty arrays so cleared
    // states propagate and stale flags are removed (store no-ops on equality).
    for (const [nodeId, flags_] of flags) {
      setNodeFlags(nodeId, flags_)
    }
  }, [stream.traceData, stream.nodeLogsArray, recordGateFailure, clearGateFailure, setNodeFlags])
}
