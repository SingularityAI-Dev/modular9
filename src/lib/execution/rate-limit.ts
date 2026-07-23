/**
 * Execution-start rate-limit helper.
 *
 * - Runs: 60 per rolling hour per user (exec:start:{userId})
 * - Applied at every endpoint that can enqueue a workflow run (manual start,
 *   retry, chat, webhook): the most expensive surface in the product (LLM
 *   token spend against BYOK/guest keys) was previously unmetered.
 * - Sliding window via @upstash/ratelimit (same pattern as
 *   knowledge-base/rate-limit.ts)
 * - Fail-OPEN on Redis error: availability over strictness; callers are
 *   already authenticated (or HMAC-verified for webhooks).
 * - Lazy instantiation to avoid cold-start Redis connection when not needed.
 *
 * SERVER-ONLY (route handlers).
 */

import { Ratelimit } from "@upstash/ratelimit"
import { Redis } from "@upstash/redis"

let redisClient: Redis | null = null
let startLimiter: Ratelimit | null = null

function getRedisClient(): Redis {
  if (redisClient) return redisClient
  const url = process.env.REDIS_KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.REDIS_KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN
  if (!url || !token) {
    throw new Error("Upstash Redis not configured (REDIS_KV_REST_API_URL/UPSTASH_REDIS_REST_URL missing)")
  }
  redisClient = new Redis({ url, token })
  return redisClient
}

function getStartLimiter(): Ratelimit {
  if (startLimiter) return startLimiter
  startLimiter = new Ratelimit({
    redis: getRedisClient(),
    limiter: Ratelimit.slidingWindow(60, "1 h"),
    prefix: "exec:start",
  })
  return startLimiter
}

export type ExecutionRateLimitResult =
  | { ok: true }
  | { ok: false; status: 429; body: object; headers: Record<string, string> }

export async function checkExecutionStartLimit(userId: string): Promise<ExecutionRateLimitResult> {
  try {
    const result = await getStartLimiter().limit(userId)
    if (!result.success) {
      const retryAfterSeconds = Math.max(1, Math.ceil((result.reset - Date.now()) / 1000))
      return {
        ok: false,
        status: 429,
        body: {
          error: "Rate limit exceeded: 60 workflow executions per hour",
          retryAfterSeconds,
          limit: result.limit,
          used: result.limit - result.remaining,
        },
        headers: { "Retry-After": String(retryAfterSeconds) },
      }
    }
    return { ok: true }
  } catch (err) {
    // Fail-OPEN: log and allow (matches KB limiter policy D-13)
    console.error("[exec-rate-limit] Redis failure, failing OPEN:", err)
    return { ok: true }
  }
}
