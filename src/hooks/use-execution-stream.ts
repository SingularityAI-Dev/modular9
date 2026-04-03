'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import type { ExecutionEvent, NodeLog } from '@/types/execution'

// ---------------------------------------------------------------------------
// Trace types (mirrors node:trace SSE event payload shape)
// ---------------------------------------------------------------------------

export interface TraceStepData {
  stepName: string
  strategy: string | null
  dagLevel: number
  confidenceScore: number | null
  branchDecisions: Array<{
    condition: string
    selectedBranch: string
    alternativeBranches: string[]
    reason: string
  }>
  gateResults: Array<{
    gateName: string
    passed: boolean
    actionTaken: string | null
    attemptNumber: number
    failureMessage: string | null
  }>
  retryAttempts: number
  scaffoldInjected: boolean
}

export interface TraceData {
  nodeId: string
  pluginId: string
  steps: TraceStepData[]
  durationMs: number
  timestamp: number
}

// ---------------------------------------------------------------------------
// State shape
// ---------------------------------------------------------------------------

export interface NodeLogWithStreaming extends NodeLog {
  streamingOutput: string
}

export interface EdgeFilterLogEntry {
  type: 'edge'
  edgeId: string
  sourceNodeId: string
  targetNodeId: string
  rawInput: string
  filteredOutput: string
  tokens: { prompt: number; completion: number }
  fromCache: boolean
}

export type TimelineItem =
  | { type: 'node'; nodeId: string }
  | { type: 'edge'; edgeId: string }

interface ExecutionStreamState {
  status: 'idle' | 'connecting' | 'running' | 'complete' | 'error' | 'cancelled'
  nodeLogs: Map<string, NodeLogWithStreaming>
  edgeFilterLogs: Map<string, EdgeFilterLogEntry>
  timelineOrder: TimelineItem[]
  currentNodeId: string | null
  totalTokens: { prompt: number; completion: number }
  lookAheadTokens: { prompt: number; completion: number }
  error: string | null
  traceData: Map<string, TraceData>
}

