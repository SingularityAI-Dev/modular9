/**
 * Health check endpoint — used by Docker healthcheck and the setup page.
 *
 * Returns JSON with the status of the three critical subsystems:
 *   - db: PostgreSQL connectivity (SELECT 1)
 *   - redis: Redis connectivity (PING)
 *   - worker: Worker process heartbeat (last seen within 60 seconds)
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

/** Heartbeat key written by the execution worker every 30 seconds */
const WORKER_HEARTBEAT_KEY = "modular9:worker:heartbeat"

/** Maximum age (ms) for a worker heartbeat before it is considered stale */
const WORKER_HEARTBEAT_MAX_AGE_MS = 60_000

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
  const client = createHealthRedisClient()
  try {
    await client.connect()
    const lastSeenRaw = await client.hget(WORKER_HEARTBEAT_KEY, "last_seen")
    if (!lastSeenRaw) {
      return { ok: false, error: "No heartbeat found — worker may not be running" }
    }
    const lastSeen = Number(lastSeenRaw)
    const age = Date.now() - lastSeen
    if (age > WORKER_HEARTBEAT_MAX_AGE_MS) {
      return { ok: false, error: `Worker heartbeat is stale (${Math.round(age / 1000)}s ago)` }
    }
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Unknown error" }
  } finally {
    client.disconnect()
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
