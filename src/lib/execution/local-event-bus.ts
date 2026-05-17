/**
 * Local in-process event bus for the localhost-inline execution mode.
 *
 * Background — three execution topologies exist in this codebase:
 *   1. Vercel cloud:        inline executor + Upstash REST list polling
 *   2. Docker self-host:    BullMQ worker (separate process) + ioredis pub/sub
 *   3. Localhost dev:       inline executor in the same Node process as the
 *                           SSE stream route — no cross-process boundary
 *
 * Topology 3 has no transport in the original design: it inherits the Vercel
 * branch via FORCE_INLINE_EXECUTION but cannot use Upstash REST without
 * cloud credentials. Since executor and stream live in the SAME Node process
 * during local dev, an in-memory EventEmitter is sufficient and avoids the
 * extra round-trip through Redis.
 *
 * Events are buffered per runId so a stream that subscribes after the executor
 * has already emitted (the common case — POST /api/executions returns before
 * the browser opens GET /stream) still replays from event 0. The buffer is
 * disposed 30 s after a terminal event so tab-refocus replays still work.
 */

import { EventEmitter } from "node:events"

interface BusState {
  emitter: EventEmitter
  buffer: Array<{ event: string; data: unknown }>
  disposed: boolean
}

const buses = new Map<string, BusState>()

function getOrCreate(runId: string): BusState {
  let state = buses.get(runId)
  if (!state) {
    state = { emitter: new EventEmitter(), buffer: [], disposed: false }
    state.emitter.setMaxListeners(50)
    buses.set(runId, state)
  }
  return state
}

export function publishLocal(runId: string, event: string, data: unknown): void {
  const state = getOrCreate(runId)
  if (state.disposed) return
  state.buffer.push({ event, data })
  state.emitter.emit("event", event, data)
  if (event === "run:complete" || event === "run:error" || event === "run:cancelled") {
    setTimeout(() => {
      state.disposed = true
      state.emitter.removeAllListeners()
      buses.delete(runId)
    }, 30_000)
  }
}

export interface LocalBusSubscription {
  buffered: ReadonlyArray<{ event: string; data: unknown }>
  unsubscribe: () => void
}

export function subscribeLocal(
  runId: string,
  handler: (event: string, data: unknown) => void
): LocalBusSubscription {
  const state = getOrCreate(runId)
  const buffered = state.buffer.slice()
  state.emitter.on("event", handler)
  return {
    buffered,
    unsubscribe: () => state.emitter.off("event", handler),
  }
}

export function isLocalInlineMode(): boolean {
  return !!process.env.FORCE_INLINE_EXECUTION && !process.env.VERCEL
}
