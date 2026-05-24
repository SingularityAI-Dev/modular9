'use client'

import { useState, useMemo } from 'react'
import { toast } from 'sonner'
import type { LogicSpec } from '@logic-md/core'
import { EXAMPLES, type LogicExample } from '@/lib/logic/examples'
import { diff, type LogicDiff } from '@/lib/logic/preview'
import { emitExampleLoaded, emitExampleParseError } from '@/lib/logic/telemetry'
import { getStrategy } from '@/lib/logic/selectors'
import { ExamplePreview } from './example-preview'

export interface LoadExampleDropdownProps {
  nodeId: string
  userId: string
  currentSpec: LogicSpec | null
  onApply: (spec: LogicSpec) => void
}

interface PendingApply {
  example: LogicExample
  spec: LogicSpec
  diff: LogicDiff
  hadPriorConfig: boolean
}

function renderDiff(d: LogicDiff): string {
  return d.changes
    .map((c): string => {
      switch (c.kind) {
        case 'strategy': return `Strategy: ${c.from} → ${c.to}`
        case 'contracts': return `Contracts: ${c.fromCount} → ${c.toCount}`
        case 'gates': return `Gates: ${c.fromCount} → ${c.toCount}`
        case 'introduce': return `Introduce ${c.strategy} reasoning`
        case 'remove': return `Remove ${c.strategy} reasoning`
        default: {
          const _exhaustive: never = c
          return _exhaustive
        }
      }
    })
    .join(' · ')
}

/**
 * Dropdown that lets users load a bundled LogicMD example onto a Specialist node.
 * When the node already has a `logicConfig`, a preview/diff pane appears before applying.
 *
 * @example
 * <LoadExampleDropdown
 *   nodeId={node.id} userId={user.id}
 *   currentSpec={nodeData.logicConfig ?? null}
 *   onApply={(spec) => updateNodeLogicConfig(node.id, spec)}
 * />
 */
export function LoadExampleDropdown({ nodeId, userId, currentSpec, onApply }: LoadExampleDropdownProps) {
  const [pending, setPending] = useState<PendingApply | null>(null)
  const sorted = useMemo(() => [...EXAMPLES].sort((a, b) => a.name.localeCompare(b.name)), [])

  async function handleSelect(exampleId: string) {
    const example = EXAMPLES.find((e) => e.id === exampleId)
    if (!example) return
    let spec: LogicSpec
    try {
      spec = await example.load()
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      emitExampleParseError({ userId, exampleId, error: msg })
      toast.error(`Failed to load example: ${example.name}`)
      return
    }
    const d = diff(currentSpec, spec)
    if (currentSpec && !d.isNoOp) {
      setPending({ example, spec, diff: d, hadPriorConfig: true })
      return
    }
    applyNow(example, spec, false)
  }

  function applyNow(example: LogicExample, spec: LogicSpec, hadPriorConfig: boolean) {
    onApply(spec)
    emitExampleLoaded({
      userId,
      nodeId,
      exampleId: example.id,
      strategy: getStrategy(spec) ?? 'unknown',
      hadPriorConfig,
    })
    const cc = spec.contracts ? (spec.contracts.inputs?.length ?? 0) + (spec.contracts.outputs?.length ?? 0) : 0
    const strat = getStrategy(spec) ?? example.strategy
    toast.success(`Loaded: ${example.name} (${strat}, ${cc} contract${cc === 1 ? '' : 's'})`)
    setPending(null)
  }

  return (
    <div className="space-y-2">
      <label className="text-xs font-semibold text-muted-foreground" htmlFor={`load-example-${nodeId}`}>
        Load example
      </label>
      <select
        id={`load-example-${nodeId}`}
        role="combobox"
        aria-label="Load example"
        className="w-full rounded border border-border bg-card px-2 py-1 text-xs"
        defaultValue=""
        // Uncontrolled reset: keeps the "Select an example…" placeholder visible
        // after each selection without needing a separate selectedIndex state.
        onChange={(e) => {
          const v = e.target.value
          if (v) void handleSelect(v)
          e.target.value = ''
        }}
      >
        <option value="" disabled>Select an example…</option>
        {sorted.map((ex) => (
          <option key={ex.id} value={ex.id}>{ex.name} — {ex.strategy}</option>
        ))}
      </select>

      {pending && (
        <div className="space-y-2 rounded border border-amber-500/40 bg-amber-500/10 p-2">
          <ExamplePreview example={pending.example} spec={pending.spec} />
          <p className="text-xs text-amber-200">Will replace current config: {renderDiff(pending.diff)}</p>
          <div className="flex gap-2">
            <button
              type="button"
              className="rounded bg-primary text-primary-foreground px-2 py-1 text-xs"
              onClick={() => applyNow(pending.example, pending.spec, pending.hadPriorConfig)}
            >
              Apply
            </button>
            <button
              type="button"
              className="rounded border border-border px-2 py-1 text-xs"
              onClick={() => setPending(null)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
