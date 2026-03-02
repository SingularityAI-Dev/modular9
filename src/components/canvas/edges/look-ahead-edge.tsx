'use client'

import { useState, useMemo } from 'react'
import { getSmoothStepPath, EdgeLabelRenderer, BaseEdge } from '@xyflow/react'
import type { EdgeProps } from '@xyflow/react'
import { Filter } from 'lucide-react'
import type { LookAheadEdgeData } from '@/lib/execution/look-ahead-filter'
import { useCanvasStore } from '@/lib/canvas/store'
import { useShallow } from 'zustand/react/shallow'
import { EdgeFilterPopover } from './edge-filter-popover'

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

  // Look up source/target plugin names for contextual placeholder
  const nodes = useCanvasStore(useShallow((s) => s.nodes))
  const { sourcePluginName, targetPluginName } = useMemo(() => {
    const srcNode = nodes.find((n) => n.id === source)
    const tgtNode = nodes.find((n) => n.id === target)
    return {
      sourcePluginName: (srcNode?.data as Record<string, unknown>)?.pluginName as string | null ?? null,
      targetPluginName: (tgtNode?.data as Record<string, unknown>)?.pluginName as string | null ?? null,
    }
  }, [nodes, source, target])

  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  })

  // Cast data using the double-cast pattern — React Flow types data as Record<string,unknown>
  const edgeData = data as unknown as LookAheadEdgeData | undefined

  const filterEnabled = edgeData?.filterEnabled ?? false
  const filterInstruction = edgeData?.filterInstruction ?? null
  const hasActiveFilter = filterEnabled && !!filterInstruction

  const togglePopover = () => setPopoverOpen((prev) => !prev)

  return (
    <>
      {/* Visible edge path */}
      <BaseEdge path={edgePath} markerEnd={markerEnd} style={style} />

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
