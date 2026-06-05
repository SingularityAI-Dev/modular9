'use client'

import { useState, useMemo } from 'react'
import type { CSSProperties } from 'react'
import { getSmoothStepPath, EdgeLabelRenderer, BaseEdge } from '@xyflow/react'
import type { EdgeProps } from '@xyflow/react'
import { Filter } from 'lucide-react'
import type { LookAheadEdgeData } from '@/lib/execution/look-ahead-filter'
import { useCanvasStore } from '@/lib/canvas/store'
import { useShallow } from 'zustand/react/shallow'
import { EdgeFilterPopover } from './edge-filter-popover'
import { EXECUTION_FLAG_COLORS, EDGE_ERROR_ACTIONS } from '@/lib/canvas/execution-flags'

/** Execution-time visual state for this edge. */
type EdgeState = 'idle' | 'flowing' | 'success' | 'error'

export function LookAheadEdge({
  id,
  source,
  target,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style,
  markerEnd,
  data,
}: EdgeProps) {
  const [popoverOpen, setPopoverOpen] = useState(false)

  // Narrow selector — rerenders only when this edge's own endpoint fields change
  const { sourceStatus, targetStatus, sourcePluginName, targetPluginName } = useCanvasStore(
    useShallow((s) => {
      const src = s.nodes.find((n) => n.id === source)
      const tgt = s.nodes.find((n) => n.id === target)
      return {
        sourceStatus: (src?.data as Record<string, unknown> | undefined)?.status as string | undefined,
        targetStatus: (tgt?.data as Record<string, unknown> | undefined)?.status as string | undefined,
        sourcePluginName: ((src?.data as Record<string, unknown> | undefined)?.pluginName as string | null) ?? null,
        targetPluginName: ((tgt?.data as Record<string, unknown> | undefined)?.pluginName as string | null) ?? null,
      }
    })
  )

  // Subscribe to target node flags — same array reference is kept by setNodeFlags
  // when flags are shallow-equal, so this selector is referentially stable.
  const targetFlags = useCanvasStore((s) => s.nodeFlags.get(target))

  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  })

  // Derive execution-time edge state.
  // Precedence: error > success > flowing > idle
  const edgeState: EdgeState = useMemo((): EdgeState => {
    const hasErrorAction =
      targetFlags !== undefined &&
      targetFlags.some(
        (f) => f.actionTaken !== null && EDGE_ERROR_ACTIONS.has(f.actionTaken)
      )

    if (targetStatus === 'error' || hasErrorAction) return 'error'
    if (
      targetStatus === 'complete' &&
      !hasErrorAction
    ) return 'success'
    if (sourceStatus === 'complete' && targetStatus === 'running') return 'flowing'
    return 'idle'
  }, [sourceStatus, targetStatus, targetFlags])

  // Merge incoming style with execution-time overrides
  const activeStyle = useMemo((): CSSProperties | undefined => {
    if (edgeState === 'idle') return style
    const base = style ?? {}
    if (edgeState === 'flowing') {
      return {
        ...base,
        stroke: EXECUTION_FLAG_COLORS.flow,
        strokeWidth: 2.4,
        filter: 'drop-shadow(0 0 4px #60a5faaa)',
      }
    }
    if (edgeState === 'success') {
      return {
        ...base,
        stroke: EXECUTION_FLAG_COLORS.success,
        strokeWidth: 2.4,
        filter: 'drop-shadow(0 0 5px #4ade8088)',
      }
    }
    // error
    return {
      ...base,
      stroke: EXECUTION_FLAG_COLORS.error,
      strokeWidth: 2.4,
      filter: 'drop-shadow(0 0 6px #ef444499)',
    }
  }, [edgeState, style])

  // Cast data using the double-cast pattern — React Flow types data as Record<string,unknown>
  const edgeData = data as unknown as LookAheadEdgeData | undefined

  const filterEnabled = edgeData?.filterEnabled ?? false
  const filterInstruction = edgeData?.filterInstruction ?? null
  const hasActiveFilter = filterEnabled && !!filterInstruction

  const togglePopover = () => setPopoverOpen((prev) => !prev)

  // Terminal states (success/error) trigger the one-shot pulse animation
  const isTerminal = edgeState === 'success' || edgeState === 'error'

  // Resolve the state color so currentColor in the drop-shadow keyframe is correct
  const stateColor =
    edgeState === 'success' ? EXECUTION_FLAG_COLORS.success
    : edgeState === 'error' ? EXECUTION_FLAG_COLORS.error
    : undefined

  return (
    <>
      {/* Visible edge path — group keyed by terminal edgeState so React remounts on
          success/error transition, allowing the one-shot .edge-state-pulse CSS
          animation to fire. Idle/flowing share 'static' to avoid needless remounts.
          color is set so currentColor in the drop-shadow keyframe resolves to the
          correct state color rather than inheriting body foreground (white). */}
      <g
        key={isTerminal ? edgeState : 'static'}
        className={isTerminal ? 'edge-state-pulse' : undefined}
        style={isTerminal ? { color: stateColor } : undefined}
      >
        <BaseEdge path={edgePath} markerEnd={markerEnd} style={activeStyle} />
      </g>

      {/* Flowing dash overlay — only rendered during 'flowing' state.
          The .edge-flow-dash class carries the animation; prefers-reduced-motion
          gate is in globals.css (animation is removed under reduced motion). */}
      {edgeState === 'flowing' && (
        <path
          d={edgePath}
          fill="none"
          stroke="#cfe6ff"
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeDasharray="2 14"
          opacity={0.85}
          className="edge-flow-dash"
          style={{ pointerEvents: 'none' }}
        />
      )}

      {/* Invisible wide stroke for larger click target */}
      <path
        d={edgePath}
        fill="none"
        stroke="transparent"
        strokeWidth={20}
        className="cursor-pointer"
        onClick={togglePopover}
      />

      <EdgeLabelRenderer>
        {/* Popover anchor + funnel badge — positioned at edge midpoint */}
        <div
          className="absolute pointer-events-all nodrag nopan"
          style={{
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
          }}
        >
          {/* Funnel icon badge — only shown when filter is active */}
          {hasActiveFilter && (
            <button
              className="flex size-5 items-center justify-center rounded-full bg-indigo-500/20 hover:bg-indigo-500/40 transition-colors"
              onClick={togglePopover}
              type="button"
              aria-label="Edit filter"
            >
              <Filter className="size-3 text-indigo-400" />
            </button>
          )}

          {/* Popover — anchored at midpoint, opens on edge click or badge click */}
          <EdgeFilterPopover
            edgeId={id}
            filterInstruction={filterInstruction}
            filterEnabled={filterEnabled}
            sourcePluginName={sourcePluginName}
            targetPluginName={targetPluginName}
            open={popoverOpen}
            onOpenChange={setPopoverOpen}
          />
        </div>
      </EdgeLabelRenderer>
    </>
  )
}
