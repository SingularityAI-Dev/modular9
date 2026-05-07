#!/usr/bin/env node
// Phase 26 UAT driver — exercises the kb-ingest pipeline against the
// already-running worker and writes verbatim per-test JSON for review.
//
// What it tests:
//   1. Happy path:       PDF → queued → processing → indexed (Redis events captured)
//   2. Transient retry:  attempts 0+1 throw NIM 429, attempt 2 succeeds (~6+s elapsed)
//   3. Terminal failure: corrupt PDF → status=failed in single attempt, humanized error
//   4. FK CASCADE:       DELETE knowledge_bases removes its kb_documents rows
//   5. Graceful drain:   manual SIGTERM doc emitted (cannot safely automate)
//
// Prereqs:
//   * Worker running (`pnpm worker:dev` in another terminal)
//   * .env.local has DATABASE_URL + REDIS_URL set
//   * At least one user has a stored NVIDIA credential (or set UAT_USER_ID)
//   * For Test 2: worker started with KB_UAT_TRANSIENT_MODE=true
//
// Run:
//   pnpm uat:phase-26
//   (or `pnpm tsx --env-file=.env.local .planning/phases/26-document-ingestion-queue-worker-handler/uat/run-uat.mjs`)
//
// Env knobs:
//   UAT_USER_ID       — explicit user to own the test KB (default: first user with NVIDIA cred)
//   UAT_KB_ID         — reuse an existing KB (default: creates a fresh UAT KB per run)
//   UAT_TIMEOUT_MS    — terminal-state poll timeout (default 60000)
//   UAT_SKIP_TEST_2   — skip transient retry test ("true" to skip)

