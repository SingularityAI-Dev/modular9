import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextResponse } from "next/server"
import { buildMultipartRequest, mockResolveSessionUserId } from "./_helpers"

// Hoisted mock refs
const { mockFindFirst, mockEnqueueIngest } = vi.hoisted(() => {
  const mockFindFirst = vi.fn()
  const mockEnqueueIngest = vi.fn(async () => ({
    jobId: "job-uuid",
    documentId: "doc-uuid",
  }))
  return { mockFindFirst, mockEnqueueIngest }
})

vi.mock("@/lib/api-key-auth", () => ({
  resolveAuthenticatedUserId: mockResolveSessionUserId(),
}))

vi.mock("@/lib/db", () => {
  const db = {
    query: {
      knowledgeBases: { findFirst: mockFindFirst },
    },
    execute: vi.fn().mockResolvedValue(undefined),
    transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(db)),
  }
  return { db }
})

vi.mock("@/lib/queue/kb-ingest", () => ({
  enqueueIngest: mockEnqueueIngest,
}))

// Import AFTER mocks
import { POST } from "@/app/api/knowledge-bases/[id]/documents/route"

const KB_ID = "kb-test-uuid"
const PARAMS = Promise.resolve({ id: KB_ID })

beforeEach(() => {
  vi.clearAllMocks()
  mockFindFirst.mockResolvedValue({ id: KB_ID, userId: "user-test-uuid" })
  mockEnqueueIngest.mockResolvedValue({ jobId: "job-uuid", documentId: "doc-uuid" })
})

describe("POST /api/knowledge-bases/[id]/documents (multipart)", () => {
  it("3MB pdf upload returns {documentId, status: 'queued'} 202", async () => {
    const req = buildMultipartRequest({
      url: `http://localhost/api/knowledge-bases/${KB_ID}/documents`,
      filename: "report.pdf",
      mimeType: "application/pdf",
      bytes: 3 * 1024 * 1024,
    })
    const res = await POST(req, { params: PARAMS })
    expect(res.status).toBe(202)
    const body = await res.json()
    expect(body).toEqual({ documentId: "doc-uuid", status: "queued" })
    expect(mockEnqueueIngest).toHaveBeenCalledOnce()
  })

  it("5MB upload returns 413 with 4MB Vercel Hobby cap message", async () => {
    const req = buildMultipartRequest({
      url: `http://localhost/api/knowledge-bases/${KB_ID}/documents`,
      filename: "large.pdf",
      mimeType: "application/pdf",
      bytes: 5 * 1024 * 1024,
    })
    const res = await POST(req, { params: PARAMS })
    expect(res.status).toBe(413)
    const body = await res.json()
    expect(body.error).toMatch(/4MB/i)
  })

  it("Content-Length > 4MB rejected before formData parse", async () => {
    const req = buildMultipartRequest({
      url: `http://localhost/api/knowledge-bases/${KB_ID}/documents`,
      filename: "small.pdf",
      mimeType: "application/pdf",
      bytes: 10, // actual body is tiny
      contentLengthOverride: 5 * 1024 * 1024, // header says 5MB
    })
    const res = await POST(req, { params: PARAMS })
    expect(res.status).toBe(413)
    const body = await res.json()
    expect(body.error).toMatch(/4MB/i)
    // enqueueIngest should NOT have been called (rejected before parse)
    expect(mockEnqueueIngest).not.toHaveBeenCalled()
  })

  it(".exe upload returns 415", async () => {
    const req = buildMultipartRequest({
      url: `http://localhost/api/knowledge-bases/${KB_ID}/documents`,
      filename: "virus.exe",
      mimeType: "application/octet-stream",
      bytes: 100,
    })
    const res = await POST(req, { params: PARAMS })
    expect(res.status).toBe(415)
    const body = await res.json()
    expect(body.error).toMatch(/pdf, docx, md, txt/i)
  })

  it("missing 'file' field returns 400", async () => {
    const form = new FormData()
    form.append("sourceRef", "something")
    const req = new Request(
      `http://localhost/api/knowledge-bases/${KB_ID}/documents`,
      { method: "POST", body: form },
    )
    const res = await POST(req, { params: PARAMS })
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toMatch(/file field is required/i)
  })

  it("returns 404 when KB not owned by user (IDOR)", async () => {
    mockFindFirst.mockResolvedValue(undefined)
    const req = buildMultipartRequest({
      url: `http://localhost/api/knowledge-bases/${KB_ID}/documents`,
      filename: "doc.pdf",
      mimeType: "application/pdf",
      bytes: 100,
    })
    const res = await POST(req, { params: PARAMS })
    expect(res.status).toBe(404)
  })

  it("returns 401 when unauthenticated", async () => {
    vi.mocked(
      (await import("@/lib/api-key-auth")).resolveAuthenticatedUserId,
    ).mockResolvedValueOnce({
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    })
    const req = buildMultipartRequest({
      url: `http://localhost/api/knowledge-bases/${KB_ID}/documents`,
      filename: "doc.pdf",
      mimeType: "application/pdf",
      bytes: 100,
    })
    const res = await POST(req, { params: PARAMS })
    expect(res.status).toBe(401)
  })
})
