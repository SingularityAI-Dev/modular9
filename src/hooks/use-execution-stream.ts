'use client'

import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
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
  /** True while fetching /state and /events during a visibility-based reconnect */
  reconnecting: boolean
  /** Number of reconnect attempts made since last successful connection */
  reconnectAttempts: number
  /** Workflow-level summary — populated by workflow:summary SSE event or /state snapshot */
  summary: string | null
  /** ISO-8601 string when the summary was generated */
  summaryGeneratedAt: string | null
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
  reconnecting: false,
  reconnectAttempts: 0,
  summary: null,
  summaryGeneratedAt: null,
}

/**
 * Pure dispatcher: applies a single ExecutionEvent to prev state, returning next.
 *
 * Shared by both the live SSE handlers and the catch-up events replay path,
 * so there is exactly one codepath for event → state transitions.
 *
 * Replay-idempotent: node:start does not append a duplicate timeline entry for
 * a node already on the timeline, and edge:filter:complete for an already-seen
 * edge updates the log without re-appending or double-counting tokens. This is
 * what makes /events?after= replay after a reconnect safe.
 */
function dispatchEvent(
  prev: ExecutionStreamState,
  event: ExecutionEvent,
): ExecutionStreamState {
  switch (event.event) {
    case 'node:start': {
      const next = new Map(prev.nodeLogs)
      next.set(event.nodeId, {
        nodeId: event.nodeId,
        nodeName: event.nodeName,
        status: 'running',
        input: event.input ?? null,
        output: null,
        tokens: { prompt: 0, completion: 0 },
        durationMs: 0,
        error: null,
        streamingOutput: '',
      })
      const alreadyOnTimeline = prev.timelineOrder.some(
        (t) => t.type === 'node' && t.nodeId === event.nodeId,
      )
      return {
        ...prev,
        nodeLogs: next,
        currentNodeId: event.nodeId,
        timelineOrder: alreadyOnTimeline
          ? prev.timelineOrder
          : [...prev.timelineOrder, { type: 'node', nodeId: event.nodeId }],
      }
    }
    case 'node:chunk': {
      const next = new Map(prev.nodeLogs)
      const existing = next.get(event.nodeId)
      if (existing) {
        next.set(event.nodeId, {
          ...existing,
          streamingOutput: existing.streamingOutput + event.textDelta,
        })
      }
      return { ...prev, nodeLogs: next }
    }
    case 'node:complete': {
      const next = new Map(prev.nodeLogs)
      const existing = next.get(event.nodeId)
      if (existing) {
        next.set(event.nodeId, {
          ...existing,
          status: 'complete',
          input: event.input ?? existing.input,
          output: event.output,
          tokens: event.tokens,
          durationMs: event.durationMs,
        })
      }
      return { ...prev, nodeLogs: next }
    }
    case 'node:error': {
      const next = new Map(prev.nodeLogs)
      const existing = next.get(event.nodeId)
      if (existing) {
        next.set(event.nodeId, { ...existing, status: 'error', error: event.error })
      }
      return { ...prev, nodeLogs: next }
    }
    case 'edge:filter:complete': {
      const isReplay = prev.edgeFilterLogs.has(event.edgeId)
      const nextEdgeLogs = new Map(prev.edgeFilterLogs)
      nextEdgeLogs.set(event.edgeId, {
        type: 'edge',
        edgeId: event.edgeId,
        sourceNodeId: event.sourceNodeId,
        targetNodeId: event.targetNodeId,
        rawInput: event.rawInput,
        filteredOutput: event.filteredOutput,
        tokens: event.tokens,
        fromCache: event.fromCache,
      })
      return {
        ...prev,
        edgeFilterLogs: nextEdgeLogs,
        timelineOrder: isReplay
          ? prev.timelineOrder
          : [...prev.timelineOrder, { type: 'edge', edgeId: event.edgeId }],
        lookAheadTokens: isReplay
          ? prev.lookAheadTokens
          : {
              prompt: prev.lookAheadTokens.prompt + event.tokens.prompt,
              completion: prev.lookAheadTokens.completion + event.tokens.completion,
            },
      }
    }
    case 'node:trace': {
      const nextTraceData = new Map(prev.traceData)
      nextTraceData.set(event.nodeId, {
        nodeId: event.nodeId,
        pluginId: event.pluginId,
        steps: event.steps,
        durationMs: event.durationMs,
        timestamp: event.timestamp,
      })
      return { ...prev, traceData: nextTraceData }
    }
    case 'run:complete': {
      return {
        ...prev,
        status: 'complete',
        totalTokens: event.totalTokens,
        currentNodeId: null,
      }
    }
    case 'run:error': {
      return {
        ...prev,
        status: 'error',
        error: event.error,
        currentNodeId: null,
      }
    }
    case 'run:cancelled': {
      return { ...prev, status: 'cancelled', currentNodeId: null }
    }
    case 'workflow:summary': {
      return {
        ...prev,
        summary: event.summary,
        summaryGeneratedAt: event.generatedAt,
      }
    }
    default:
      return prev
  }
}