export interface ExecutionStreamResult extends ExecutionStreamState {
  /** Ordered array of node logs for rendering (backward compat) */
  nodeLogsArray: NodeLogWithStreaming[]
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

const INITIAL_STATE: ExecutionStreamState = {
  status: 'idle',
  nodeLogs: new Map(),
  edgeFilterLogs: new Map(),
  timelineOrder: [],
  currentNodeId: null,
  totalTokens: { prompt: 0, completion: 0 },
  lookAheadTokens: { prompt: 0, completion: 0 },
  error: null,
  traceData: new Map(),
}

/**
 * useExecutionStream
 *
 * Subscribes to an execution's SSE stream via EventSource.
 * Manages per-node log state including token-by-token streaming output,
 * and per-edge look-ahead filter state with interleaved timeline ordering.
 *
 * @param runId - The execution run ID, or null when no active execution.
 * @returns Full stream state including ordered nodeLogsArray for rendering.
 */
export function useExecutionStream(runId: string | null): ExecutionStreamResult {
  const [state, setState] = useState<ExecutionStreamState>(INITIAL_STATE)
  const eventSourceRef = useRef<EventSource | null>(null)

  const close = useCallback(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close()
      eventSourceRef.current = null
    }
  }, [])

  useEffect(() => {
    // Reset state when runId changes
    setState(INITIAL_STATE)

    if (!runId) {
      close()
      return
    }

    // Connecting status
    setState((prev) => ({ ...prev, status: 'connecting' }))

    const es = new EventSource(`/api/executions/${runId}/stream`)
    eventSourceRef.current = es

    // ---------------------------------------------------------------------------
    // Event handlers
    // ---------------------------------------------------------------------------

    es.addEventListener('connected', () => {
      setState((prev) => ({ ...prev, status: 'running' }))
    })

    es.addEventListener('node:start', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as Extract<ExecutionEvent, { event: 'node:start' }>
      setState((prev) => {
        const next = new Map(prev.nodeLogs)
        next.set(payload.nodeId, {
          nodeId: payload.nodeId,
          nodeName: payload.nodeName,
          status: 'running',
          input: payload.input ?? null,
          output: null,
          tokens: { prompt: 0, completion: 0 },
          durationMs: 0,
          error: null,
          streamingOutput: '',
        })
        return {
          ...prev,
          nodeLogs: next,
          currentNodeId: payload.nodeId,
          timelineOrder: [...prev.timelineOrder, { type: 'node', nodeId: payload.nodeId }],
        }
      })
    })

    es.addEventListener('node:chunk', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as Extract<ExecutionEvent, { event: 'node:chunk' }>
      setState((prev) => {
        const next = new Map(prev.nodeLogs)
        const existing = next.get(payload.nodeId)
        if (existing) {
          next.set(payload.nodeId, {
            ...existing,
            streamingOutput: existing.streamingOutput + payload.textDelta,
          })
        }
        return { ...prev, nodeLogs: next }
      })
    })

    es.addEventListener('node:complete', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as Extract<ExecutionEvent, { event: 'node:complete' }>
      setState((prev) => {
        const next = new Map(prev.nodeLogs)
        const existing = next.get(payload.nodeId)
        if (existing) {
          next.set(payload.nodeId, {
            ...existing,
            status: 'complete',
            input: payload.input ?? existing.input,
            output: payload.output,
            tokens: payload.tokens,
            durationMs: payload.durationMs,
            streamingOutput: existing.streamingOutput,
          })
        }
        return { ...prev, nodeLogs: next }
      })
    })

    es.addEventListener('node:error', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as Extract<ExecutionEvent, { event: 'node:error' }>
      setState((prev) => {
        const next = new Map(prev.nodeLogs)
        const existing = next.get(payload.nodeId)
        if (existing) {
          next.set(payload.nodeId, {
            ...existing,
            status: 'error',
            error: payload.error,
          })
        }
        return { ...prev, nodeLogs: next }
      })
    })

    es.addEventListener('edge:filter:complete', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as Extract<ExecutionEvent, { event: 'edge:filter:complete' }>
      setState((prev) => {
        const nextEdgeLogs = new Map(prev.edgeFilterLogs)
        nextEdgeLogs.set(payload.edgeId, {
          type: 'edge',
          edgeId: payload.edgeId,
          sourceNodeId: payload.sourceNodeId,
          targetNodeId: payload.targetNodeId,
          rawInput: payload.rawInput,
          filteredOutput: payload.filteredOutput,
          tokens: payload.tokens,
          fromCache: payload.fromCache,
        })
        return {
          ...prev,
          edgeFilterLogs: nextEdgeLogs,
          timelineOrder: [...prev.timelineOrder, { type: 'edge', edgeId: payload.edgeId }],
          lookAheadTokens: {
            prompt: prev.lookAheadTokens.prompt + payload.tokens.prompt,
            completion: prev.lookAheadTokens.completion + payload.tokens.completion,
          },
        }
      })
    })

    es.addEventListener('node:trace', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as Extract<ExecutionEvent, { event: 'node:trace' }>
      setState((prev) => {
        const nextTraceData = new Map(prev.traceData)
        nextTraceData.set(payload.nodeId, {
          nodeId: payload.nodeId,
          pluginId: payload.pluginId,
          steps: payload.steps,
          durationMs: payload.durationMs,
          timestamp: payload.timestamp,
        })
        return { ...prev, traceData: nextTraceData }
      })
    })

    es.addEventListener('run:complete', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as Extract<ExecutionEvent, { event: 'run:complete' }>
      setState((prev) => ({
        ...prev,
        status: 'complete',
        totalTokens: payload.totalTokens,
        currentNodeId: null,
      }))
      close()
    })

    es.addEventListener('run:error', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as Extract<ExecutionEvent, { event: 'run:error' }>
      setState((prev) => ({
        ...prev,
        status: 'error',
        error: payload.error,
        currentNodeId: null,
      }))
      close()
    })

    es.addEventListener('run:cancelled', () => {
      setState((prev) => ({
        ...prev,
        status: 'cancelled',
        currentNodeId: null,
      }))
      close()
    })

    es.onerror = () => {
      // Only mark as error if we haven't already reached a terminal state
      setState((prev) => {
        if (prev.status === 'complete' || prev.status === 'cancelled') return prev
        return { ...prev, status: 'error', error: 'Connection lost', currentNodeId: null }
      })
      close()
    }

    return () => {
      close()
    }
  }, [runId, close])

  return {
    ...state,
    nodeLogsArray: Array.from(state.nodeLogs.values()),
  }
}
