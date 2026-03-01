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
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function EdgeFilterPopover({
  edgeId,
  filterInstruction,
  filterEnabled,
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
          {/* Text area for filter instruction */}
          <div className="flex flex-col gap-1.5">
            <Label className="text-xs text-muted-foreground">Filter instruction</Label>
            <textarea
              className="min-h-[72px] w-full resize-none rounded-md border border-input bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              placeholder="e.g., Extract only email addresses and names"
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
