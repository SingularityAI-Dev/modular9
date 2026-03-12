/**
 * In-process event emitter with replay buffer for Vercel serverless execution.
 *
 * On Vercel, the inline executor and the SSE stream route run in the same
 * Node.js process (the SSE route starts first, then `after()` triggers the
 * inline executor). Redis PUBLISH/SUBSCRIBE cannot be used because Upstash
 * Redis uses an HTTP protocol that does not support pub/sub commands.
 *
 * This module provides a buffered EventEmitter bridge keyed by runId:
 * - The inline executor calls `emitExecutionEvent(runId, event)` to publish
 * - The SSE stream route calls `subscribeToRun(runId, listener)` to subscribe
 *   — this immediately replays any buffered events that fired before the
 *   subscriber connected, then streams live events going forward
 * - The buffer and emitter for a runId are automatically cleaned up when a
 *   terminal event is emitted (run:complete, run:error, run:cancelled)
 *   with a 30-second delay to allow late subscribers
 *
 * For the Docker/self-host path (BullMQ worker), this module is NOT used.
 * The worker runs in a separate process and correctly uses Redis pub/sub
 * via ioredis TCP connections.
 *
 * SERVER-SIDE ONLY — never import from client components.
 */

import { EventEmitter } from "node:events"
import type { ExecutionEvent } from "@/types/execution"

// ---------------------------------------------------------------------------
// Singleton registries — live for the duration of the Node.js process
// ---------------------------------------------------------------------------

/** Maps runId -> EventEmitter instance */
const emitters = new Map<string, EventEmitter>()

/** Maps runId -> buffered events (replayed to late subscribers) */
const eventBuffers = new Map<string, ExecutionEvent[]>()

// ---------------------------------------------------------------------------
// Terminal event detection
// ---------------------------------------------------------------------------

const TERMINAL_EVENTS = new Set(["run:complete", "run:error", "run:cancelled"])

/** Buffer + emitter TTL after terminal event (prevents memory leaks) */
const CLEANUP_DELAY_MS = 30_000

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Returns (or creates) the EventEmitter for a given runId.
 */
export function getEmitter(runId: string): EventEmitter {
  let emitter = emitters.get(runId)
  if (!emitter) {
    emitter = new EventEmitter()
    emitter.setMaxListeners(20)
    emitters.set(runId, emitter)
  }
  return emitter
}

/**
 * Removes the EventEmitter and event buffer for a runId, releasing memory.
 */
export function removeEmitter(runId: string): void {
  const emitter = emitters.get(runId)
  if (emitter) {
    emitter.removeAllListeners()
    emitters.delete(runId)
  }
  eventBuffers.delete(runId)
}

/**
 * Emits an execution event for a run. Called by the inline executor.
 *
 * Events are both buffered (for late subscribers) and emitted live
 * (for already-connected subscribers). If the event is terminal,
 * cleanup is scheduled after CLEANUP_DELAY_MS.
 */
export function emitExecutionEvent(runId: string, event: ExecutionEvent): void {
  // Buffer the event for replay
  let buffer = eventBuffers.get(runId)
  if (!buffer) {
    buffer = []
    eventBuffers.set(runId, buffer)
  }
  buffer.push(event)

  // Emit live to any active listeners
  const emitter = getEmitter(runId)
  emitter.emit("event", event)

  // Auto-cleanup on terminal events (delay to let late subscribers catch up)
  if (TERMINAL_EVENTS.has(event.event)) {
    setTimeout(() => removeEmitter(runId), CLEANUP_DELAY_MS)
  }
}

/**
 * Subscribes to execution events for a run with replay support.
 *
 * Immediately flushes any buffered events to the listener (events that
 * fired before this subscriber connected), then attaches for live events.
 * This eliminates the race condition where the inline executor starts
 * emitting before the SSE stream route has subscribed.
 *
 * Returns an unsubscribe function.
 */
export function subscribeToRun(
  runId: string,
  listener: (event: ExecutionEvent) => void
): () => void {
  // 1. Replay buffered events immediately
  const buffer = eventBuffers.get(runId)
  if (buffer) {
    for (const event of buffer) {
      listener(event)
    }
  }

  // 2. Attach for live events going forward
  const emitter = getEmitter(runId)
  emitter.on("event", listener)

  return () => {
    emitter.off("event", listener)
  }
}

/**
 * @deprecated Use subscribeToRun() which includes replay support.
 * Kept for backward compatibility.
 */
export function onExecutionEvent(
  runId: string,
  listener: (event: ExecutionEvent) => void
): () => void {
  return subscribeToRun(runId, listener)
}
