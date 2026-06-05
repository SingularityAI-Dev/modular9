import { describe, expect, it, beforeEach } from 'vitest'
import { useCanvasStore } from '@/lib/canvas/store'
import { actionSeverity } from '@/lib/canvas/execution-flags'
import type { NodeFlag } from '@/lib/canvas/execution-flags'

// Helpers
function makeFlag(overrides: Partial<NodeFlag> = {}): NodeFlag {
  return {
    gateName: 'confidence-threshold',
    failureMessage: 'score below threshold',
    actionTaken: 'retry',
    severity: 'warning',
    ...overrides,
  }
}

describe('actionSeverity', () => {
  it("maps 'escalate' to 'critical'", () => {
    expect(actionSeverity('escalate')).toBe('critical')
  })

  it("maps 'circuit-open' to 'critical'", () => {
    expect(actionSeverity('circuit-open')).toBe('critical')
  })

  it("maps 'retry' to 'warning'", () => {
    expect(actionSeverity('retry')).toBe('warning')
  })

  it("maps 'fallback' to 'warning'", () => {
    expect(actionSeverity('fallback')).toBe('warning')
  })

  it("maps 'pass' to 'warning'", () => {
    // 'pass' should not normally reach the flag path, but the function must
    // handle it gracefully as the confirmed vocabulary includes it.
    expect(actionSeverity('pass')).toBe('warning')
  })

  it('maps null to warning', () => {
    expect(actionSeverity(null)).toBe('warning')
  })
})

describe('canvasStore.nodeFlags', () => {
  beforeEach(() => {
    // Reset only nodeFlags to guard against state leaking from other test files.
    useCanvasStore.setState({ nodeFlags: new Map() })
  })

  it('starts empty', () => {
    expect(useCanvasStore.getState().nodeFlags.size).toBe(0)
  })

  it('setNodeFlags stores flags for a node', () => {
    const flags = [makeFlag()]
    useCanvasStore.getState().setNodeFlags('node-a', flags)
    expect(useCanvasStore.getState().nodeFlags.get('node-a')).toEqual(flags)
  })

  it('setNodeFlags replaces flags for the same node', () => {
    useCanvasStore.getState().setNodeFlags('node-a', [makeFlag({ gateName: 'g1' })])
    const newFlags = [makeFlag({ gateName: 'g2' })]
    useCanvasStore.getState().setNodeFlags('node-a', newFlags)
    expect(useCanvasStore.getState().nodeFlags.get('node-a')).toEqual(newFlags)
  })

  it('setNodeFlags stores an empty array for a node (allows clearing a single node)', () => {
    useCanvasStore.getState().setNodeFlags('node-a', [makeFlag()])
    useCanvasStore.getState().setNodeFlags('node-a', [])
    expect(useCanvasStore.getState().nodeFlags.get('node-a')).toEqual([])
  })

  it('setNodeFlags is a no-op (same Map reference) when flags are shallow-equal', () => {
    const flag = makeFlag()
    useCanvasStore.getState().setNodeFlags('node-a', [flag])
    const before = useCanvasStore.getState().nodeFlags

    // Same content, new array reference: should NOT create a new Map.
    useCanvasStore.getState().setNodeFlags('node-a', [{ ...flag }])
    const after = useCanvasStore.getState().nodeFlags
    expect(after).toBe(before)
  })

  it('setNodeFlags creates a new Map when flags differ (length changed)', () => {
    useCanvasStore.getState().setNodeFlags('node-a', [makeFlag()])
    const before = useCanvasStore.getState().nodeFlags
    useCanvasStore.getState().setNodeFlags('node-a', [makeFlag(), makeFlag({ gateName: 'g2' })])
    const after = useCanvasStore.getState().nodeFlags
    expect(after).not.toBe(before)
  })

  it('setNodeFlags creates a new Map when flags differ (content changed)', () => {
    useCanvasStore.getState().setNodeFlags('node-a', [makeFlag({ severity: 'warning' })])
    const before = useCanvasStore.getState().nodeFlags
    useCanvasStore.getState().setNodeFlags('node-a', [makeFlag({ severity: 'critical' })])
    const after = useCanvasStore.getState().nodeFlags
    expect(after).not.toBe(before)
  })

  it('setNodeFlags creates a new Map when only failureMessage differs (guard compares all fields)', () => {
    // This catches a shallow-equal guard that compares too few fields (e.g. omits failureMessage).
    const base = makeFlag({ gateName: 'g1', severity: 'warning', actionTaken: 'retry' })
    useCanvasStore.getState().setNodeFlags('node-a', [{ ...base, failureMessage: 'original message' }])
    const before = useCanvasStore.getState().nodeFlags
    useCanvasStore.getState().setNodeFlags('node-a', [{ ...base, failureMessage: 'updated message' }])
    const after = useCanvasStore.getState().nodeFlags
    expect(after).not.toBe(before)
    expect(useCanvasStore.getState().nodeFlags.get('node-a')?.[0]?.failureMessage).toBe('updated message')
  })

  it('setNodeFlags(nodeId, []) clears a node\'s flags and the map entry reflects []', () => {
    useCanvasStore.getState().setNodeFlags('node-a', [makeFlag()])
    useCanvasStore.getState().setNodeFlags('node-a', [])
    const flags = useCanvasStore.getState().nodeFlags.get('node-a')
    expect(flags).toBeDefined()
    expect(flags).toEqual([])
  })

  it('clearNodeFlags empties the map', () => {
    useCanvasStore.getState().setNodeFlags('node-a', [makeFlag()])
    useCanvasStore.getState().setNodeFlags('node-b', [makeFlag()])
    useCanvasStore.getState().clearNodeFlags()
    expect(useCanvasStore.getState().nodeFlags.size).toBe(0)
  })

  it('clearNodeFlags is a no-op (same Map reference) when already empty', () => {
    const before = useCanvasStore.getState().nodeFlags
    useCanvasStore.getState().clearNodeFlags()
    const after = useCanvasStore.getState().nodeFlags
    expect(after).toBe(before)
  })

  it('reset() clears nodeFlags', () => {
    useCanvasStore.getState().setNodeFlags('node-a', [makeFlag()])
    expect(useCanvasStore.getState().nodeFlags.size).toBe(1)
    useCanvasStore.getState().reset()
    expect(useCanvasStore.getState().nodeFlags.size).toBe(0)
  })
})
