/**
 * Shared BullMQ Queue instance for workflow execution jobs.
 *
 * Exported here so both Next.js API routes (for enqueue) and
 * the standalone worker process (for processing) can import the
 * same queue configuration without duplication.
 *
 * Queue name: 'workflow-executions'
 * Connection: ioredis-compatible — uses REDIS_URL if set, otherwise localhost:6379
 *
 * SERVER-SIDE ONLY — never import from client components.
 */

import { Queue } from "bullmq"
import type { ExecutionJobData } from "@/types/execution"

// ---------------------------------------------------------------------------
// Redis connection config
// ---------------------------------------------------------------------------

// BullMQ uses ioredis internally. ioredis supports URL-string construction
// but the BullMQ connection option expects an ioredis-compatible config object.
// Parse the URL to extract host/port/auth/tls so BullMQ can connect to Upstash.
type RedisConnectionConfig = {
  host: string
  port: number
  username?: string
  password?: string
  tls?: Record<string, never>
  family?: 0
}

function parseRedisConnection(): RedisConnectionConfig {
  const url = process.env.REDIS_URL
  if (url) {
    try {
      const parsed = new URL(url)
      const isTls = parsed.protocol === "rediss:"
      return {
        host: parsed.hostname || "localhost",
        port: Number(parsed.port) || (isTls ? 6380 : 6379),
        username: parsed.username || undefined,
        password: parsed.password ? decodeURIComponent(parsed.password) : undefined,
        ...(isTls ? { tls: {} as Record<string, never> } : {}),
        // Upstash/serverless: prefer IPv4+IPv6 auto
        family: 0 as const,
      }
    } catch {
      // Fall through to defaults if URL is malformed
    }
  }
  return {
    host: process.env.REDIS_HOST ?? "localhost",
    port: Number(process.env.REDIS_PORT ?? 6379),
  }
}

// ---------------------------------------------------------------------------
// Queue instance
// ---------------------------------------------------------------------------

/**
 * Lazy-loaded BullMQ Queue for workflow execution jobs.
 * Deferred initialization avoids crashing at module import time
 * when Redis is unavailable (e.g. Vercel serverless cold start).
 *
 * Enqueue with: getExecutionQueue().add('workflow-execution', jobData)
 */
let _queue: Queue<ExecutionJobData> | null = null

export function getExecutionQueue(): Queue<ExecutionJobData> {
  if (!_queue) {
    _queue = new Queue<ExecutionJobData>("workflow-executions", {
      connection: parseRedisConnection(),
      defaultJobOptions: {
        removeOnComplete: { count: 100 },
        removeOnFail: { count: 50 },
      },
    })
    // Surface Redis/BullMQ connection failures (bad Upstash URL, TLS mismatch,
    // expired password) instead of silently dropping them.
    _queue.on("error", (err) => {
      console.error("[queue] BullMQ queue error:", err instanceof Error ? err.message : err)
    })
  }
  return _queue
}

/** @deprecated Use getExecutionQueue() instead */
export const executionQueue = {
  add: (...args: Parameters<Queue<ExecutionJobData>["add"]>) =>
    getExecutionQueue().add(...args),
}
