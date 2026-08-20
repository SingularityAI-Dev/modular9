'use client'

import { useState, useMemo, memo } from 'react'
import type { CSSProperties } from 'react'
import { getSmoothStepPath, EdgeLabelRenderer, BaseEdge } from '@xyflow/react'
import type { EdgeProps } from '@xyflow/react'
import { Filter } from 'lucide-react'
import type { LookAheadEdgeData } from '@/lib/execution/look-ahead-filter'
import { useCanvasStore } from '@/lib/canvas/store'
import { useShallow } from 'zustand/react/shallow'
import { EdgeFilterPopover } from './edge-filter-popover'
import { EXECUTION_FLAG_COLORS, EDGE_ERROR_ACTIONS } from '@/lib/canvas/execution-flags'
import { CONNECTOR_IDS } from '@/lib/plugins/packs'

/** Execution-time visual state for this edge. */
type EdgeState = 'idle' | 'flowing' | 'complete' | 'success' | 'error'

// Endpoint fields this edge renders from, selected narrowly so the edge only
// rerenders when its own endpoints change.
function selectEdgeEndpoints(
  s: { nodes: Array<{ id: string; data?: unknown }>; edges: Array<{ source: string }> },
  source: string,
  target: string,
) {
  const src = s.nodes.find((n) => n.id === source)
  const tgt = s.nodes.find((n) => n.id === target)
  const srcData = src?.data as Record<string, unknown> | undefined
  const tgtData = tgt?.data as Record<string, unknown> | undefined
  const targetPluginId = (tgtData?.pluginId as string | undefined) ?? null
  return {
    sourceStatus: srcData?.status as string | undefined,
    targetStatus: tgtData?.status as string | undefined,
    sourcePluginName: (srcData?.pluginName as string | null) ?? null,
    targetPluginName: (tgtData?.pluginName as string | null) ?? null,
    // Same identification specialist-node.tsx uses for isConnectorNode —
    // connectors are specialist nodes whose pluginId is in CONNECTOR_IDS.
    // TERMINAL additionally requires the node to be a sink (no outgoing
    // edges): a source connector (e.g. GitHub Read Files feeding the
    // pipeline) must not get a green completion edge — green/red marks
    // the final output only.
    targetIsTerminalConnector:
      !!targetPluginId &&
      CONNECTOR_IDS.includes(targetPluginId) &&
      !s.edges.some((e) => e.source === target),
  }
}

// memo: parity with the three node types (all memoized). Edges re-render per
// canvas commit otherwise, and this one runs a store subscription + path math.
export const LookAheadEdge = memo(function LookAheadEdge({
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
  const { sourceStatus, targetStatus, sourcePluginName, targetPluginName, targetIsTerminalConnector } = useCanvasStore(
    useShallow((s) => selectEdgeEndpoints(s, source, target))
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
  // Precedence: error > success > flowing > complete > idle.
  // success/error are reserved for terminal edges — those whose target is an
  // output connector with no outgoing edges (a sink), resolved per-connector
  // so one sink can be green while another is red. Source/intermediate
  // connectors and all specialist edges settle to SOLID blue once both ends
  // complete ('complete'), so the traversed path stays visible after the run;
  // strip-on-load resets statuses to 'idle', returning everything to grey.
  const edgeState: EdgeState = useMemo((): EdgeState => {
    if (targetIsTerminalConnector) {
      const hasErrorAction =
        targetFlags !== undefined &&
        targetFlags.some(
          (f) => f.actionTaken !== null && EDGE_ERROR_ACTIONS.has(f.actionTaken)
        )

      if (targetStatus === 'error' || hasErrorAction) return 'error'
      if (targetStatus === 'complete') return 'success'
    }
    if (sourceStatus === 'complete' && targetStatus === 'running') return 'flowing'
    if (sourceStatus === 'complete' && targetStatus === 'complete') return 'complete'
    return 'idle'
  }, [sourceStatus, targetStatus, targetFlags, targetIsTerminalConnector])

  // Merge incoming style with execution-time overrides — flat solid strokes, no glow
  const activeStyle = useMemo((): CSSProperties | undefined => {
    if (edgeState === 'idle') return style
    const base = style ?? {}
    // flowing carries the animated dash overlay on top at full strength;
    // settled states (complete blue, terminal green/red) render at half
    // opacity so the at-rest record of the run reads quieter than live flow
    if (edgeState === 'flowing') {
      return {
        ...base,
        stroke: EXECUTION_FLAG_COLORS.flow,
        strokeWidth: 2.4,
      }
    }
    if (edgeState === 'complete') {
      return {
        ...base,
        stroke: EXECUTION_FLAG_COLORS.flow,
        strokeWidth: 2.4,
        strokeOpacity: 0.5,
      }
    }
    if (edgeState === 'success') {
      return {
        ...base,
        stroke: EXECUTION_FLAG_COLORS.success,
        strokeWidth: 2.4,
        strokeOpacity: 0.5,
      }
    }
    // error
    return {
      ...base,
      stroke: EXECUTION_FLAG_COLORS.error,
      strokeWidth: 2.4,
      strokeOpacity: 0.5,
    }
  }, [edgeState, style])

  // Cast data using the double-cast pattern — React Flow types data as Record<string,unknown>
  const edgeData = data as unknown as LookAheadEdgeData | undefined

  const filterEnabled = edgeData?.filterEnabled ?? false
  const filterInstruction = edgeData?.filterInstruction ?? null
  const hasActiveFilter = filterEnabled && !!filterInstruction

  const togglePopover = () => setPopoverOpen((prev) => !prev)

  return (
    <>
      {/* Visible edge path — flat solid stroke, state color via activeStyle, no glow */}
      <BaseEdge path={edgePath} markerEnd={markerEnd} style={activeStyle} />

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
})
