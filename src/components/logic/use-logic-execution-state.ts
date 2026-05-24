'use client'

import { useCanvasStore } from '@/lib/canvas/store'
import type { SpecialistNodeData } from '@/components/canvas/nodes/specialist-node'

export type LogicExecutionState = 'idle' | 'running' | 'failed'

export interface LogicExecutionSummary {
  state: LogicExecutionState
  failedGateName: string | null
}

/**
 * Derives the badge runtime overlay state for a single node.
 * - 'running' when the node's status is currently 'running'
 * - 'failed' when a gate failed during the most recent trace and the node isn't currently running
 * - 'idle' otherwise
 *
 * Return value is a fresh object on every call (not reference-stable).
 * Consumers should not rely on referential equality for memoization.
 */
export function useLogicExecutionState(
  nodeId: string,
  nodeStatus: SpecialistNodeData['status'] | undefined,
): LogicExecutionSummary {
  const failedGate = useCanvasStore((s) => s.lastGateFailures.get(nodeId) ?? null)
  if (nodeStatus === 'running') {
    return { state: 'running', failedGateName: null }
  }
  if (failedGate) {
    return { state: 'failed', failedGateName: failedGate }
  }
  return { state: 'idle', failedGateName: null }
}
