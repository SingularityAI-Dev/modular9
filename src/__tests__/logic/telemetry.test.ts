import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  emitExampleLoaded,
  emitBadgeClicked,
  emitTabOpened,
  emitConfigCleared,
  emitExampleParseError,
} from '@/lib/logic/telemetry'

describe('logic telemetry emitters', () => {
  let logSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
  })
  afterEach(() => {
    logSpy.mockRestore()
  })

  function parsed(call: number) {
    return JSON.parse(logSpy.mock.calls[call]![0] as string)
  }

  it('emitExampleLoaded writes a JSON-line with the expected shape', () => {
    emitExampleLoaded({ userId: 'u1', nodeId: 'n1', exampleId: 'classifier', strategy: 'cot', hadPriorConfig: false })
    const e = parsed(0)
    expect(e.event).toBe('logic.example.loaded')
    expect(e.userId).toBe('u1')
    expect(e.nodeId).toBe('n1')
    expect(e.exampleId).toBe('classifier')
    expect(e.strategy).toBe('cot')
    expect(e.hadPriorConfig).toBe(false)
    expect(typeof e.ts).toBe('string')
    expect(() => new Date(e.ts)).not.toThrow()
  })

  it('emitBadgeClicked records state', () => {
    emitBadgeClicked({ userId: 'u', nodeId: 'n', state: 'failed' })
    expect(parsed(0).event).toBe('logic.badge.clicked')
    expect(parsed(0).state).toBe('failed')
  })

  it('emitTabOpened records source', () => {
    emitTabOpened({ userId: 'u', nodeId: 'n', source: 'badge' })
    expect(parsed(0).event).toBe('logic.tab.opened')
    expect(parsed(0).source).toBe('badge')
  })

  it('emitConfigCleared records prior strategy', () => {
    emitConfigCleared({ userId: 'u', nodeId: 'n', priorStrategy: 'tot' })
    expect(parsed(0).event).toBe('logic.config.cleared')
    expect(parsed(0).priorStrategy).toBe('tot')
  })

  it('emitExampleParseError records error message', () => {
    emitExampleParseError({ userId: 'u', exampleId: 'bad', error: 'invalid yaml' })
    expect(parsed(0).event).toBe('logic.example.parse_error')
    expect(parsed(0).error).toBe('invalid yaml')
  })
})