import { writeFile, readFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { dirname, join } from "node:path"
import postgres from "postgres"
import { drizzle } from "drizzle-orm/postgres-js"
import { eq, sql } from "drizzle-orm"
import Redis from "ioredis"

// tsx compiles project TS files to CJS; importing named exports from .mjs
// requires going through `.default` (ESM-imports-CJS interop).
import schemaModule from "../../../../src/lib/db/schema"
import queueModule from "../../../../src/lib/queue/kb-ingest"
import typesModule from "../../../../src/types/kb-ingest"

const schema = schemaModule.default ?? schemaModule
const { kbDocuments, knowledgeBases, encryptedCredentials } = schema
const { enqueueIngest } = queueModule.default ?? queueModule
const { kbProgressChannel } = typesModule.default ?? typesModule

const __dirname = dirname(fileURLToPath(import.meta.url))
const TIMEOUT_MS = Number(process.env.UAT_TIMEOUT_MS ?? 60000)
const FIXTURES_DIR = join(__dirname, "..", "..", "..", "..", "tests", "fixtures", "kb")
const UAT_TRANSIENT_SENTINEL = "__UAT_FORCE_TRANSIENT_FAIL__"

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

function buildDbClient() {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error("DATABASE_URL not set — run via `pnpm uat:phase-26` to load .env.local")
  const client = postgres(url, { max: 2, prepare: false })
  return { db: drizzle(client), client }
}

function buildRedisClient() {
  const url = process.env.REDIS_URL
  if (!url) throw new Error("REDIS_URL not set")
  const parsed = new URL(url)
  const isTls = parsed.protocol === "rediss:"
  return new Redis({
    host: parsed.hostname || "localhost",
    port: Number(parsed.port) || (isTls ? 6380 : 6379),
    username: parsed.username || undefined,
    password: parsed.password ? decodeURIComponent(parsed.password) : undefined,
    ...(isTls ? { tls: {} } : {}),
    family: 0,
    maxRetriesPerRequest: null,
  })
}

async function findEligibleUser(db) {
  if (process.env.UAT_USER_ID) return process.env.UAT_USER_ID
  const rows = await db
    .select({ userId: encryptedCredentials.userId })
    .from(encryptedCredentials)
    .where(eq(encryptedCredentials.provider, "nvidia"))
    .limit(1)
  if (!rows.length) {
    throw new Error(
      "No user has a stored NVIDIA credential. Set UAT_USER_ID env var or add a NIM key under Settings → Credentials.",
    )
  }
  return rows[0].userId
}

async function ensureUatKb(db, userId) {
  if (process.env.UAT_KB_ID) return process.env.UAT_KB_ID
  const inserted = await db
    .insert(knowledgeBases)
    .values({
      userId,
      name: `UAT-Phase26-${Date.now()}`,
      description: "Auto-created by Phase 26 UAT driver",
    })
    .returning({ id: knowledgeBases.id })
  return inserted[0].id
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Poll kb_documents.status until terminal.
 *
 * BullMQ's `failed` event fires on EVERY attempt failure (not just terminal),
 * and the worker's `kbIngestWorker.on('failed')` handler unconditionally writes
 * `status='failed'`. So during a retry cycle, status can flip:
 *   queued → failed (transient, after attempt 0 throw) → processing (retry
 *   begins) → indexed (final success).
 *
 * To avoid mistaking the transient mid-retry 'failed' for a terminal state, we
 * treat 'indexed' as immediately terminal but require 'failed' to remain
 * stable for STABILITY_MS before declaring it terminal. If status flips back
 * to 'processing' or 'queued' (= retry kicked in), the stability timer resets.
 *
 * Worker semantics intentionally not modified — final state is always correct,
 * only the intermediate state needs disambiguation on the driver side.
 */
async function pollDocument(db, documentId, timeoutMs) {
  const STABILITY_MS = 3000
  const t0 = Date.now()
  let failedSince = null

  while (Date.now() - t0 < timeoutMs) {
    const rows = await db
      .select()
      .from(kbDocuments)
      .where(eq(kbDocuments.id, documentId))
      .limit(1)
    const row = rows[0]
    if (row) {
      if (row.status === "indexed") return row
      if (row.status === "failed") {
        if (failedSince === null) failedSince = Date.now()
        if (Date.now() - failedSince >= STABILITY_MS) return row
      } else {
        // status reverted to processing/queued — a retry has started, reset.
        failedSince = null
      }
    }
    await new Promise((r) => setTimeout(r, 500))
  }
  const rows = await db
    .select()
    .from(kbDocuments)
    .where(eq(kbDocuments.id, documentId))
    .limit(1)
  return rows[0] ?? null
}

async function subscribeProgress(redis, kbId) {
  const events = []
  const channel = kbProgressChannel(kbId)
  const sub = redis.duplicate()
  // Fix 1: await subscribe so the first publish (queued) cannot race the
  // subscribe round-trip. ioredis returns a promise that resolves once the
  // SUBSCRIBE acknowledgment arrives.
  await sub.subscribe(channel)
  sub.on("message", (ch, msg) => {
    if (ch !== channel) return
    try {
      events.push({ at: new Date().toISOString(), event: JSON.parse(msg) })
    } catch {
      events.push({ at: new Date().toISOString(), raw: msg })
    }
  })
  return {
    events,
    stop: async () => {
      try {
        await sub.unsubscribe(channel)
        await sub.quit()
      } catch {
        sub.disconnect()
      }
    },
  }
}

function filterEventsForDoc(events, documentId) {
  return events.filter((e) => e.event && e.event.documentId === documentId)
}

/**
 * Fix 2: replace blind 500ms tail flush with event-driven wait. Polls the
 * in-memory `events` array every 100ms until a terminal event for the given
 * documentId is observed, or until `timeoutMs` elapses. Decouples driver
 * correctness from Upstash publish round-trip latency.
 */
async function waitForTerminalEvent(events, documentId, terminalTypes, timeoutMs) {
  const t0 = Date.now()
  while (Date.now() - t0 < timeoutMs) {
    const seen = events.some(
      (e) => e.event && e.event.documentId === documentId && terminalTypes.includes(e.event.type),
    )
    if (seen) return { observed: true, waitedMs: Date.now() - t0 }
    await new Promise((r) => setTimeout(r, 100))
  }
  return { observed: false, waitedMs: timeoutMs }
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

async function test01HappyPath({ db, redis, userId, kbId }) {
  const buffer = await readFile(join(FIXTURES_DIR, "plain.pdf"))
  const sub = await subscribeProgress(redis, kbId)
  const t0 = Date.now()
  const enq = await enqueueIngest({
    kbId,
    userId,
    sourceRef: `uat-happy-${Date.now()}.pdf`,
    buffer,
    mimeType: "application/pdf",
  })
  const final = await pollDocument(db, enq.documentId, TIMEOUT_MS)
  // Wait for the event matching pollDocument's final state. Filtering by the
  // specific status avoids returning early on a transient 'failed' event from
  // a mid-retry attempt — see waitForTerminalEvent docstring.
  const eventWait = await waitForTerminalEvent(
    sub.events,
    enq.documentId,
    [final?.status === "indexed" ? "indexed" : "failed"],
    5000,
  )
  await sub.stop()
  const docEvents = filterEventsForDoc(sub.events, enq.documentId)
  const elapsedMs = Date.now() - t0
  const types = docEvents.map((e) => e.event.type)

  const passed =
    final?.status === "indexed" &&
    (final.chunkCount ?? 0) > 0 &&
    !!final.indexedAt &&
    types.includes("queued") &&
    types.includes("processing") &&
    types.includes("indexed")

  return {
    test: "01-happy-path",
    passed,
    durationMs: elapsedMs,
    eventWait,
    enqueue: enq,
    finalRow: final,
    eventTypes: types,
    events: docEvents,
  }
}

async function test02TransientRetry({ db, redis, userId, kbId }) {
  if (process.env.UAT_SKIP_TEST_2 === "true") {
    return { test: "02-transient-retry", skipped: true, reason: "UAT_SKIP_TEST_2=true" }
  }
  const buffer = await readFile(join(FIXTURES_DIR, "plain.pdf"))
  const sourceRef = `${UAT_TRANSIENT_SENTINEL}-${Date.now()}.pdf`
  const sub = await subscribeProgress(redis, kbId)
  const t0 = Date.now()
  const enq = await enqueueIngest({ kbId, userId, sourceRef, buffer, mimeType: "application/pdf" })
  const final = await pollDocument(db, enq.documentId, TIMEOUT_MS)
  const eventWait = await waitForTerminalEvent(
    sub.events,
    enq.documentId,
    [final?.status === "indexed" ? "indexed" : "failed"],
    5000,
  )
  await sub.stop()
  const docEvents = filterEventsForDoc(sub.events, enq.documentId)
  const elapsedMs = Date.now() - t0
  const types = docEvents.map((e) => e.event.type)

  // Hook throws once on attempt 0; attempt 1 falls through to real ingest and succeeds.
  // Backoff = 2s minimum elapsed before attempt 1 starts.
  const passed =
    final?.status === "indexed" &&
    elapsedMs >= 2000 &&
    types.includes("indexed")

  return {
    test: "02-transient-retry",
    passed,
    durationMs: elapsedMs,
    eventWait,
    note:
      "Requires worker started with KB_UAT_TRANSIENT_MODE=true. " +
      "If passed=false AND elapsedMs<2000, the worker hook is not active — " +
      "restart worker with `KB_UAT_TRANSIENT_MODE=true KB_INGEST_QUEUE_NAME=kb-ingest-uat pnpm worker:dev`.",
    enqueue: enq,
    finalRow: final,
    eventTypes: types,
    events: docEvents,
  }
}

async function test03TerminalFailure({ db, redis, userId, kbId }) {
  const buffer = await readFile(join(FIXTURES_DIR, "corrupt.pdf"))
  const sub = await subscribeProgress(redis, kbId)
  const t0 = Date.now()
  const enq = await enqueueIngest({
    kbId,
    userId,
    sourceRef: `uat-terminal-${Date.now()}.pdf`,
    buffer,
    mimeType: "application/pdf",
  })
  const final = await pollDocument(db, enq.documentId, TIMEOUT_MS)
  const eventWait = await waitForTerminalEvent(
    sub.events,
    enq.documentId,
    [final?.status === "indexed" ? "indexed" : "failed"],
    5000,
  )
  await sub.stop()
  const docEvents = filterEventsForDoc(sub.events, enq.documentId)
  const elapsedMs = Date.now() - t0
  const types = docEvents.map((e) => e.event.type)

  // DocumentExtractionError is terminal → UnrecoverableError → 1 attempt → status=failed.
  // We assert no retry budget was consumed by counting 'processing' events
  // (one per attempt). Multiple 'processing' events would indicate retries.
  const errMsg = final?.errorMessage ?? ""
  const looksHumanized =
    typeof errMsg === "string" &&
    errMsg.length > 0 &&
    !errMsg.includes("    at ") && // no stack frames
    !errMsg.startsWith("Error: ")
  const processingCount = types.filter((t) => t === "processing").length
  const singleAttempt = processingCount === 1

  const passed =
    final?.status === "failed" &&
    looksHumanized &&
    singleAttempt &&
    types.includes("failed")

  return {
    test: "03-terminal-failure",
    passed,
    durationMs: elapsedMs,
    eventWait,
    enqueue: enq,
    finalRow: final,
    errorMessageLooksHumanized: looksHumanized,
    singleAttempt,
    processingEventCount: processingCount,
    eventTypes: types,
    events: docEvents,
  }
}

async function test04FkCascade({ db, userId }) {
  const kbInsert = await db
    .insert(knowledgeBases)
    .values({ userId, name: `UAT-Cascade-${Date.now()}`, description: "cascade test" })
    .returning({ id: knowledgeBases.id })
  const cascadeKbId = kbInsert[0].id

  const docInsert = await db
    .insert(kbDocuments)
    .values({
      kbId: cascadeKbId,
      userId,
      sourceRef: "cascade-test.pdf",
      sourceType: "pdf",
      status: "queued",
    })
    .returning({ id: kbDocuments.id })
  const cascadeDocId = docInsert[0].id

  const beforeRows = await db
    .select({ count: sql`count(*)::int` })
    .from(kbDocuments)
    .where(eq(kbDocuments.id, cascadeDocId))
  const beforeCount = Number(beforeRows[0]?.count ?? 0)

  await db.delete(knowledgeBases).where(eq(knowledgeBases.id, cascadeKbId))

  const afterRows = await db
    .select({ count: sql`count(*)::int` })
    .from(kbDocuments)
    .where(eq(kbDocuments.id, cascadeDocId))
  const afterCount = Number(afterRows[0]?.count ?? 0)

  const passed = beforeCount === 1 && afterCount === 0

  return {
    test: "04-fk-cascade",
    passed,
    seededKbId: cascadeKbId,
    seededDocId: cascadeDocId,
    beforeDeleteDocCount: beforeCount,
    afterDeleteDocCount: afterCount,
  }
}

const TEST_05_DOC = `# Test 5: Worker boot + SIGTERM graceful drain (manual)

This step cannot be safely automated by the driver — it requires sending SIGTERM
to the running worker and observing its drain behavior. Run these commands:

\`\`\`bash
# 1. Find the worker PID (pnpm worker:dev)
ps aux | grep -E "tsx.*execution.worker" | grep -v grep

# 2. Tail the worker log in another terminal (if not already visible).

# 3. Send SIGTERM
kill -TERM <worker_pid>

# 4. Verify graceful close on BOTH queues. Look for these log lines:
#      [worker] SIGTERM received, closing worker...
#      [worker] Worker closed gracefully
#    Plus an analogous log for kbIngestWorker (shutdown extension at execution.worker.ts:1239).

# 5. Verify in-flight jobs were released cleanly:
psql "$DATABASE_URL" -c "SELECT id, status, source_ref FROM kb_documents WHERE status='processing';"
# Any 'processing' rows here mean the worker died mid-job. They are eligible for
# retry by BullMQ once the worker boots back up (lockDuration: 120000ms).

# 6. Restart worker; confirm any 'processing' rows from step 5 transition to
#    'indexed' or 'failed'.
\`\`\`

If SIGTERM causes the worker to drop without logging "closed gracefully", the
shutdown handler in execution.worker.ts:1234-1241 is broken — flag as Phase 26 regression.
`

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const { db, client } = buildDbClient()
  const redis = buildRedisClient()
  const cleanup = async () => {
    try {
      await redis.quit()
    } catch {
      redis.disconnect()
    }
    try {
      await client.end({ timeout: 2 })
    } catch {
      /* swallow */
    }
  }

  let userId, kbId
  try {
    userId = await findEligibleUser(db)
    kbId = await ensureUatKb(db, userId)
  } catch (err) {
    console.error("[UAT] setup failed:", err?.message ?? err)
    await cleanup()
    process.exit(2)
  }

  console.log(`[UAT] userId=${userId}`)
  console.log(`[UAT] kbId=${kbId}`)
  console.log(`[UAT] timeoutMs=${TIMEOUT_MS}`)
  console.log(`[UAT] transientHook=${process.env.KB_UAT_TRANSIENT_MODE === "true" ? "(worker should have it)" : "(env var not visible to driver — check worker)"}`)

  const tests = [
    { file: "01-happy-path.json", run: () => test01HappyPath({ db, redis, userId, kbId }) },
    { file: "02-transient-retry.json", run: () => test02TransientRetry({ db, redis, userId, kbId }) },
    { file: "03-terminal-failure.json", run: () => test03TerminalFailure({ db, redis, userId, kbId }) },
    { file: "04-fk-cascade.json", run: () => test04FkCascade({ db, userId }) },
  ]

  // 5s cooldown between tests so the worker drains in-flight retry/connection
  // state cleanly before the next test enqueues. Without this, Test 2's retry
  // traffic destabilizes the Upstash connection and Test 3 stalls mid-handler.
  const COOLDOWN_MS = 5000

  const results = []
  for (let i = 0; i < tests.length; i++) {
    const t = tests[i]
    console.log(`\n[UAT] === ${t.file} ===`)
    let r
    try {
      r = await t.run()
    } catch (err) {
      r = {
        test: t.file.replace(".json", ""),
        passed: false,
        error: err?.message ?? String(err),
        stack: err?.stack,
      }
    }
    results.push({ file: t.file, ...r })
    await writeFile(join(__dirname, t.file), JSON.stringify(r, null, 2) + "\n")
    if (r.skipped) console.log(`[UAT] ⊘ SKIPPED: ${r.reason}`)
    else
      console.log(
        `[UAT] ${r.passed ? "✓ PASS" : "✗ FAIL"} duration=${r.durationMs ?? "-"}ms`,
      )

    if (i < tests.length - 1) {
      console.log(`[UAT] cooldown ${COOLDOWN_MS}ms before next test...`)
      await new Promise((r) => setTimeout(r, COOLDOWN_MS))
    }
  }

  await writeFile(join(__dirname, "05-graceful-drain.md"), TEST_05_DOC)
  console.log(`\n[UAT] ⊕ 05-graceful-drain.md emitted (manual)`)

  const passed = results.filter((r) => r.passed).length
  const failed = results.filter((r) => !r.passed && !r.skipped).length
  const skipped = results.filter((r) => r.skipped).length

  console.log(`\n[UAT] ============================`)
  console.log(`[UAT] PASS: ${passed} / FAIL: ${failed} / SKIP: ${skipped} / MANUAL: 1 (Test 5)`)
  console.log(`[UAT] ============================\n`)

  await cleanup()
  process.exit(failed > 0 ? 1 : 0)
}

main().catch(async (err) => {
  console.error("[UAT] fatal:", err)
  process.exit(2)
})
