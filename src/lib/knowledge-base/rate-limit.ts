/**
 * Knowledge Base rate-limit helper (Phase 29 — KB-LAUNCH-03, D-09 to D-15).
 *
 * - Uploads: 20 per rolling hour per user (kb:upload:{userId})
 * - Ingests (upload + URL): 100 per rolling day per user (kb:ingest:{userId})
 * - Sliding windows via @upstash/ratelimit (prevents hour-boundary burst, D-10)
 * - Fail-OPEN on Redis error (D-13)
 * - Lazy instantiation to avoid cold-start Redis connection when not needed
 *
 * SERVER-ONLY (route handlers).
 */

import { Ratelimit } from "@upstash/ratelimit"
import { Redis } from "@upstash/redis"

let redisClient: Redis | null = null
let uploadLimiter: Ratelimit | null = null
let ingestLimiter: Ratelimit | null = null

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

function getUploadLimiter(): Ratelimit {
  if (uploadLimiter) return uploadLimiter
  uploadLimiter = new Ratelimit({
    redis: getRedisClient(),
    limiter: Ratelimit.slidingWindow(20, "1 h"),
    prefix: "kb:upload",
  })
  return uploadLimiter
}

function getIngestLimiter(): Ratelimit {
  if (ingestLimiter) return ingestLimiter
  ingestLimiter = new Ratelimit({
    redis: getRedisClient(),
    limiter: Ratelimit.slidingWindow(100, "1 d"),
    prefix: "kb:ingest",
  })
  return ingestLimiter
}

export type RateLimitResult =
  | { ok: true }
  | { ok: false; status: 429; body: object; headers: Record<string, string> }

/**
 * Check both limiters as applicable per kind:
 *   - 'upload' → check upload limiter (20/hour); if pass, check ingest limiter (100/day)
 *   - 'url-ingest' → check ingest limiter only
 * Returns { ok: true } on pass, or a ready-to-return 429 bag on rejection.
 * Fails OPEN on Redis errors (logs, returns { ok: true }).
 */
export async function checkKBRateLimit(
  userId: string,
  kind: "upload" | "url-ingest",
): Promise<RateLimitResult> {
  try {
    if (kind === "upload") {
      const uploadResult = await getUploadLimiter().limit(userId)
      if (!uploadResult.success) {
        const retryAfterSeconds = Math.max(1, Math.ceil((uploadResult.reset - Date.now()) / 1000))
        return {
          ok: false,
          status: 429,
          body: {
            error: "Rate limit exceeded — 20 uploads per hour",
            retryAfterSeconds,
            limit: uploadResult.limit,
            used: uploadResult.limit - uploadResult.remaining,
          },
          headers: { "Retry-After": String(retryAfterSeconds) },
        }
      }
    }

    const ingestResult = await getIngestLimiter().limit(userId)
    if (!ingestResult.success) {
      const retryAfterSeconds = Math.max(1, Math.ceil((ingestResult.reset - Date.now()) / 1000))
      return {
        ok: false,
        status: 429,
        body: {
          error: "Rate limit exceeded — 100 ingests per day",
          retryAfterSeconds,
          limit: ingestResult.limit,
          used: ingestResult.limit - ingestResult.remaining,
        },
        headers: { "Retry-After": String(retryAfterSeconds) },
      }
    }

    return { ok: true }
  } catch (err) {
    // D-13: fail-OPEN — log and allow
    console.error("[kb-rate-limit] Redis failure — failing OPEN:", err)
    return { ok: true }
  }
}
