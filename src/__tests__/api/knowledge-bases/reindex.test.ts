import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextResponse } from "next/server"

// ---------------------------------------------------------------------------
// Module mocks — declared BEFORE importing the SUT so vitest hoists them
// ---------------------------------------------------------------------------

vi.mock("@/lib/api-key-auth", () => ({
  resolveAuthenticatedUserId: vi.fn(),
}))

vi.mock("@/lib/db", () => {
  const db = {
    query: {
      kbDocuments: {
        findFirst: vi.fn(),
      },
      encryptedCredentials: {
        findFirst: vi.fn(),
      },
    },
    execute: vi.fn().mockResolvedValue(undefined),
    transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(db)),
  }
  return { db }
})

vi.mock("@/lib/db/schema", () => ({
  kbDocuments: { id: "id", kbId: "kbId", userId: "userId", sourceType: "sourceType" },
  knowledgeChunks: { documentId: "documentId" },
  encryptedCredentials: { userId: "userId", provider: "provider" },
}))

vi.mock("drizzle-orm", () => ({
  and: vi.fn((...args) => args),
  eq: vi.fn((col, val) => ({ col, val })),
  sql: vi.fn(),
}))

vi.mock("@/lib/crypto", () => ({
  decryptApiKey: vi.fn(() => "fc-api-key"),
}))

vi.mock("@/lib/queue/kb-ingest", () => ({
  getIngestQueue: vi.fn(),
}))

vi.mock("@/lib/knowledge-base/url-validation", () => ({
  isPublicHttpUrl: vi.fn(() => true),
}))

// ---------------------------------------------------------------------------
// SUT
// ---------------------------------------------------------------------------

import { POST } from "@/app/api/knowledge-bases/[id]/documents/[docId]/reindex/route"
import { resolveAuthenticatedUserId } from "@/lib/api-key-auth"
import { db } from "@/lib/db"
import { getIngestQueue } from "@/lib/queue/kb-ingest"

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildParams(id = "kb-uuid", docId = "doc-uuid") {
  return Promise.resolve({ id, docId })
}

const FIRECRAWL_RESPONSE = {
  ok: true,
  status: 200,
  json: vi.fn().mockResolvedValue({ data: { markdown: "# Hello\n\nContent here." } }),
  text: vi.fn().mockResolvedValue(""),
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("POST /api/knowledge-bases/[id]/documents/[docId]/reindex", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // Default: transaction executes callback immediately. Used both for the
    // pre-transaction ownership read and the chunk-delete/row-reset work —
    // withUserScope calls tx.execute() (set_config) before the real callback.
    vi.mocked(db.transaction).mockImplementation(async (cb) => {
      return cb({
        query: db.query,
        delete: vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue([]) }),
        update: vi.fn().mockReturnValue({ set: vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue([]) }) }),
        execute: vi.fn().mockResolvedValue(undefined),
      } as never)
    })
  })

  it("URL source: re-fetches via Firecrawl and re-enqueues with same documentId", async () => {
    vi.mocked(resolveAuthenticatedUserId).mockResolvedValue({ userId: "user-1" })
    vi.mocked(db.query.kbDocuments.findFirst).mockResolvedValue({
      id: "doc-uuid",
      sourceType: "url",
      sourceRef: "https://example.com/page",
    } as never)
    vi.mocked(db.query.encryptedCredentials.findFirst).mockResolvedValue({
      encryptedKey: "enc-key",
    } as never)

    const mockAdd = vi.fn().mockResolvedValue({ id: "job-1" })
    vi.mocked(getIngestQueue).mockReturnValue({ add: mockAdd } as never)

    global.fetch = vi.fn().mockResolvedValue(FIRECRAWL_RESPONSE as never)

    const req = new Request("http://localhost/api/knowledge-bases/kb-uuid/documents/doc-uuid/reindex", {
      method: "POST",
    })
    const res = await POST(req, { params: buildParams() })
    const body = await res.json()

    expect(res.status).toBe(202)
    expect(body).toMatchObject({
      documentId: "doc-uuid",
      jobId: "job-1",
      status: "queued",
    })
    // Verify same documentId passed to queue
    expect(mockAdd).toHaveBeenCalledWith(
      "ingest",
      expect.objectContaining({ documentId: "doc-uuid" }),
    )
    // Verify transaction machinery was used (ownership read + chunk delete/row
    // reset each run in their own RLS-scoped transaction, so this fires twice)
    expect(db.transaction).toHaveBeenCalled()
  })

  it("file source: returns 400 'Reindex requires re-upload for file sources'", async () => {
    vi.mocked(resolveAuthenticatedUserId).mockResolvedValue({ userId: "user-1" })
    vi.mocked(db.query.kbDocuments.findFirst).mockResolvedValue({
      id: "doc-uuid",
      sourceType: "pdf",
      sourceRef: "document.pdf",
    } as never)

    const req = new Request("http://localhost/api/knowledge-bases/kb-uuid/documents/doc-uuid/reindex", {
      method: "POST",
    })
    const res = await POST(req, { params: buildParams() })
    const body = await res.json()

    expect(res.status).toBe(400)
    expect(body.error).toBe("Reindex requires re-upload for file sources")
  })

  it("returns 404 when document not owned by user", async () => {
    vi.mocked(resolveAuthenticatedUserId).mockResolvedValue({ userId: "user-1" })
    vi.mocked(db.query.kbDocuments.findFirst).mockResolvedValue(undefined as never)

    const req = new Request("http://localhost/api/knowledge-bases/kb-uuid/documents/other-doc/reindex", {
      method: "POST",
    })
    const res = await POST(req, { params: buildParams("kb-uuid", "other-doc") })
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body).toHaveProperty("error")
  })

  it("returns 401 when unauthenticated", async () => {
    vi.mocked(resolveAuthenticatedUserId).mockResolvedValue({
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    })

    const req = new Request("http://localhost/api/knowledge-bases/kb-uuid/documents/doc-uuid/reindex", {
      method: "POST",
    })
    const res = await POST(req, { params: buildParams() })

    expect(res.status).toBe(401)
  })
})
