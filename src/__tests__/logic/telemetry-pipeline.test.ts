import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emitExampleLoaded, emitBadgeClicked, emitTabOpened } from '@/lib/logic/telemetry'

/**
 * Pipeline parity test — pins the JSON-line shape emitted by logic telemetry
 * against the kb.retrieve emission contract (src/lib/knowledge-base/retriever.ts).
 *
 * Contract: every JSON-line log entry must have:
 *   - `event` as the FIRST key
 *   - `ts` as the SECOND key
 *   - `userId` as a non-empty string
 *   - `event` matching the `logic.<surface>.<verb>` dotted pattern
 */
describe('logic telemetry pipeline shape parity with kb.retrieve', () => {
  let logSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
  })

  afterEach(() => {
    logSpy.mockRestore()
  })

  it('every event has event + ts as the first two keys', () => {
    emitExampleLoaded({ userId: 'u', nodeId: 'n', exampleId: 'x', strategy: 'cot', hadPriorConfig: false })
    emitBadgeClicked({ userId: 'u', nodeId: 'n', state: 'enabled' })
    emitTabOpened({ userId: 'u', nodeId: 'n', source: 'badge' })

    expect(logSpy.mock.calls).toHaveLength(3)

    for (const call of logSpy.mock.calls) {
      const obj = JSON.parse(call[0] as string)
      const keys = Object.keys(obj)
      expect(keys[0]).toBe('event')
      expect(keys[1]).toBe('ts')
      expect(typeof obj.userId).toBe('string')
      expect(obj.userId.length).toBeGreaterThan(0)
    }
  })

  it('event names use logic.<surface>.<verb> dotted shape', () => {
    emitExampleLoaded({ userId: 'u', nodeId: 'n', exampleId: 'x', strategy: 'cot', hadPriorConfig: false })
    emitBadgeClicked({ userId: 'u', nodeId: 'n', state: 'enabled' })
    emitTabOpened({ userId: 'u', nodeId: 'n', source: 'badge' })

    for (const call of logSpy.mock.calls) {
      const event = JSON.parse(call[0] as string).event as string
      expect(event).toMatch(/^logic\.[a-z_]+\.[a-z_]+$/)
    }
  })
})
