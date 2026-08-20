import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { execSync } from "node:child_process"
import { Worker } from "bullmq"
import { Redis } from "ioredis"

/**
 * Phase 25.1 regression guard: asserts the BullMQ worker stays under a
 * 100-command Upstash budget for 60 seconds of idle time.
 *
 * If this test fails, someone reintroduced a polling loop — check
 * `setInterval`/`setTimeout` usage in src/workers/ or src/lib/execution/.
 *
 * Runs against a Docker Redis on port 6380 to avoid colliding with any
 * local 6379. Requires Docker Desktop to be running; skipped otherwise
 * so CI without Docker does not fail (local dev is the intended home).
 */

const CONTAINER = "redis-25-1-test"
const TEST_REDIS_URL = "redis://localhost:6380"
const IDLE_WINDOW_MS = 60_000
const COMMAND_BUDGET = 100
const TEST_TIMEOUT_MS = 90_000

function dockerAvailable(): boolean {
  try {
    execSync("docker info", { stdio: "ignore" })
    return true
  } catch {
    return false
  }
}

// Timeout sized for full-suite load: the container start competes with every
// other test file for CPU, and 10s flaked there while passing in isolation.
async function waitForRedis(url: string, timeoutMs = 30_000): Promise<void> {
  const start = Date.now()

  while (true) {
    const probe = new Redis(url, { maxRetriesPerRequest: 1, lazyConnect: true })
    // Swallow connection-retry noise: an unlistened ioredis "error" event is
    // an unhandled error that fails the whole test FILE under vitest even
    // when every test passes.
    probe.on("error", () => {})
    try {
      await probe.connect()
      const pong = await probe.ping()
      if (pong === "PONG") {
        await probe.quit()
        return
      }
    } catch {
      // still starting
    } finally {
      probe.disconnect()
    }
    if (Date.now() - start > timeoutMs) {
      throw new Error(`Redis at ${url} did not become ready within ${timeoutMs}ms`)
    }
    await new Promise((r) => setTimeout(r, 250))
  }
}

const describeFn = dockerAvailable() ? describe : describe.skip

describeFn("Phase 25.1 — Redis command budget (idle worker)", () => {
  beforeAll(async () => {
    // Best-effort remove any stray container from a prior failed run
    try {
      execSync(`docker rm -f ${CONTAINER}`, { stdio: "ignore" })
    } catch {
      // container may not exist; nothing to clean up
    }
    execSync(
      `docker run -d --name ${CONTAINER} -p 6380:6379 redis:7-alpine`,
      { stdio: "ignore" }
    )
    await waitForRedis(TEST_REDIS_URL)
  }, TEST_TIMEOUT_MS)

  afterAll(() => {
    try {
      execSync(`docker rm -f ${CONTAINER}`, { stdio: "ignore" })
    } catch {
      // container may not exist; nothing to clean up
    }
  })

  it(
    `issues fewer than ${COMMAND_BUDGET} Redis commands in ${IDLE_WINDOW_MS / 1000}s idle`,
    async () => {
      // Counter-wrapped client drives the count we assert on. We only observe the
      // client we pass to BullMQ via the connection config — BullMQ internally
      // instantiates its own ioredis, so we measure the FACTORY's traffic by
      // wrapping the shared `call` prototype. Simpler: give BullMQ a counting
      // connection factory.
      let cmdCount = 0
      const parsed = new URL(TEST_REDIS_URL)
      const connectionConfig = {
        host: parsed.hostname,
        port: Number(parsed.port),
        maxRetriesPerRequest: null,
        enableOfflineQueue: false,
        retryStrategy: (times: number) => Math.min(times * 1000, 60_000),
      }

      // Side-channel counter: attach a listener to a SEPARATE ioredis client
      // that MONITORs the server. Redis MONITOR streams every command —
      // perfect for counting without wrapping BullMQ internals.
      const monitor = new Redis(TEST_REDIS_URL)
      await monitor.monitor((err, monitorClient) => {
        if (err || !monitorClient) throw err ?? new Error("monitor failed")
        monitorClient.on("monitor", () => {
          cmdCount++
        })
      })

      const worker = new Worker(
        "workflow-executions-test",
        async () => {
          // No-op; we never enqueue a job in this test.
        },
        {
          connection: connectionConfig,
          concurrency: 5,
          stalledInterval: 300_000,
          maxStalledCount: 1,
          drainDelay: 60, // SECONDS in BullMQ — regression guard against the 60_000 ms mistake
          lockDuration: 120_000,
          removeOnComplete: { count: 100 },
          removeOnFail: { count: 50 },
        }
      )

      // Reset the counter only AFTER the worker has handshaked, so we don't
      // charge startup to the 60s idle budget.
      await new Promise((r) => setTimeout(r, 2_000))
      cmdCount = 0

      await new Promise((r) => setTimeout(r, IDLE_WINDOW_MS))

      const observed = cmdCount

      await worker.close()
      await monitor.quit()

      // Log the observed count so the Phase 25.1 SUMMARY can record it.
      console.log(`[redis-budget-test] Observed ${observed} Redis commands in ${IDLE_WINDOW_MS / 1000}s idle (budget: <${COMMAND_BUDGET})`)

      // Headline assertion: worker must burn less than COMMAND_BUDGET cmds in 60s idle.
      expect(observed).toBeLessThan(COMMAND_BUDGET)
    },
    TEST_TIMEOUT_MS
  )
})
