/**
 * In-process event emitter for Vercel serverless execution.
 *
 * On Vercel, the inline executor and the SSE stream route run in the same
 * Node.js process (the SSE route starts first, then `after()` triggers the
 * inline executor). Redis PUBLISH/SUBSCRIBE cannot be used because Upstash
 * Redis uses an HTTP protocol that does not support pub/sub commands.
 *
 * This module provides a simple EventEmitter bridge keyed by runId:
 * - The inline executor calls `emitExecutionEvent(runId, event)` to publish
 * - The SSE stream route calls `onExecutionEvent(runId, listener)` to subscribe
 * - The emitter for a runId is automatically cleaned up when a terminal event
 *   is emitted (run:complete, run:error, run:cancelled)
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
// Singleton registry — lives for the duration of the Node.js process
// ---------------------------------------------------------------------------

/**
 * Maps runId -> EventEmitter instance.
 *
 * Each run gets its own emitter so listeners for one run never receive
 * events from another run. Entries are created on first access and removed
 * when the run reaches a terminal state.
 */
const emitters = new Map<string, EventEmitter>()

// ---------------------------------------------------------------------------
// Terminal event detection
// ---------------------------------------------------------------------------

const TERMINAL_EVENTS = new Set(["run:complete", "run:error", "run:cancelled"])

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Returns (or creates) the EventEmitter for a given runId.
 * Used internally — prefer the higher-level helpers below.
 */
export function getEmitter(runId: string): EventEmitter {
  let emitter = emitters.get(runId)
  if (!emitter) {
    emitter = new EventEmitter()
    // Allow many listeners — each SSE connection + cleanup handlers
    emitter.setMaxListeners(20)
    emitters.set(runId, emitter)
  }
  return emitter
}

/**
 * Removes the EventEmitter for a runId, releasing memory.
 * Called automatically on terminal events, but can also be called
 * manually for cleanup (e.g. on SSE disconnect before run completes).
 */
export function removeEmitter(runId: string): void {
  const emitter = emitters.get(runId)
  if (emitter) {
    emitter.removeAllListeners()
    emitters.delete(runId)
  }
}

/**
 * Emits an execution event for a run. Called by the inline executor.
 *
 * If the event is terminal (run:complete, run:error, run:cancelled),
 * the emitter is scheduled for cleanup after a short delay to allow
 * listeners to process the final event.
 */
export function emitExecutionEvent(runId: string, event: ExecutionEvent): void {
  const emitter = getEmitter(runId)
  emitter.emit("event", event)

  // Auto-cleanup on terminal events (delay to let listeners process)
  if (TERMINAL_EVENTS.has(event.event)) {
    setTimeout(() => removeEmitter(runId), 1000)
  }
}

/**
 * Subscribes to execution events for a run. Called by the SSE stream route.
 *
 * Returns an unsubscribe function that the caller should invoke on cleanup
 * (e.g. when the SSE connection closes).
 */
export function onExecutionEvent(
  runId: string,
  listener: (event: ExecutionEvent) => void
): () => void {
  const emitter = getEmitter(runId)
  emitter.on("event", listener)

  return () => {
    emitter.off("event", listener)
  }
}
