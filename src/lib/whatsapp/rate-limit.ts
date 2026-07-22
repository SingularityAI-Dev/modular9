/**
 * WhatsApp send rate-limit helper.
 *
 * - Sends: 30 per rolling hour per user (wa:send:{userId})
 * - Sliding window via @upstash/ratelimit (same pattern as knowledge-base/rate-limit.ts)
 * - Fail-OPEN on Redis error (availability over strictness; sends still require
 *   an authenticated, session-owning caller)
 * - Lazy instantiation to avoid cold-start Redis connection when not needed
 *
 * SERVER-ONLY (route handlers).
 */

import { Ratelimit } from "@upstash/ratelimit"
import { Redis } from "@upstash/redis"

let redisClient: Redis | null = null
let sendLimiter: Ratelimit | null = null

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

function getSendLimiter(): Ratelimit {
  if (sendLimiter) return sendLimiter
  sendLimiter = new Ratelimit({
    redis: getRedisClient(),
    limiter: Ratelimit.slidingWindow(30, "1 h"),
    prefix: "wa:send",
  })
  return sendLimiter
}

export type WhatsAppRateLimitResult =
  | { ok: true }
  | { ok: false; status: 429; body: object; headers: Record<string, string> }

export async function checkWhatsAppSendLimit(userId: string): Promise<WhatsAppRateLimitResult> {
  try {
    const result = await getSendLimiter().limit(userId)
    if (!result.success) {
      const retryAfterSeconds = Math.max(1, Math.ceil((result.reset - Date.now()) / 1000))
      return {
        ok: false,
        status: 429,
        body: {
          error: "Rate limit exceeded: 30 WhatsApp sends per hour",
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
    console.error("[wa-rate-limit] Redis failure: failing OPEN:", err)
    return { ok: true }
  }
}
