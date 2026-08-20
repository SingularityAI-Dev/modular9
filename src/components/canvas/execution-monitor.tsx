'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { X, RotateCcw, Flag } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useCanvasStore } from '@/lib/canvas/store'
import { EXECUTION_FLAG_COLORS } from '@/lib/canvas/execution-flags'
import type { NodeFlag } from '@/lib/canvas/execution-flags'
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
// Flags strip
// ---------------------------------------------------------------------------

interface FlagRow {
  nodeId: string
  nodeName: string
  gateName: string
  failureMessage: string | null
  actionTaken: string | null
  severity: NodeFlag['severity']
}

interface FlagsStripProps {
  rows: FlagRow[]
  onFocusNode?: (nodeId: string) => void
}

function FlagsStrip({ rows, onFocusNode }: FlagsStripProps) {
  const criticalCount = rows.filter((r) => r.severity === 'critical').length
  const warningCount = rows.length - criticalCount
  const hasCritical = criticalCount > 0

  // Default: expanded when any critical, collapsed otherwise
  const [expanded, setExpanded] = useState(hasCritical)

  // Auto-expand when a critical flag arrives after mount (flags stream in mid-run)
  const prevHasCritical = useRef(hasCritical)
  useEffect(() => {
    if (hasCritical && !prevHasCritical.current) setExpanded(true)
    prevHasCritical.current = hasCritical
  }, [hasCritical])

  // Sort: critical-first
  const sorted = useMemo(
    () =>
      [...rows].sort((a, b) => {
        if (a.severity === b.severity) return 0
        return a.severity === 'critical' ? -1 : 1
      }),
    [rows]
  )

  // Hooks above must run on every render; rows starts empty and fills mid-run,
  // so an early return above them changes the hook count and crashes React.
  if (rows.length === 0) return null

  const summaryColor = hasCritical ? EXECUTION_FLAG_COLORS.error : EXECUTION_FLAG_COLORS.warning
  const summaryBg = hasCritical ? 'bg-red-500/10' : 'bg-amber-500/10'
  const summaryBorder = hasCritical ? 'border-red-800/30' : 'border-amber-800/30'

  const summaryParts: string[] = []
  if (criticalCount > 0) summaryParts.push(`${criticalCount} critical`)
  if (warningCount > 0) summaryParts.push(`${warningCount} warning${warningCount !== 1 ? 's' : ''}`)

  return (
    <div className={cn('shrink-0 border-b border-border text-xs', summaryBg, summaryBorder)}>
      {/* Summary toggle row */}
      <button
        type="button"
        className="flex w-full items-center gap-1.5 px-3 py-1 hover:bg-muted/40 transition-colors text-left"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
      >
        <Flag className="size-3 shrink-0" style={{ color: summaryColor }} aria-hidden />
        <span className="font-medium" style={{ color: summaryColor }}>
          {rows.length} flag{rows.length !== 1 ? 's' : ''}
        </span>
        <span className="text-muted-foreground">({summaryParts.join(', ')})</span>
        <span className="ml-auto text-muted-foreground">{expanded ? '▲' : '▼'}</span>
      </button>

      {/* Expanded list */}
      {expanded && (
        <div className="max-h-[160px] overflow-y-auto border-t border-border/50">
          {sorted.map((row, i) => {
            const dotColor = row.severity === 'critical' ? EXECUTION_FLAG_COLORS.error : EXECUTION_FLAG_COLORS.warning
            const displayMessage = row.failureMessage
              ? row.failureMessage.length > 80
                ? row.failureMessage.slice(0, 80) + '…'
                : row.failureMessage
              : null
            return (
              <button
                key={`${row.nodeId}-${row.gateName}-${i}`}
                type="button"
                className="flex w-full items-center gap-2 px-3 py-1.5 hover:bg-muted/40 transition-colors text-left"
                onClick={() => onFocusNode?.(row.nodeId)}
                aria-label={`Focus node ${row.nodeName}: ${row.gateName} ${row.severity}`}
              >
                {/* Severity dot */}
                <span
                  className="size-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: dotColor }}
                />
                {/* Node name */}
                <span className="font-medium text-foreground truncate shrink-0 max-w-[80px]">
                  {row.nodeName}
                </span>
                {/* Gate name */}
                <span className="text-muted-foreground truncate shrink-0 max-w-[80px]">
                  {row.gateName}
                </span>
                {/* Failure message */}
                {displayMessage && (
                  <span
                    className="text-muted-foreground truncate flex-1"
                    title={row.failureMessage ?? undefined}
                  >
                    {displayMessage}
                  </span>
                )}
                {/* actionTaken badge */}
                {row.actionTaken && (
                  <span className="shrink-0 rounded bg-muted px-1 py-px font-mono text-[9px] text-muted-foreground">
                    {row.actionTaken}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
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
// Running total line: node tokens + look-ahead filter tokens with cost
// estimates when a rate is known.
function buildCostDisplay(
  totalTokens: { prompt: number; completion: number },
  lookAheadTokens: { prompt: number; completion: number },
): string {
  const nodeTotalCount = totalTokens.prompt + totalTokens.completion
  const filterTotalCount = lookAheadTokens.prompt + lookAheadTokens.completion
  const combinedTotalCount = nodeTotalCount + filterTotalCount
  if (combinedTotalCount === 0) return ''
  const nodeCost = estimateCost(totalTokens.prompt, totalTokens.completion)
  if (filterTotalCount === 0) {
    return `Total: ${nodeTotalCount.toLocaleString()} tokens${nodeCost ? ` (${nodeCost})` : ''}`
  }
  const filterCost = estimateCost(lookAheadTokens.prompt, lookAheadTokens.completion)
  let display = `${nodeTotalCount.toLocaleString()} node + ${filterTotalCount.toLocaleString()} filter = ${combinedTotalCount.toLocaleString()} tokens`
  const parts: string[] = []
  if (nodeCost !== '') parts.push(nodeCost)
  if (filterCost !== '') parts.push(`${filterCost} filter`)
  if (parts.length > 0) display += ` (${parts.join(', ')})`
  return display
}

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

  // Subscribe to nodeFlags from the canvas store
  const nodeFlags = useCanvasStore((s) => s.nodeFlags)

  // Flatten nodeFlags → FlagRow[], resolving nodeName from stream.nodeLogs
  const flagRows = useMemo<FlagRow[]>(() => {
    const rows: FlagRow[] = []
    nodeFlags.forEach((flags, nodeId) => {
      const nodeName = nodeLogs.get(nodeId)?.nodeName ?? nodeId
      for (const flag of flags) {
        rows.push({
          nodeId,
          nodeName,
          gateName: flag.gateName,
          failureMessage: flag.failureMessage,
          actionTaken: flag.actionTaken,
          severity: flag.severity,
        })
      }
    })
    return rows
  }, [nodeFlags, nodeLogs])

   
  const badge = STATUS_BADGE[status] ?? STATUS_BADGE.idle

  // Combined token counts: node tokens + look-ahead filter tokens
  const nodeTotalCount = totalTokens.prompt + totalTokens.completion
  const filterTotalCount = lookAheadTokens.prompt + lookAheadTokens.completion
  const combinedTotalCount = nodeTotalCount + filterTotalCount

  const costDisplay = buildCostDisplay(totalTokens, lookAheadTokens)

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

      {/* Flags strip — between header and timeline, only when flags exist */}
      <FlagsStrip rows={flagRows} onFocusNode={onCurrentNodeChange} />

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
