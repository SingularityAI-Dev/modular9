'use client'

// Execution flag chip: count + worst-severity color, full flag list in the
// tooltip/aria-label. Rendered in the specialist node header when a run
// leaves gate failures or execution errors on the node.

import { Flag } from 'lucide-react'
import { cn } from '@/lib/utils'
import { EXECUTION_FLAG_COLORS, type NodeFlag } from '@/lib/canvas/execution-flags'

export function ExecutionFlagChip({ flags }: { flags: NodeFlag[] }) {
  if (flags.length === 0) return null
  const isCritical = flags.some((f) => f.severity === 'critical')
  const tooltipText = flags
    .map((f) => {
      const msg = f.failureMessage
        ? f.failureMessage.length > 80
          ? f.failureMessage.slice(0, 80) + '…'
          : f.failureMessage
        : f.gateName
      return `${f.gateName}: ${msg}`
    })
    .join(', ')
  const chipColor = isCritical ? EXECUTION_FLAG_COLORS.error : EXECUTION_FLAG_COLORS.warning
  const bgClass = isCritical ? 'bg-red-500/15' : 'bg-amber-500/15'
  return (
    <span
      className={cn('inline-flex items-center gap-0.5 rounded-full px-1.5 py-px text-[8px] font-bold leading-none', bgClass)}
      style={{ color: chipColor }}
      aria-label={tooltipText}
      title={tooltipText}
    >
      <Flag className="size-3" aria-hidden />
      {flags.length}
    </span>
  )
}
