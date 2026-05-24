import { describe, expect, it } from 'vitest'
import type { LogicSpec } from '@logic-md/core'
import { diff, type LogicDiff } from '@/lib/logic/preview'

const a: LogicSpec = {
  spec_version: '1.0',
  name: 'a',
  reasoning: { strategy: 'react', max_iterations: 5 },
  contracts: { outputs: [{ name: 'x', type: 'string', required: true }, { name: 'y', type: 'string', required: true }] },
  quality_gates: { pre_output: [{ name: 'g1', check: 'true', on_fail: 'retry' }] },
}

const aStrategyChanged: LogicSpec = { ...a, reasoning: { strategy: 'cot', max_iterations: 5 } }

const aStructural: LogicSpec = {
  ...a,
  contracts: { outputs: [{ name: 'z', type: 'number', required: true }] },
  quality_gates: { pre_output: [{ name: 'g1', check: 'true', on_fail: 'retry' }, { name: 'g2', check: 'true', on_fail: 'abort' }] },
}

describe('preview.diff', () => {
  it('identical inputs return an empty change list', () => {
    const d: LogicDiff = diff(a, a)
    expect(d.isNoOp).toBe(true)
    expect(d.changes).toEqual([])
  })
  it('strategy-only change is detected', () => {
    const d = diff(a, aStrategyChanged)
    expect(d.isNoOp).toBe(false)
    expect(d.changes).toContainEqual({ kind: 'strategy', from: 'react', to: 'cot' })
  })
  it('structural change reports contract + gate deltas', () => {
    const d = diff(a, aStructural)
    expect(d.isNoOp).toBe(false)
    expect(d.changes).toContainEqual({ kind: 'contracts', fromCount: 2, toCount: 1 })
    expect(d.changes).toContainEqual({ kind: 'gates', fromCount: 1, toCount: 2 })
  })
  it('null -> populated reports the addition', () => {
    const d = diff(null, a)
    expect(d.isNoOp).toBe(false)
    expect(d.changes).toContainEqual({ kind: 'introduce', strategy: 'react' })
  })
  it('populated -> null reports the removal', () => {
    const d = diff(a, null)
    expect(d.isNoOp).toBe(false)
    expect(d.changes).toContainEqual({ kind: 'remove', strategy: 'react' })
  })
})
