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
// Parse the URL to extract host/port so BullMQ can connect regardless of format.
function parseRedisConnection(): { host: string; port: number } {
  const url = process.env.REDIS_URL
  if (url) {
    try {
      const parsed = new URL(url)
      return {
        host: parsed.hostname || "localhost",
        port: Number(parsed.port) || 6379,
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
 * Shared BullMQ Queue for workflow execution jobs.
 * Enqueue with: executionQueue.add('run', jobData)
 */
export const executionQueue = new Queue<ExecutionJobData>("workflow-executions", {
  connection: parseRedisConnection(),
  defaultJobOptions: {
    removeOnComplete: { count: 100 },
    removeOnFail: { count: 50 },
  },
})
