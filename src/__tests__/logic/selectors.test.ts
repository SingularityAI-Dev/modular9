import { describe, expect, it } from 'vitest'
import type { LogicSpec } from '@logic-md/core'
import {
  hasLogic,
  getStrategy,
  contractCount,
  gateCount,
} from '@/lib/logic/selectors'

const empty: LogicSpec | null = null

const minimal: LogicSpec = {
  spec_version: '1.0',
  name: 'minimal',
  reasoning: { strategy: 'cot', max_iterations: 3 },
}

const full: LogicSpec = {
  spec_version: '1.0',
  name: 'full',
  reasoning: { strategy: 'react', max_iterations: 5 },
  contracts: {
    inputs: [{ name: 'query', type: 'string', required: true }],
    outputs: [
      { name: 'a', type: 'string', required: true },
      { name: 'b', type: 'number', required: false },
    ],
  },
  quality_gates: {
    pre_output: [
      { name: 'g1', check: 'true', on_fail: 'retry' },
      { name: 'g2', check: 'true', on_fail: 'escalate' },
      { name: 'g3', check: 'true', on_fail: 'abort' },
    ],
  },
}

describe('logic selectors', () => {
  it('hasLogic returns false for null', () => {
    expect(hasLogic(empty)).toBe(false)
  })
  it('hasLogic returns false for undefined', () => {
    expect(hasLogic(undefined)).toBe(false)
  })
  it('hasLogic returns true for any non-null LogicSpec', () => {
    expect(hasLogic(minimal)).toBe(true)
    expect(hasLogic(full)).toBe(true)
  })
  it('getStrategy returns the reasoning strategy or null', () => {
    expect(getStrategy(empty)).toBeNull()
    expect(getStrategy(minimal)).toBe('cot')
    expect(getStrategy(full)).toBe('react')
  })
  it('contractCount sums input + output entries', () => {
    expect(contractCount(empty)).toBe(0)
    expect(contractCount(minimal)).toBe(0)
    expect(contractCount(full)).toBe(3) // 1 input + 2 outputs
  })
  it('gateCount counts pre_output gates', () => {
    expect(gateCount(empty)).toBe(0)
    expect(gateCount(minimal)).toBe(0)
    expect(gateCount(full)).toBe(3)
  })
})
