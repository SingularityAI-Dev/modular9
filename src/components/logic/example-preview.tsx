'use client'

import type { LogicSpec } from '@logic-md/core'
import type { LogicExample } from '@/lib/logic/examples'
import { contractCount, gateCount, getStrategy } from '@/lib/logic/selectors'

export interface ExamplePreviewProps {
  example: LogicExample
  spec: LogicSpec
}

/**
 * ExamplePreview — read-only summary of a parsed example LogicSpec.
 * Renders the parsed structure as text, not HTML. No eval, no dangerouslySetInnerHTML.
 */
export function ExamplePreview({ example, spec }: ExamplePreviewProps) {
  const strat = getStrategy(spec) ?? 'unknown'
  const cc = contractCount(spec)
  const gc = gateCount(spec)
  return (
    <div className="rounded border border-border bg-muted/20 p-3 space-y-2 text-xs">
      <div className="flex items-center justify-between">
        <span className="font-medium text-foreground">{example.name}</span>
        <span className="rounded bg-blue-500/20 text-blue-300 px-1.5 py-0.5 font-mono">{strat}</span>
      </div>
      <p className="text-muted-foreground">{example.description}</p>
      <div className="flex gap-3 text-muted-foreground">
        <span>{cc} {cc === 1 ? 'contract' : 'contracts'}</span>
        <span>·</span>
        <span>{gc} {gc === 1 ? 'gate' : 'gates'}</span>
        <span>·</span>
        <span>v{example.version}</span>
      </div>
      {example.tags.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {example.tags.map((t) => (
            <span key={t} className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">{t}</span>
          ))}
        </div>
      )}
    </div>
  )
}
