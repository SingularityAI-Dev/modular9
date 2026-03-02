'use client'

import { useCallback } from 'react'
import { Popover, PopoverContent, PopoverAnchor } from '@/components/ui/popover'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { useCanvasStore } from '@/lib/canvas/store'

export interface EdgeFilterPopoverProps {
  edgeId: string
  filterInstruction: string | null
  filterEnabled: boolean
  sourcePluginName: string | null
  targetPluginName: string | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** Generate a contextual placeholder based on source → target plugins */
function getFilterPlaceholder(source: string | null, target: string | null): string {
  const src = source ?? 'source'
  const tgt = target ?? 'target'

  const hints: Record<string, string> = {
    'Data Analyst': 'structured data, tables, or query results',
    'Marketing': 'messaging, campaign details, or audience insights',
    'Sales': 'deal context, prospect info, or pipeline data',
    'Productivity': 'tasks, action items, or deadlines',
    'Finance': 'financial figures, reconciliation data, or variances',
    'Legal': 'contract terms, compliance requirements, or risk flags',
    'Engineering': 'technical specs, code references, or architecture details',
    'Design': 'design specs, accessibility findings, or UX copy',
    'Customer Support': 'ticket details, customer context, or resolution steps',
    'Human Resources': 'employee data, policy references, or org details',
    'Operations': 'process metrics, resource plans, or vendor details',
    'Product Management': 'feature specs, metrics, or roadmap priorities',
    'Bio Research': 'experimental data, analysis results, or protocols',
    'Enterprise Search': 'search results, document excerpts, or knowledge summaries',
  }

  const tgtHint = hints[tgt]
  if (tgtHint) {
    return `Filter ${src} output to pass only ${tgtHint} relevant to ${tgt}`
  }
  return `Filter ${src} output to pass only what ${tgt} needs`
}

export function EdgeFilterPopover({
  edgeId,
  filterInstruction,
  filterEnabled,
  sourcePluginName,
  targetPluginName,
  open,
  onOpenChange,
}: EdgeFilterPopoverProps) {
  const handleInstructionChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      const value = e.target.value
      const update: Record<string, unknown> = { filterInstruction: value || null }

      // Auto-enable: if user types a non-empty instruction and filter is currently disabled,
      // automatically enable it — common flow: click edge, type instruction, done.
      if (value && !filterEnabled) {
        update.filterEnabled = true
      }

      useCanvasStore.getState().updateEdgeData(edgeId, update)
    },
    [edgeId, filterEnabled]
  )

  const handleToggle = useCallback(
    (checked: boolean) => {
      useCanvasStore.getState().updateEdgeData(edgeId, { filterEnabled: checked })
    },
    [edgeId]
  )

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      {/* Anchor is a zero-size element; actual trigger is in LookAheadEdge */}
      <PopoverAnchor asChild>
        <span className="pointer-events-none absolute size-0" />
      </PopoverAnchor>
      <PopoverContent
        className="max-w-sm p-3"
        side="top"
        sideOffset={8}
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <div className="flex flex-col gap-3">
          {/* Flow direction label */}
          <div className="text-[10px] text-muted-foreground/70 font-medium tracking-wide uppercase">
            {sourcePluginName ?? 'Source'} → {targetPluginName ?? 'Target'}
          </div>

          {/* Text area for filter instruction */}
          <div className="flex flex-col gap-1.5">
            <Label className="text-xs text-muted-foreground">Filter instruction</Label>
            <textarea
              className="min-h-[72px] w-full resize-none rounded-md border border-input bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              placeholder={getFilterPlaceholder(sourcePluginName, targetPluginName)}
              defaultValue={filterInstruction ?? ''}
              onChange={handleInstructionChange}
              rows={3}
            />
          </div>

          {/* Enable/disable toggle */}
          <div className="flex items-center justify-between">
            <Label htmlFor={`filter-enabled-${edgeId}`} className="text-xs text-muted-foreground">
              Filter enabled
            </Label>
            <Switch
              id={`filter-enabled-${edgeId}`}
              checked={filterEnabled}
              onCheckedChange={handleToggle}
              size="sm"
            />
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
