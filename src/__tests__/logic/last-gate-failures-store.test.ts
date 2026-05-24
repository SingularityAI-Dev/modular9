import { describe, expect, it, beforeEach } from 'vitest'
import { useCanvasStore } from '@/lib/canvas/store'

describe('canvasStore.lastGateFailures', () => {
  beforeEach(() => {
    // Defensive: reset via setState to guard against Zustand singleton state
    // leaking from other test files that share the module-level store.
    useCanvasStore.setState({ lastGateFailures: new Map() })
  })

  it('starts empty', () => {
    expect(useCanvasStore.getState().lastGateFailures.size).toBe(0)
  })

  it('records a failure for a node', () => {
    useCanvasStore.getState().recordGateFailure('node-a', 'confidence-threshold')
    expect(useCanvasStore.getState().lastGateFailures.get('node-a')).toBe('confidence-threshold')
  })

  it('overwrites prior failure for the same node', () => {
    useCanvasStore.getState().recordGateFailure('node-a', 'g1')
    useCanvasStore.getState().recordGateFailure('node-a', 'g2')
    expect(useCanvasStore.getState().lastGateFailures.get('node-a')).toBe('g2')
  })

  it('clearGateFailure removes one node', () => {
    useCanvasStore.getState().recordGateFailure('node-a', 'g1')
    useCanvasStore.getState().recordGateFailure('node-b', 'g2')
    useCanvasStore.getState().clearGateFailure('node-a')
    expect(useCanvasStore.getState().lastGateFailures.has('node-a')).toBe(false)
    expect(useCanvasStore.getState().lastGateFailures.get('node-b')).toBe('g2')
  })

  it('clearLastGateFailures resets the map', () => {
    useCanvasStore.getState().recordGateFailure('node-a', 'g1')
    useCanvasStore.getState().clearLastGateFailures()
    expect(useCanvasStore.getState().lastGateFailures.size).toBe(0)
  })
})
