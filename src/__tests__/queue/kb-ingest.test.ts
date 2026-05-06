import { describe, it, expect, vi, beforeEach } from "vitest"

// Mock bullmq BEFORE importing the module under test
const mockAdd = vi.fn(async () => ({ id: "mocked-job-id" }))
vi.mock("bullmq", () => ({
  Queue: vi.fn().mockImplementation(() => ({
    add: mockAdd,
    on: vi.fn(),
  })),
}))

// Mock drizzle db
const mockReturning = vi.fn(async () => [{ id: "mocked-doc-uuid" }])
const mockValues = vi.fn(() => ({ returning: mockReturning }))
const mockInsert = vi.fn(() => ({ values: mockValues }))
vi.mock("@/lib/db", () => ({
  db: { insert: mockInsert },
}))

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
