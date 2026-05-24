import type { LogicSpec } from '@logic-md/core'
import { contractCount, gateCount, getStrategy } from './selectors'

export type LogicDiffChange =
  | { kind: 'strategy'; from: string; to: string }
  | { kind: 'contracts'; fromCount: number; toCount: number }
  | { kind: 'gates'; fromCount: number; toCount: number }
  | { kind: 'introduce'; strategy: string }
  | { kind: 'remove'; strategy: string }

export interface LogicDiff {
  isNoOp: boolean
  changes: LogicDiffChange[]
}

/**
 * Computes a human-readable diff between two LogicSpecs.
 * Returns `isNoOp: true` when the specs are functionally identical.
 *
 * @example
 * const d = diff(currentSpec, candidateSpec)
 * // d.changes => [{ kind: 'strategy', from: 'cot', to: 'react' }, { kind: 'gates', fromCount: 0, toCount: 2 }]
 * // d.isNoOp  => false
 */
export function diff(
  current: LogicSpec | null | undefined,
  candidate: LogicSpec | null | undefined,
): LogicDiff {
  const changes: LogicDiffChange[] = []

  if (!current && !candidate) return { isNoOp: true, changes }
  if (!current && candidate) {
    changes.push({ kind: 'introduce', strategy: getStrategy(candidate) ?? 'unknown' })
    return { isNoOp: false, changes }
  }
  if (current && !candidate) {
    changes.push({ kind: 'remove', strategy: getStrategy(current) ?? 'unknown' })
    return { isNoOp: false, changes }
  }

  const fromStrategy = getStrategy(current)
  const toStrategy = getStrategy(candidate)
  if (fromStrategy !== toStrategy) {
    changes.push({ kind: 'strategy', from: fromStrategy ?? 'none', to: toStrategy ?? 'none' })
  }

  const fromContracts = contractCount(current)
  const toContracts = contractCount(candidate)
  if (fromContracts !== toContracts) {
    changes.push({ kind: 'contracts', fromCount: fromContracts, toCount: toContracts })
  }

  const fromGates = gateCount(current)
  const toGates = gateCount(candidate)
  if (fromGates !== toGates) {
    changes.push({ kind: 'gates', fromCount: fromGates, toCount: toGates })
  }

  return { isNoOp: changes.length === 0, changes }
}
