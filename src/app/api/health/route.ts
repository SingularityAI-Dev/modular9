/**
 * Health check endpoint — used by Docker healthcheck and the setup page.
 *
 * Returns JSON with the status of the three critical subsystems:
 *   - db: PostgreSQL connectivity (SELECT 1)
 *   - redis: Redis connectivity (PING)
 *   - worker: Worker process liveness (HTTP probe of worker /health, or no-op locally)
 *
 * Responds with HTTP 200 if all checks pass, 503 if any fail.
 *
 * Requires Node.js runtime (ioredis uses TCP; Edge runtime only supports fetch/crypto).
 * force-dynamic prevents Next.js from caching health responses.
 */

import { Redis } from "ioredis"
import { sql } from "drizzle-orm"
import { db } from "@/lib/db"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * Creates a short-lived ioredis client for health check use.
 * Connects with no retry to fail fast if Redis is unavailable.
 */
function createHealthRedisClient(): Redis {
  const url = process.env.REDIS_URL
  if (url) {
    return new Redis(url, { maxRetriesPerRequest: 0, lazyConnect: true })
  }
  return new Redis({
    host: process.env.REDIS_HOST ?? "localhost",
    port: Number(process.env.REDIS_PORT ?? 6379),
    maxRetriesPerRequest: 0,
    lazyConnect: true,
  })
}

interface CheckResult {
  ok: boolean
  error?: string
  url?: string
}

async function checkDatabase(): Promise<CheckResult> {
  try {
    await db.execute(sql`SELECT 1`)
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Unknown error" }
  }
}

async function checkRedis(): Promise<CheckResult> {
  const client = createHealthRedisClient()
  try {
    await client.connect()
    const pong = await client.ping()
    return { ok: pong === "PONG" }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Unknown error" }
  } finally {
    client.disconnect()
  }
}

async function checkWorker(): Promise<CheckResult> {
  const url = process.env.RENDER_EXTERNAL_URL
  if (!url) {
    // Local/self-host without a remote worker — no-op (worker liveness is
    // implicit when the BullMQ worker runs in-process on the same host).
    return { ok: true }
  }
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/health`, {
      method: "GET",
      signal: AbortSignal.timeout(5_000),
    })
    if (!res.ok) {
      return { ok: false, error: `Worker /health returned ${res.status}`, url }
    }
    return { ok: true, url }
  } catch (err) {
    return {
      ok: false,
      error: `Worker /health unreachable: ${err instanceof Error ? err.message : String(err)}`,
      url,
    }
  }
}

export async function GET() {
  const [dbResult, redisResult, workerResult] = await Promise.allSettled([
    checkDatabase(),
    checkRedis(),
    checkWorker(),
  ])

  const db_status: CheckResult =
    dbResult.status === "fulfilled"
      ? dbResult.value
      : { ok: false, error: String(dbResult.reason) }

  const redis_status: CheckResult =
    redisResult.status === "fulfilled"
      ? redisResult.value
      : { ok: false, error: String(redisResult.reason) }

  const worker_status: CheckResult =
    workerResult.status === "fulfilled"
      ? workerResult.value
      : { ok: false, error: String(workerResult.reason) }

  const allOk = db_status.ok && redis_status.ok && worker_status.ok

  return Response.json(
    {
      ok: allOk,
      db: db_status,
      redis: redis_status,
      worker: worker_status,
    },
    { status: allOk ? 200 : 503 }
  )
}
