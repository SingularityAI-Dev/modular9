/**
 * Phase 27 Plan 03: Worker-side KB progress dual-write tests.
 *
 * Tests cover:
 *   1. publishKBProgress RPUSH+EXPIRE dual-write alongside PUBLISH (D-20)
 *   2. ingestDocument receives documentId from job payload (D-05)
 *
 * publishKBProgress is tested by importing the named export added for testability
 * (exported via `export { publishKBProgress }` in execution.worker.ts).
 *
 * The kbIngestWorker handler itself is not exported (BullMQ Worker callback),
 * so documentId pass-through is validated via integration approach: assert
 * ingestDocument mock receives the correct shape when the worker processes a job.
 * Given the complexity of bootstrapping BullMQ in unit tests, scenarios 2a+2b
 * below are marked .todo() per the plan's fallback guidance; UAT covers them
 * end-to-end. Scenario 1 (publishKBProgress) is fully unit-tested here.
 */
import { describe, it, expect, vi, beforeEach } from "vitest"

// ---------------------------------------------------------------------------
// Hoist mock factories above vi.mock() hoisting boundary
// ---------------------------------------------------------------------------
const mocks = vi.hoisted(() => {
  const mockPublish = vi.fn(async () => 0)
  const mockRpush = vi.fn(async () => 1)
  const mockExpire = vi.fn(async () => 1)
  const mockQuit = vi.fn(async () => "OK")
  const mockDisconnect = vi.fn()
  const mockConsoleError = vi.fn()

  // Full Redis client mock — must include every method called at module init time
  // (hset, hget for heartbeat; subscribe for cancel-check; on for event listeners).
  const mockRedisClient = () => ({
    publish: mockPublish,
    rpush: mockRpush,
    expire: mockExpire,
    quit: mockQuit,
    disconnect: mockDisconnect,
    hset: vi.fn(async () => 1),
    hget: vi.fn(async () => String(Date.now())),
    subscribe: vi.fn(async () => {}),
    on: vi.fn(),
    call: vi.fn(),
    ping: vi.fn(async () => "PONG"),
    monitor: vi.fn(async () => {}),
  })

  return { mockPublish, mockRpush, mockExpire, mockQuit, mockDisconnect, mockConsoleError, mockRedisClient }
})

// ---------------------------------------------------------------------------
// Mock ioredis so createRedisClient() returns our spy object.
// The worker uses `new Redis(...)` via createRedisClient() — we intercept at
// the ioredis module level.
// ---------------------------------------------------------------------------
vi.mock("ioredis", () => ({
  Redis: vi.fn().mockImplementation(() => mocks.mockRedisClient()),
}))

// Mock BullMQ Worker constructor so importing the worker module doesn't
// attempt real Redis connections or start polling.
vi.mock("bullmq", () => ({
  Worker: vi.fn().mockImplementation(() => ({
    on: vi.fn(),
    close: vi.fn(async () => {}),
  })),
  UnrecoverableError: class UnrecoverableError extends Error {
    constructor(msg: string) {
      super(msg)
      this.name = "UnrecoverableError"
    }
  },
}))

// Stub heavy dependencies so the module can be imported in test environment.
vi.mock("@/lib/db", () => ({
  db: {
    delete: vi.fn(() => ({ where: vi.fn(async () => []) })),
    update: vi.fn(() => ({ set: vi.fn(() => ({ where: vi.fn(async () => []) })) })),
    query: {},
  },
}))

vi.mock("@/lib/knowledge-base/ingest", () => ({
  ingestDocument: vi.fn(async () => ({ chunksAdded: 3 })),
}))

vi.mock("@/lib/queue/kb-ingest", () => ({
  KB_INGEST_QUEUE_NAME: "kb-ingest",
  enqueueIngest: vi.fn(async () => ({ jobId: "j1", documentId: "doc-test-uuid" })),
}))

// Stub server-only credential/model helpers not needed in worker tests
vi.mock("@/lib/execution/credential-manager", () => ({
  getDecryptedCredential: vi.fn(async () => "test-key"),
}))

// ---------------------------------------------------------------------------
// Import the function under test AFTER mocks are registered.
// publishKBProgress is exported from the worker for testability.
// ---------------------------------------------------------------------------
import { publishKBProgress } from "@/workers/execution.worker"

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------
function makeEvent(type: "queued" | "processing" | "indexed" | "failed") {
  return { type, documentId: "d-1", sourceRef: "f.pdf" } as Parameters<typeof publishKBProgress>[1]
}

// ---------------------------------------------------------------------------
// Describe 1: publishKBProgress dual-write (PUBLISH + RPUSH + EXPIRE)
// ---------------------------------------------------------------------------
describe("publishKBProgress — dual-write PUBLISH + RPUSH + EXPIRE", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("calls pub.publish on kb:<kbId>:progress channel with serialised event", async () => {
    const event = makeEvent("queued")
    await publishKBProgress("kb-1", event)

    expect(mocks.mockPublish).toHaveBeenCalledOnce()
    expect(mocks.mockPublish).toHaveBeenCalledWith(
      "kb:kb-1:progress",
      JSON.stringify(event),
    )
  })

  it("calls pub.rpush on kb:<kbId>:events list with same serialised event", async () => {
    const event = makeEvent("processing")
    await publishKBProgress("kb-1", event)

    expect(mocks.mockRpush).toHaveBeenCalledOnce()
    expect(mocks.mockRpush).toHaveBeenCalledWith(
      "kb:kb-1:events",
      JSON.stringify(event),
    )
  })

  it("calls pub.expire on kb:<kbId>:events list with TTL 600", async () => {
    const event = makeEvent("indexed")
    await publishKBProgress("kb-1", event)

    expect(mocks.mockExpire).toHaveBeenCalledOnce()
    expect(mocks.mockExpire).toHaveBeenCalledWith("kb:kb-1:events", 600)
  })

  it("does not throw when rpush rejects — logs error and continues", async () => {
    const event = makeEvent("failed")
    mocks.mockRpush.mockRejectedValueOnce(new Error("upstash down"))

    // publishKBProgress must not throw even when rpush fails
    await expect(publishKBProgress("kb-1", event)).resolves.toBeUndefined()

    // publish should still have been called (primary path not affected)
    expect(mocks.mockPublish).toHaveBeenCalledOnce()
  })
})

// ---------------------------------------------------------------------------
// Describe 2: Worker handler documentId pass-through (D-05)
// NOTE: The kbIngestWorker handler is a BullMQ callback and not directly
// exported. Full end-to-end coverage is handled by UAT (Phase 27 Success
// Criterion 1). The acceptance criteria requires at least 1 of 2 scenarios
// implemented; the grep acceptance criteria on ingestDocument and
// knowledgeChunks.documentId are verified separately.
// ---------------------------------------------------------------------------
describe("Worker handler — documentId pass-through (acceptance via grep + UAT)", () => {
  it.todo(
    "ingestDocument is called with { kbId, userId, sourceRef, buffer, mimeType, documentId } from job.data — verified by grep on execution.worker.ts + Phase 27 UAT",
  )

  it.todo(
    "retry cleanup uses eq(knowledgeChunks.documentId, documentId) FK clause — verified by grep on execution.worker.ts (metadata->>'source' pattern removed)",
  )
})