/**
 * Hydrate local state from a /state snapshot response.
 *
 * Replaces nodeLogs, traceData, totalTokens, lookAheadTokens, status.
 * Does NOT rebuild timelineOrder from the snapshot (nodeLogs array from /state
 * lacks ordering metadata) — on reconnect after visibility gap, any remaining
 * unreceived events replayed via /events?after= will append in order.
 */
interface StateSnapshot {
  runId: string
  status: 'running' | 'complete' | 'error' | 'cancelled' | 'pending'
  nodeLogs: NodeLog[]
  traceData: TraceData[]
  lastEventId: number
  totalTokens: { prompt: number; completion: number }
  lookAheadTokens: { prompt: number; completion: number }
  errorMessage: string | null
  summary: string | null
  summaryGeneratedAt: string | null
}

function mergeSnapshot(
  prev: ExecutionStreamState,
  snapshot: StateSnapshot,
): ExecutionStreamState {
  const nodeLogs = new Map<string, NodeLogWithStreaming>()
  const timelineOrder: TimelineItem[] = []
  for (const log of snapshot.nodeLogs) {
    nodeLogs.set(log.nodeId, { ...log, streamingOutput: '' })
    timelineOrder.push({ type: 'node', nodeId: log.nodeId })
  }
  // The snapshot carries no edge-filter entries, but prev.edgeFilterLogs (kept
  // below via spread) may. Re-insert each known edge after its source node so
  // edge cards are not orphaned off the rebuilt timeline.
  for (const prevItem of prev.timelineOrder) {
    if (prevItem.type !== 'edge') continue
    const edge = prev.edgeFilterLogs.get(prevItem.edgeId)
    if (!edge) continue
    const sourceIdx = timelineOrder.findIndex(
      (t) => t.type === 'node' && t.nodeId === edge.sourceNodeId,
    )
    const insertAt = sourceIdx >= 0 ? sourceIdx + 1 : timelineOrder.length
    timelineOrder.splice(insertAt, 0, { type: 'edge', edgeId: prevItem.edgeId })
  }
  const traceData = new Map<string, TraceData>()
  for (const t of snapshot.traceData) {
    traceData.set(t.nodeId, t)
  }
  const nextStatus: ExecutionStreamState['status'] =
    snapshot.status === 'pending' ? 'running' : snapshot.status
  // Find current running node
  let currentNodeId: string | null = null
  for (const log of snapshot.nodeLogs) {
    if (log.status === 'running') {
      currentNodeId = log.nodeId
      break
    }
  }
  return {
    ...prev,
    status: nextStatus,
    nodeLogs,
    timelineOrder,
    traceData,
    currentNodeId,
    totalTokens: snapshot.totalTokens,
    lookAheadTokens: snapshot.lookAheadTokens,
    error: snapshot.errorMessage,
    summary: snapshot.summary ?? prev.summary,
    summaryGeneratedAt: snapshot.summaryGeneratedAt ?? prev.summaryGeneratedAt,
  }
}

