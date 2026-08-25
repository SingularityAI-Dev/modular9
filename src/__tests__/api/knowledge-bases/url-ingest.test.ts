import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextResponse } from "next/server"

// Hoisted mock refs
const { mockFindFirstKb, mockFindFirstCred, mockEnqueueIngest } = vi.hoisted(() => {
  const mockFindFirstKb = vi.fn()
  const mockFindFirstCred = vi.fn()
  const mockEnqueueIngest = vi.fn(async () => ({
    jobId: "job-uuid",
    documentId: "doc-uuid",
  }))
  return { mockFindFirstKb, mockFindFirstCred, mockEnqueueIngest }
})

vi.mock("@/lib/api-key-auth", () => ({
  resolveAuthenticatedUserId: vi.fn(async () => ({ userId: "user-test-uuid" })),
}))

vi.mock("@/lib/db", () => {
  const db = {
    query: {
      knowledgeBases: { findFirst: mockFindFirstKb },
      encryptedCredentials: { findFirst: mockFindFirstCred },
    },
    execute: vi.fn().mockResolvedValue(undefined),
    transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(db)),
  }
  return { db }
})

vi.mock("@/lib/crypto", () => ({
  decryptApiKey: () => "fake-api-key",
}))

vi.mock("@/lib/queue/kb-ingest", () => ({
  enqueueIngest: mockEnqueueIngest,
}))

// Import AFTER mocks
import { POST } from "@/app/api/knowledge-bases/[id]/documents/url/route"

const KB_ID = "kb-test-uuid"
const PARAMS = Promise.resolve({ id: KB_ID })

function buildUrlRequest(body: Record<string, unknown>) {
  return new Request(
    `http://localhost/api/knowledge-bases/${KB_ID}/documents/url`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  mockFindFirstKb.mockResolvedValue({ id: KB_ID, userId: "user-test-uuid" })
  mockFindFirstCred.mockResolvedValue({
    id: "cred-uuid",
    userId: "user-test-uuid",
    provider: "firecrawl",
    encryptedKey: "encrypted-key-here",
  })
  mockEnqueueIngest.mockResolvedValue({ jobId: "job-uuid", documentId: "doc-uuid" })
  vi.spyOn(global, "fetch").mockResolvedValue(
    new Response(JSON.stringify({ data: { markdown: "# Hello World" } }), { status: 200 }),
  )
})

describe("POST /api/knowledge-bases/[id]/documents/url", () => {
  it("URL ingest happy path returns {documentId, status: 'queued'}", async () => {
    const req = buildUrlRequest({ url: "https://example.com/page" })
    const res = await POST(req, { params: PARAMS })
    expect(res.status).toBe(202)
    const body = await res.json()
    expect(body).toEqual({ documentId: "doc-uuid", status: "queued" })
    expect(mockEnqueueIngest).toHaveBeenCalledOnce()
    expect(mockEnqueueIngest).toHaveBeenCalledWith(
      expect.objectContaining({
        mimeType: "text/markdown",
        sourceRef: "https://example.com/page",
        // D-30 contract: URL ingest must pass sourceType="url" so reindex
        // (reindex/route.ts:43) can identify reindexable docs. Phase 27 UAT
        // Test 2d revealed this contract was unenforced — locking it here.
        sourceType: "url",
      }),
    )
  })

  it("ignores body.sourceRef and always stores the actual URL (D-30)", async () => {
    // The user-label feature was dropped because reindex re-fetches via
    // Firecrawl using doc.sourceRef — it must be a real URL. If a caller
    // sends a sourceRef label, the route silently uses the URL anyway.
    const req = buildUrlRequest({
      url: "https://example.com/page",
      sourceRef: "user-supplied-label",
    })
    const res = await POST(req, { params: PARAMS })
    expect(res.status).toBe(202)
    expect(mockEnqueueIngest).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceRef: "https://example.com/page", // NOT "user-supplied-label"
        sourceType: "url",
      }),
    )
  })

  it("Firecrawl 502 surfaces upstream error message", async () => {
    vi.spyOn(global, "fetch").mockResolvedValue(
      new Response("Service Unavailable", { status: 503 }),
    )
    const req = buildUrlRequest({ url: "https://example.com/page" })
    const res = await POST(req, { params: PARAMS })
    expect(res.status).toBe(502)
    const body = await res.json()
    expect(body.error).toMatch(/503/i)
    expect(body.error).toMatch(/Service Unavailable/i)
  })

  it("private IP (10.0.0.1) URL rejected with 400", async () => {
    const req = buildUrlRequest({ url: "http://10.0.0.1/internal" })
    const res = await POST(req, { params: PARAMS })
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toMatch(/public http\(s\)/i)
    // Fetch should NOT have been called — rejected before hitting Firecrawl
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it("localhost URL rejected with 400", async () => {
    const req = buildUrlRequest({ url: "http://localhost/secret" })
    const res = await POST(req, { params: PARAMS })
    expect(res.status).toBe(400)
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it("169.254.169.254 (AWS metadata) URL rejected with 400", async () => {
    const req = buildUrlRequest({ url: "http://169.254.169.254/latest/meta-data" })
    const res = await POST(req, { params: PARAMS })
    expect(res.status).toBe(400)
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it("missing Firecrawl credential returns 400", async () => {
    mockFindFirstCred.mockResolvedValue(undefined)
    const req = buildUrlRequest({ url: "https://example.com/page" })
    const res = await POST(req, { params: PARAMS })
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toMatch(/Firecrawl API key not configured/i)
  })

  it("returns 401 when unauthenticated", async () => {
    vi.mocked(
      (await import("@/lib/api-key-auth")).resolveAuthenticatedUserId,
    ).mockResolvedValueOnce({
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    })
    const req = buildUrlRequest({ url: "https://example.com/page" })
    const res = await POST(req, { params: PARAMS })
    expect(res.status).toBe(401)
  })
})
