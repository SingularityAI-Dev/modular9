'use client'

/**
 * WorkflowSummaryCard — renders the LLM-generated plain-English summary
 * at the top of the Execution Monitor Output tab.
 *
 * Phase 31 / WFS-05: Hidden when summary is null or empty (no placeholder).
 */

import { cn } from '@/lib/utils'

interface WorkflowSummaryCardProps {
  summary: string | null
  generatedAt: string | null
}

function formatRelativeTime(iso: string): string {
  const ts = Date.parse(iso)
  if (!Number.isFinite(ts)) return ''
  const deltaSec = Math.max(0, Math.floor((Date.now() - ts) / 1000))
  if (deltaSec < 60) return 'just now'
  const deltaMin = Math.floor(deltaSec / 60)
  if (deltaMin < 60) return `${deltaMin}m ago`
  const deltaHr = Math.floor(deltaMin / 60)
  if (deltaHr < 24) return `${deltaHr}h ago`
  const deltaDay = Math.floor(deltaHr / 24)
  return `${deltaDay}d ago`
}

export function WorkflowSummaryCard({ summary, generatedAt }: WorkflowSummaryCardProps) {
  // WFS-05 silent-hide: return null when there is nothing to show.
  if (!summary || summary.trim().length === 0) return null

  return (
    <div
      className={cn(
        'rounded-md border border-border bg-card p-3',
        'border-l-2 border-l-primary/60',
      )}
      data-testid="workflow-summary-card"
    >
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1.5">
        Workflow Summary
      </div>
      <div className="text-sm leading-relaxed text-foreground whitespace-pre-wrap">
        {summary}
      </div>
      {generatedAt && (
        <div className="text-[10px] text-muted-foreground mt-2">
          Generated {formatRelativeTime(generatedAt)}
        </div>
      )}
    </div>
  )
}
