/**
 * DEPRECATED — This module is no longer used.
 *
 * Previously provided an in-process EventEmitter bridge for Vercel serverless
 * execution. This approach failed because the inline executor (running via
 * `after()`) and the SSE stream route run in separate Vercel function
 * instances with separate memory spaces — events emitted in one instance
 * were never received in the other.
 *
 * Replaced by Upstash Redis Lists (RPUSH/LRANGE):
 * - inline-executor.ts: RPUSH events to `run:{runId}:events`
 * - stream/route.ts: LRANGE polls every 500ms for new events
 *
 * This file is kept as an empty module to avoid broken imports during
 * transition. It can be safely deleted once all references are confirmed
 * removed.
 */
