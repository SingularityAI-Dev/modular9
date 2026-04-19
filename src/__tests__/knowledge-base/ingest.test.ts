import { describe, it, expect, vi, beforeEach } from "vitest"
import { makeNimMock, makeNimEmbeddingResponse, readFixture } from "./_helpers"

// `vi.mock` is hoisted to the top of the file; use `vi.hoisted` so the mock
// references are defined before the mock factory runs.
const { credFindFirst, kbFindFirst, txInsert, txUpdate, txTransaction, lastSet } = vi.hoisted(() => {
  const credFindFirst = vi.fn()
  const kbFindFirst = vi.fn()
  // These are (re)wired per-test in beforeEach to capture the set() payload.
  const txInsert = vi.fn()
  const txUpdate = vi.fn()
  const lastSet = { payload: null as Record<string, unknown> | null }
  const txTransaction = vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => {
    const tx = {
      query: { knowledgeBases: { findFirst: kbFindFirst } },
      insert: txInsert,
      update: txUpdate,
    }
    return cb(tx)
  })
  return { credFindFirst, kbFindFirst, txInsert, txUpdate, txTransaction, lastSet }
})

vi.mock("@/lib/db", () => ({
  db: {
    query: {
      encryptedCredentials: { findFirst: credFindFirst },
    },
    transaction: txTransaction,
  },
}))
vi.mock("@/lib/crypto", () => ({ decryptApiKey: () => "fake-nvidia-key" }))

const nim = makeNimMock()
vi.stubGlobal("fetch", nim.mockFetch)

// Import AFTER mocks are wired.
import { ingestDocument } from "@/lib/knowledge-base/ingest"
import { MissingCredentialError } from "@/lib/execution/errors"

const KB_ID = "00000000-0000-0000-0000-000000000001"
const USER_ID = "00000000-0000-0000-0000-000000000002"

beforeEach(() => {
  nim.reset()
  credFindFirst.mockReset()
  kbFindFirst.mockReset()
  txInsert.mockReset()
  txUpdate.mockReset()
  txTransaction.mockClear()
  lastSet.payload = null

  // Wire fluent chain for insert().values() and update().set().where()
  txInsert.mockReturnValue({ values: vi.fn().mockResolvedValue(undefined) })
  txUpdate.mockReturnValue({
    set: vi.fn((payload: Record<string, unknown>) => {
      lastSet.payload = payload
      return { where: vi.fn().mockResolvedValue(undefined) }
    }),
  })
})

describe("ingestDocument — happy path", () => {
  it("extracts, chunks, embeds, and persists with counter increments", async () => {
    credFindFirst.mockResolvedValueOnce({ encryptedKey: "iv:tag:ct" })
    kbFindFirst.mockResolvedValueOnce({ id: KB_ID, userId: USER_ID })
    // plain.txt is small → chunkText produces 1 chunk → NIM returns 1 embedding
    nim.pushResponse({ ok: true, status: 200, body: makeNimEmbeddingResponse(1) })

    const result = await ingestDocument({
      kbId: KB_ID,
      userId: USER_ID,
      sourceRef: "plain.txt",
      buffer: readFixture("plain.txt"),
      mimeType: "text/plain",
    })

    expect(result.chunksAdded).toBeGreaterThanOrEqual(1)
    expect(nim.mockFetch).toHaveBeenCalledTimes(1)
    expect(txTransaction).toHaveBeenCalledTimes(1)
    expect(txInsert).toHaveBeenCalledTimes(1)
    expect(txUpdate).toHaveBeenCalledTimes(1)
  })
})

describe("ingestDocument — short-circuit and guards", () => {
  it("returns { chunksAdded: 0 } for whitespace-only document; no embed, no tx", async () => {
    const result = await ingestDocument({
      kbId: KB_ID,
      userId: USER_ID,
      sourceRef: "blank.txt",
      buffer: Buffer.from("   \n\n   "),
      mimeType: "text/plain",
    })

    expect(result).toEqual({ chunksAdded: 0 })
    expect(nim.mockFetch).not.toHaveBeenCalled()
    expect(txTransaction).not.toHaveBeenCalled()
  })

  it("IDOR guard: kbId not owned by userId throws and does not insert", async () => {
    credFindFirst.mockResolvedValueOnce({ encryptedKey: "iv:tag:ct" })
    kbFindFirst.mockResolvedValueOnce(undefined) // no matching KB
    nim.pushResponse({ ok: true, status: 200, body: makeNimEmbeddingResponse(1) })

    await expect(
      ingestDocument({
        kbId: KB_ID,
        userId: USER_ID,
        sourceRef: "plain.txt",
        buffer: readFixture("plain.txt"),
        mimeType: "text/plain",
      }),
    ).rejects.toThrow(/Knowledge base not found/)
    expect(txInsert).not.toHaveBeenCalled()
    expect(txUpdate).not.toHaveBeenCalled()
  })
})

describe("ingestDocument — embed failure before tx", () => {
  it("MissingCredentialError rolls back (tx never opens)", async () => {
    credFindFirst.mockResolvedValueOnce(undefined) // no NVIDIA key

    await expect(
      ingestDocument({
        kbId: KB_ID,
        userId: USER_ID,
        sourceRef: "plain.txt",
        buffer: readFixture("plain.txt"),
        mimeType: "text/plain",
      }),
    ).rejects.toBeInstanceOf(MissingCredentialError)
    expect(txTransaction).not.toHaveBeenCalled()
  })

  it("429 exhaustion throws and does not open tx", async () => {
    vi.useFakeTimers()
    credFindFirst.mockResolvedValueOnce({ encryptedKey: "iv:tag:ct" })
    for (let i = 0; i < 4; i++) {
      nim.pushResponse({ ok: false, status: 429, body: { error: "rate-limit" } })
    }

    const p = ingestDocument({
      kbId: KB_ID,
      userId: USER_ID,
      sourceRef: "plain.txt",
      buffer: readFixture("plain.txt"),
      mimeType: "text/plain",
    })
    // Swallow unhandled rejection noise while advancing timers.
    p.catch(() => {})
    await vi.advanceTimersByTimeAsync(1000)
    await vi.advanceTimersByTimeAsync(2000)
    await vi.advanceTimersByTimeAsync(4000)
    await expect(p).rejects.toThrow(/NIM API error 429/)
    expect(txTransaction).not.toHaveBeenCalled()
    vi.useRealTimers()
  })
})

describe("ingestDocument — counter update shape", () => {
  it("update().set() payload uses SQL expressions for counters (atomic)", async () => {
    credFindFirst.mockResolvedValueOnce({ encryptedKey: "iv:tag:ct" })
    kbFindFirst.mockResolvedValueOnce({ id: KB_ID, userId: USER_ID })
    nim.pushResponse({ ok: true, status: 200, body: makeNimEmbeddingResponse(1) })

    await ingestDocument({
      kbId: KB_ID,
      userId: USER_ID,
      sourceRef: "plain.txt",
      buffer: readFixture("plain.txt"),
      mimeType: "text/plain",
    })

    expect(lastSet.payload).not.toBeNull()
    // chunkCount + documentCount must be Drizzle SQL expressions (objects, not numbers)
    const { chunkCount, documentCount, lastIngestedAt } = lastSet.payload as Record<string, unknown>
    expect(typeof chunkCount).toBe("object")
    expect(typeof documentCount).toBe("object")
    expect(lastIngestedAt).toBeInstanceOf(Date)
  })
})