/**
 * useExecutionStream
 *
 * Subscribes to an execution's SSE stream via EventSource.
 * Manages per-node log state including token-by-token streaming output,
 * and per-edge look-ahead filter state with interleaved timeline ordering.
 *
 * Visibility-aware reconnection: when the tab returns to visible and the
 * connection is dead, fetches /state snapshot + /events?after= missed events,
 * applies them through the shared dispatcher, then reopens SSE with the
 * latest lastEventId as a query param.
 *
 * @param runId - The execution run ID, or null when no active execution.
 * @returns Full stream state including ordered nodeLogsArray for rendering.
 */
// Background-tab throttling can leave EventSource in OPEN state but stalled —
// no events flow, no `error` fires. On refocus, if we haven't seen an event in
// this many ms, force a catch-up regardless of readyState. 3s covers the
// Upstash 500ms poll + worker batching without false-positive on healthy idle.
const STALENESS_THRESHOLD_MS = 3000

// node:chunk arrives per token; committing state per token re-renders the
// whole canvas per token. Chunks buffer for up to this long before one
// combined state commit; any non-chunk event (and stream end) flushes
// immediately so terminal states are never delayed.
const CHUNK_COALESCE_MS = 50

/**
 * Buffers node:chunk events and applies them in one batch. Exported for unit
 * tests (fake timers); the hook owns one instance per connection effect.
 */
export function createChunkCoalescer(
  applyBatch: (events: ExecutionEvent[]) => void,
  delayMs: number = CHUNK_COALESCE_MS,
) {
  let pending: ExecutionEvent[] = []
  let timer: ReturnType<typeof setTimeout> | null = null

  const flush = () => {
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
    if (pending.length === 0) return
    const batch = pending
    pending = []
    applyBatch(batch)
  }

  return {
    push(event: ExecutionEvent) {
      pending.push(event)
      if (!timer) timer = setTimeout(flush, delayMs)
    },
    /** Apply buffered chunks now — call before any non-chunk state write to preserve event order. */
    flush,
    /** Drop buffer + timer without applying (run switch resets state anyway). */
    dispose() {
      if (timer) clearTimeout(timer)
      timer = null
      pending = []
    },
  }
}

