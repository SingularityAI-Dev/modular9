'use client'

import { Brain } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { LogicExecutionState } from './use-logic-execution-state'

export interface LogicBadgeProps {
  hasLogic: boolean
  strategy: string | null
  contractCount: number
  gateCount: number
  executionState: LogicExecutionState
  failedGateName: string | null
  onClick: () => void
}

function ariaLabelFor(p: LogicBadgeProps): string {
  if (p.executionState === 'running') return 'Logic active'
  if (p.executionState === 'failed' && p.failedGateName) {
    return `Last run: gate "${p.failedGateName}" failed`
  }
  if (!p.hasLogic) return 'No logic configured'
  const strat = p.strategy ?? 'logic'
  const cc = `${p.contractCount} contract${p.contractCount === 1 ? '' : 's'}`
  const gc = `${p.gateCount} gate${p.gateCount === 1 ? '' : 's'}`
  return `${strat} · ${cc} · ${gc}`
}

function stateClasses(p: LogicBadgeProps): string {
  if (p.executionState === 'running') {
    return 'bg-blue-500/20 text-blue-300 ring-1 ring-blue-400/50 animate-pulse'
  }
  if (p.executionState === 'failed') {
    return 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/50'
  }
  if (p.hasLogic) {
    return 'bg-primary/20 text-primary'
  }
  return 'bg-muted/40 text-muted-foreground/60'
}

/**
 * LogicBadge — 4-state visibility chip for LogicMD config on a Specialist node.
 *
 * States: none (dim) · enabled (accent) · running (pulse) · failed (amber).
 * Always renders as a button so keyboard users can open the Logic tab.
 *
 * @example
 * <LogicBadge
 *   hasLogic={true} strategy="cot" contractCount={2} gateCount={1}
 *   executionState="idle" failedGateName={null}
 *   onClick={() => openLogicTab()}
 * />
 */
export function LogicBadge(props: LogicBadgeProps) {
  const label = ariaLabelFor(props)
  return (
    <span role="status" aria-live={props.executionState === 'running' ? 'polite' : 'off'}>
      <button
        type="button"
        onClick={props.onClick}
        aria-label={label}
        title={label}
        className={cn(
          'inline-flex items-center gap-0.5 rounded-full px-1.5 py-px text-[8px] font-bold leading-none',
          'focus:outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]',
          stateClasses(props),
        )}
      >
        <Brain className="size-2.5" aria-hidden />
        {props.hasLogic && props.strategy ? <span>{props.strategy}</span> : null}
      </button>
    </span>
  )
}
