import { describe, it, expect, vi, beforeEach } from "vitest"

// vi.mock() factories are hoisted to the top of the file, ABOVE any
// `const` declarations. To share mock fns between the factory and the
// test body we declare them via vi.hoisted() so they exist before
// the hoisted vi.mock() factory runs.
const { mockAdd, mockInsert, mockValues, mockReturning } = vi.hoisted(() => {
  const mockReturning = vi.fn(async () => [{ id: "mocked-doc-uuid" }])
  const mockValues = vi.fn(() => ({ returning: mockReturning }))
  const mockInsert = vi.fn(() => ({ values: mockValues }))
  const mockAdd = vi.fn(async () => ({ id: "mocked-job-id" }))
  return { mockAdd, mockInsert, mockValues, mockReturning }
})

vi.mock("bullmq", () => ({
  Queue: vi.fn().mockImplementation(() => ({
    add: mockAdd,
    on: vi.fn(),
  })),
}))

vi.mock("@/lib/db", () => {
  const db = {
    insert: mockInsert,
    execute: vi.fn().mockResolvedValue(undefined),
    transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(db)),
  }
  return { db }
})

import { enqueueIngest } from "@/lib/queue/kb-ingest"
import { MAX_INGEST_BUFFER_BYTES } from "@/types/kb-ingest"

beforeEach(() => {
  mockAdd.mockClear()
  mockInsert.mockClear()
  mockValues.mockClear()
  mockReturning.mockClear()
  mockReturning.mockResolvedValue([{ id: "mocked-doc-uuid" }])
})

describe("enqueueIngest", () => {
  it("inserts kb_documents row + enqueues job (happy path)", async () => {
    const result = await enqueueIngest({
      kbId: "kb-uuid",
      userId: "user-uuid",
      sourceRef: "test.pdf",
      buffer: Buffer.from("hello"),
      mimeType: "application/pdf",
    })

    expect(result).toEqual({ jobId: "mocked-job-id", documentId: "mocked-doc-uuid" })

    expect(mockInsert).toHaveBeenCalledOnce()
    expect(mockValues).toHaveBeenCalledWith(
      expect.objectContaining({
        kbId: "kb-uuid",
        userId: "user-uuid",
        sourceRef: "test.pdf",
        sourceType: "pdf",
        status: "queued",
      }),
    )

    expect(mockAdd).toHaveBeenCalledWith(
      "ingest",
      expect.objectContaining({
        documentId: "mocked-doc-uuid",
        kbId: "kb-uuid",
        userId: "user-uuid",
        sourceRef: "test.pdf",
        sourceType: "pdf",
        buffer: Buffer.from("hello").toString("base64"), // "aGVsbG8="
        mimeType: "application/pdf",
      }),
    )
  })

  it("rejects buffers over MAX_INGEST_BUFFER_BYTES", async () => {
    const tooBig = Buffer.alloc(MAX_INGEST_BUFFER_BYTES + 1)
    await expect(
      enqueueIngest({
        kbId: "kb-uuid",
        userId: "user-uuid",
        sourceRef: "big.pdf",
        buffer: tooBig,
        mimeType: "application/pdf",
      }),
    ).rejects.toThrow(/file too large|MAX_INGEST_BUFFER_BYTES|Upstash/i)

    expect(mockInsert).not.toHaveBeenCalled()
    expect(mockAdd).not.toHaveBeenCalled()
  })

  it("derives sourceType from mimeType for known types", async () => {
    const cases: Array<[string, string]> = [
      ["application/pdf", "pdf"],
      ["text/markdown", "md"],
      ["text/plain", "txt"],
      ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "docx"],
    ]
    for (const [mime, expected] of cases) {
      mockValues.mockClear()
      await enqueueIngest({
        kbId: "kb-uuid",
        userId: "user-uuid",
        sourceRef: "test",
        buffer: Buffer.from("x"),
        mimeType: mime,
      })
      expect(mockValues).toHaveBeenCalledWith(expect.objectContaining({ sourceType: expected }))
    }
  })

  it("falls back to raw mimeType when unknown", async () => {
    await enqueueIngest({
      kbId: "kb-uuid",
      userId: "user-uuid",
      sourceRef: "test",
      buffer: Buffer.from("x"),
      mimeType: "application/x-custom",
    })
    expect(mockValues).toHaveBeenCalledWith(expect.objectContaining({ sourceType: "application/x-custom" }))
  })

  it("respects explicit sourceType override regardless of mimeType (URL ingest contract — D-30)", async () => {
    // URL ingest passes sourceType="url" so reindex (reindex/route.ts:43) can
    // identify reindexable docs. Without this override, MIME-derived
    // source_type="md" makes reindex reject — the bug surfaced in Phase 27 UAT.
    await enqueueIngest({
      kbId: "kb-uuid",
      userId: "user-uuid",
      sourceRef: "https://example.com/page",
      buffer: Buffer.from("x"),
      mimeType: "text/markdown",
      sourceType: "url",
    })
    expect(mockValues).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceType: "url",
        sourceRef: "https://example.com/page",
      }),
    )
  })

  it("does not call queue.add if db.insert throws", async () => {
    mockReturning.mockRejectedValueOnce(new Error("DB down"))
    await expect(
      enqueueIngest({
        kbId: "kb-uuid",
        userId: "user-uuid",
        sourceRef: "test.pdf",
        buffer: Buffer.from("x"),
        mimeType: "application/pdf",
      }),
    ).rejects.toThrow("DB down")
    expect(mockAdd).not.toHaveBeenCalled()
  })
})