export function useExecutionStream(runId: string | null): ExecutionStreamResult {
  const [state, setState] = useState<ExecutionStreamState>(INITIAL_STATE)
  const eventSourceRef = useRef<EventSource | null>(null)
  const lastEventIdRef = useRef<number>(-1)
  const lastEventReceivedAtRef = useRef<number>(0)
  const statusRef = useRef<ExecutionStreamState['status']>('idle')

  // Keep a ref to current status so the visibilitychange listener (which
  // captures state at attachment time) can read fresh values.
  useEffect(() => {
    statusRef.current = state.status
  }, [state.status])

  const close = useCallback(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close()
      eventSourceRef.current = null
    }
  }, [])

  useEffect(() => {
    // Reset state when runId changes
    setState(INITIAL_STATE)
    lastEventIdRef.current = -1
    lastEventReceivedAtRef.current = 0

    if (!runId) {
      close()
      return
    }

    // Set on cleanup. Catch-up is async; without this flag a catch-up started
    // for run A keeps writing state (and stamping lastEventIdRef) after the
    // user has already switched to run B, corrupting B's fresh state.
    let aborted = false
    // Single-flight guard so onerror and visibilitychange cannot start
    // overlapping catch-ups.
    let catchUpInFlight = false

    // --- helpers scoped to this effect ---

    // Per-token chunks coalesce into one state commit per window; everything
    // else applies immediately (after flushing, so ordering is preserved).
    const coalescer = createChunkCoalescer((batch) => {
      setState((prev) => batch.reduce(dispatchEvent, prev))
    })

    const applyEvent = (raw: MessageEvent) => {
      lastEventReceivedAtRef.current = Date.now()
      // Populate lastEventIdRef from native EventSource ID (from `id:` SSE frame)
      if (raw.lastEventId) {
        const parsed = parseInt(raw.lastEventId, 10)
        if (Number.isFinite(parsed)) lastEventIdRef.current = parsed
      }
      let payload: ExecutionEvent
      try {
        payload = JSON.parse(raw.data) as ExecutionEvent
      } catch {
        return
      }
      if (payload.event === 'node:chunk') {
        coalescer.push(payload)
        return
      }
      coalescer.flush()
      setState((prev) => dispatchEvent(prev, payload))
    }

    const connect = () => {
      close()
      setState((prev) => ({ ...prev, status: 'connecting' }))
      const url =
        lastEventIdRef.current >= 0
          ? `/api/executions/${runId}/stream?lastEventId=${lastEventIdRef.current}`
          : `/api/executions/${runId}/stream`
      const es = new EventSource(url)
      eventSourceRef.current = es

      es.addEventListener('connected', () => {
        lastEventReceivedAtRef.current = Date.now()
        setState((prev) => ({ ...prev, status: 'running', reconnecting: false, reconnectAttempts: 0 }))
      })

      es.addEventListener('node:start', applyEvent)
      es.addEventListener('node:chunk', applyEvent)
      es.addEventListener('node:complete', applyEvent)
      es.addEventListener('node:error', applyEvent)
      es.addEventListener('edge:filter:complete', applyEvent)
      es.addEventListener('node:trace', applyEvent)
      es.addEventListener('workflow:summary', applyEvent)

      es.addEventListener('run:complete', (e: MessageEvent) => {
        applyEvent(e)
        close()
      })
      es.addEventListener('run:error', (e: MessageEvent) => {
        applyEvent(e)
        close()
      })
      es.addEventListener('run:cancelled', (e: MessageEvent) => {
        applyEvent(e)
        close()
      })

      es.onerror = () => {
        // Don't overwrite a terminal state. The worker publishes run:error
        // (with the real message) immediately before closing the stream; the
        // browser then fires onerror on the close. Clobbering here would show
        // "Connection lost" instead of the actual error.
        close()
        setState((prev) => {
          if (
            prev.status === 'complete' ||
            prev.status === 'cancelled' ||
            prev.status === 'error'
          ) {
            return prev
          }
          return { ...prev, reconnecting: true }
        })
        // A network blip must not be terminal while the run continues
        // server-side: retry catch-up right away when the tab is visible.
        // catchUpWithRetry itself sets the terminal error state if all
        // attempts fail; a hidden tab recovers via the visibility listener.
        if (
          document.visibilityState === 'visible' &&
          statusRef.current !== 'complete' &&
          statusRef.current !== 'cancelled' &&
          statusRef.current !== 'error'
        ) {
          void catchUpWithRetry()
        }
      }
    }

    // --- Catch-up: state snapshot + missed events + reconnect ---

    const catchUp = async (): Promise<void> => {
      // Kill any zombie EventSource (frozen-but-OPEN from background-tab throttle)
      // before fetching the snapshot, so the catch-up path is the sole writer of
      // state until reconnect() opens a fresh stream at the end. Buffered chunks
      // are dropped, not flushed: the snapshot already contains their text, and
      // flushing after the merge would append it twice.
      coalescer.dispose()
      close()
      setState((prev) => ({ ...prev, reconnecting: true }))

      // 1. Snapshot
      const stateRes = await fetch(`/api/executions/${runId}/state`)
      if (aborted) return
      if (!stateRes.ok) throw new Error(`state fetch failed: ${stateRes.status}`)
      const snapshot = (await stateRes.json()) as StateSnapshot
      if (aborted) return

      setState((prev) => mergeSnapshot(prev, snapshot))
      lastEventIdRef.current = snapshot.lastEventId

      // 2. Terminal? Don't reconnect SSE — we're done.
      if (
        snapshot.status === 'complete' ||
        snapshot.status === 'error' ||
        snapshot.status === 'cancelled'
      ) {
        setState((prev) => ({
          ...prev,
          reconnecting: false,
          status: snapshot.status as ExecutionStreamState['status'],
        }))
        return
      }

      // 3. Fetch missed events since snapshot.lastEventId
      const eventsRes = await fetch(
        `/api/executions/${runId}/events?after=${snapshot.lastEventId}`,
      )
      if (aborted) return
      if (!eventsRes.ok) throw new Error(`events fetch failed: ${eventsRes.status}`)
      const { events, lastEventId: newLast, terminal } = (await eventsRes.json()) as {
        events: Array<ExecutionEvent & { _eventId?: number }>
        lastEventId: number
        terminal?: boolean
      }
      if (aborted) return

      // 4. Apply missed events through the shared dispatcher
      setState((prev) => {
        let next = prev
        for (const ev of events) {
          next = dispatchEvent(next, ev)
        }
        return next
      })
      lastEventIdRef.current = newLast

      if (terminal) {
        setState((prev) => ({ ...prev, reconnecting: false }))
        return
      }

      // 5. Reopen SSE with lastEventId query param
      setState((prev) => ({ ...prev, reconnecting: false }))
      connect()
    }

    const catchUpWithRetry = async (): Promise<void> => {
      if (catchUpInFlight || aborted) return
      catchUpInFlight = true
      try {
        const delays = [500, 1500, 4000]
        for (let attempt = 0; attempt < delays.length; attempt++) {
          if (aborted) return
          try {
            setState((prev) => ({ ...prev, reconnectAttempts: prev.reconnectAttempts + 1 }))
            await catchUp()
            return
          } catch (err) {
            if (aborted) return
            if (attempt === delays.length - 1) {
              console.error('[use-execution-stream] reconnect failed', err)
              setState((prev) => ({
                ...prev,
                status: 'error',
                error: 'Reconnection failed after 3 attempts',
                reconnecting: false,
              }))
              return
            }
             
            await new Promise((r) => setTimeout(r, delays[attempt]!))
          }
        }
      } finally {
        catchUpInFlight = false
      }
    }

    // --- Initial connect ---
    connect()

    // --- visibilitychange listener ---
    // Two trigger conditions:
    // (a) Connection is dead — explicit close, network error, or readyState CLOSED.
    // (b) Connection appears OPEN but no event arrived in STALENESS_THRESHOLD_MS.
    //     Background-tab throttling pauses the TCP read at the kernel level,
    //     leaving readyState=OPEN and no `error` event — we'd otherwise sit
    //     looking at stale UI forever. catchUp() force-closes the zombie
    //     EventSource and rebuilds state from /state + /events.
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      const st = statusRef.current
      const isActive = st === 'running' || st === 'connecting' || st === 'error'
      if (!isActive) return
      const es = eventSourceRef.current
      const isDead = !es || es.readyState === EventSource.CLOSED
      const isStale =
        lastEventReceivedAtRef.current > 0 &&
        Date.now() - lastEventReceivedAtRef.current > STALENESS_THRESHOLD_MS
      if (isDead || isStale) {
        if (isStale && !isDead) {
          console.debug('[exec-stream] forcing catch-up: stale')
        }
        void catchUpWithRetry()
      }
    }
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      aborted = true
      coalescer.dispose()
      document.removeEventListener('visibilitychange', onVisible)
      close()
    }
  }, [runId, close])

  // Memoized: this hook re-renders per SSE event; a fresh array identity on
  // every render made every downstream effect keyed on it re-fire per token.
  const nodeLogsArray = useMemo(
    () => Array.from(state.nodeLogs.values()),
    [state.nodeLogs],
  )

  // Stable result identity: consumers receive this whole object as a prop
  // (ExecutionMonitor), so a fresh object per render would defeat their memo.
  return useMemo(
    () => ({ ...state, nodeLogsArray }),
    [state, nodeLogsArray],
  )
}
