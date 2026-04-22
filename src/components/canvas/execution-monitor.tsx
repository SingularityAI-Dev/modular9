'use client'

import { useEffect } from 'react'
import { X, RotateCcw } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { ExecutionStreamResult } from '@/hooks/use-execution-stream'
import { ExecutionCard } from './execution-card'
import { EdgeFilterCard } from './edges/edge-filter-card'
// TraceInspector is rendered inside ExecutionCard — no direct import needed here

// ---------------------------------------------------------------------------
// Token cost estimation (approximate — for UI display only)
// ---------------------------------------------------------------------------

/**
 * Approximate cost in USD given token counts.
 * Defaults to OpenAI gpt-4o-mini pricing when model is unknown.
 * - OpenAI: input $0.15/1M, output $0.60/1M
 */
function estimateCost(prompt: number, completion: number): string {
  const inputCost = (prompt / 1_000_000) * 0.15
  const outputCost = (completion / 1_000_000) * 0.60
  const total = inputCost + outputCost
  if (total === 0) return ''
  return `~$${total.toFixed(4)}`
}

// ---------------------------------------------------------------------------
// Status badge
// ---------------------------------------------------------------------------

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  idle: { label: 'Idle', className: 'bg-muted text-muted-foreground' },
  connecting: { label: 'Connecting…', className: 'bg-yellow-500/20 text-yellow-300' },
  running: { label: 'Running', className: 'bg-blue-500/20 text-blue-300 animate-pulse' },
  complete: { label: 'Complete', className: 'bg-green-500/20 text-green-300' },
  error: { label: 'Error', className: 'bg-red-500/20 text-red-300' },
  cancelled: { label: 'Cancelled', className: 'bg-muted text-muted-foreground' },
}

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface ExecutionMonitorProps {
  /** Execution stream data — lifted from CanvasShell so both monitor and output renderer share it */
  stream: ExecutionStreamResult
  onClose: () => void
  /**
   * Called whenever the active (currently-executing) node changes.
   * Used by CanvasShell to auto-pan the canvas to center the active node.
   */
  onCurrentNodeChange?: (nodeId: string | null) => void
  /**
   * Called when a node's execution status changes.
   * Used by CanvasShell to update node data in the canvas store.
   */
  onNodeStatusChange?: (nodeId: string, status: 'running' | 'complete' | 'error') => void
  /**
   * Called when the run reaches a terminal state (complete, error, cancelled).
   * Used by CanvasShell to clear the executing state so the toolbar shows Run again.
   */
  onRunEnd?: () => void
  /**
   * Phase 32: Called when the user clicks Retry on a failed node.
   * Used by CanvasShell to create a retry run.
   */
  onRetryNode?: (nodeId: string) => void
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/**
 * ExecutionMonitor
 *
 * Bottom resizable panel showing a real-time timeline of execution cards.
 * Connects to the SSE stream via useExecutionStream when runId is provided.
 *
 * Timeline interleaves node cards and edge filter cards in SSE event order,
 * so filter activity appears between the upstream and downstream node cards.
 *
 * Layout: VS Code terminal-style bottom panel with header + scrollable node log timeline.
 */
export function ExecutionMonitor({
  stream,
  onClose,
  onCurrentNodeChange,
  onNodeStatusChange,
  onRunEnd,
  onRetryNode,
}: ExecutionMonitorProps) {
  const {
    status,
    nodeLogsArray,
    nodeLogs,
    edgeFilterLogs,
    timelineOrder,
    currentNodeId,
    totalTokens,
    lookAheadTokens,
    error,
    traceData,
    reconnecting,
  } = stream

  // Bubble currentNodeId changes to CanvasShell for auto-pan
  useEffect(() => {
    onCurrentNodeChange?.(currentNodeId)
  }, [currentNodeId, onCurrentNodeChange])

  // Bubble node status changes to CanvasShell to update canvas store
  useEffect(() => {
    for (const log of nodeLogsArray) {
      if (log.status === 'running' || log.status === 'complete' || log.status === 'error') {
        onNodeStatusChange?.(log.nodeId, log.status)
      }
    }
  }, [nodeLogsArray, onNodeStatusChange])

  // Notify parent when run reaches a terminal state
  useEffect(() => {
    if (status === 'complete' || status === 'error' || status === 'cancelled') {
      onRunEnd?.()
    }
  }, [status, onRunEnd])

  // eslint-disable-next-line security/detect-object-injection -- status is a typed string from server events, not user-controlled
  const badge = STATUS_BADGE[status] ?? STATUS_BADGE.idle

  // Combined token counts: node tokens + look-ahead filter tokens
  const nodeTotalCount = totalTokens.prompt + totalTokens.completion
  const filterTotalCount = lookAheadTokens.prompt + lookAheadTokens.completion
  const combinedTotalCount = nodeTotalCount + filterTotalCount

  // Build cost display string
  let costDisplay = ''
  if (combinedTotalCount > 0) {
    const nodeCost = estimateCost(totalTokens.prompt, totalTokens.completion)
    const filterCost = estimateCost(lookAheadTokens.prompt, lookAheadTokens.completion)
    if (filterTotalCount > 0) {
      costDisplay = `${nodeTotalCount.toLocaleString()} node + ${filterTotalCount.toLocaleString()} filter = ${combinedTotalCount.toLocaleString()} tokens`
      const hasNodeCost = nodeCost !== ''
      const hasFilterCost = filterCost !== ''
      if (hasNodeCost || hasFilterCost) {
        const parts: string[] = []
        if (hasNodeCost) parts.push(nodeCost)
        if (hasFilterCost) parts.push(`${filterCost} filter`)
        costDisplay += ` (${parts.join(', ')})`
      }
    } else {
      costDisplay = `Total: ${nodeTotalCount.toLocaleString()} tokens${nodeCost ? ` (${nodeCost})` : ''}`
    }
  }

  // Whether the timeline has any items to render
  const hasTimelineItems = timelineOrder.length > 0

  return (
    <div className="flex h-full flex-col overflow-hidden bg-background">
      {/* Header bar */}
      <div className="flex h-8 shrink-0 items-center justify-between border-b border-border px-3">
        {/* Left: title + status badge */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-foreground">Execution Monitor</span>
          <span
            className={cn(
              'rounded px-1.5 py-0.5 text-[10px] font-medium',
              badge.className
            )}
          >
            {badge.label}
          </span>
          {reconnecting && (
            <span className="text-[10px] text-amber-400 animate-pulse">
              Reconnecting…
            </span>
          )}
        </div>

        {/* Center: running total tokens (node + filter) */}
        {combinedTotalCount > 0 && (
          <span className="text-xs text-muted-foreground">{costDisplay}</span>
        )}

        {/* Right: close button */}
        <button
          type="button"
          className="rounded p-0.5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          onClick={onClose}
          title="Close monitor"
          aria-label="Close execution monitor"
        >
          <X className="size-3.5" />
        </button>
      </div>

      {/* Timeline body */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {!hasTimelineItems ? (
          <div className="flex h-full items-center justify-center">
            <p className="text-xs text-muted-foreground select-none">
              {status === 'idle' || status === 'connecting'
                ? 'Click Run to execute workflow'
                : 'No node activity yet…'}
            </p>
          </div>
        ) : (
          timelineOrder.map((item) => {
            if (item.type === 'node') {
              const log = nodeLogs.get(item.nodeId)
              if (!log) return null
              return (
                <ExecutionCard
                  key={`node-${item.nodeId}`}
                  nodeLog={log}
                  isActive={item.nodeId === currentNodeId}
                  trace={traceData.get(item.nodeId)}
                  onRetry={onRetryNode}
                />
              )
            }
            if (item.type === 'edge') {
              const log = edgeFilterLogs.get(item.edgeId)
              if (!log) return null
              return (
                <EdgeFilterCard
                  key={`edge-${item.edgeId}`}
                  edgeId={log.edgeId}
                  sourceNodeId={log.sourceNodeId}
                  targetNodeId={log.targetNodeId}
                  rawInput={log.rawInput}
                  filteredOutput={log.filteredOutput}
                  tokens={log.tokens}
                  fromCache={log.fromCache}
                />
              )
            }
            return null
          })
        )}

        {/* Run-level error */}
        {status === 'error' && error && (
          <div className="flex items-center gap-2 rounded border border-red-800/40 bg-red-950/30 px-3 py-2 text-xs text-red-300">
            <div className="flex-1">
              <span className="font-semibold">Run failed: </span>
              {error}
            </div>
            {onRetryNode && (
              <button
                type="button"
                className="shrink-0 flex items-center gap-1 rounded bg-red-500/20 px-2 py-1 text-[10px] font-medium text-red-300 hover:bg-red-500/30 hover:text-red-200 transition-colors"
                onClick={() => {
                  // Find the failed node from the logs
                  const failedNode = nodeLogsArray.find((l) => l.status === 'error')
                  if (failedNode) onRetryNode(failedNode.nodeId)
                }}
                title="Retry from the failed node"
              >
                <RotateCcw className="size-2.5" />
                Retry
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
