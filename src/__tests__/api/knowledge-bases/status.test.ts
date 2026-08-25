import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextResponse } from "next/server"

// ---------------------------------------------------------------------------
// Module mocks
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
    },
    execute: vi.fn().mockResolvedValue(undefined),
    transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(db)),
  }
  return { db }
})

vi.mock("@/lib/db/schema", () => ({
  kbDocuments: { id: "id", kbId: "kbId", userId: "userId" },
}))

vi.mock("drizzle-orm", () => ({
  and: vi.fn((...args) => args),
  eq: vi.fn((col, val) => ({ col, val })),
  sql: vi.fn(),
}))

// ---------------------------------------------------------------------------
// SUT
// ---------------------------------------------------------------------------

import { GET } from "@/app/api/knowledge-bases/[id]/documents/[docId]/status/route"
import { resolveAuthenticatedUserId } from "@/lib/api-key-auth"
import { db } from "@/lib/db"

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const SAMPLE_DOC = {
  id: "doc-uuid",
  status: "indexed",
  chunkCount: 42,
  errorMessage: null,
  indexedAt: new Date("2026-05-01T10:00:00Z"),
  createdAt: new Date("2026-05-01T09:00:00Z"),
}

function buildParams(id = "kb-uuid", docId = "doc-uuid") {
  return Promise.resolve({ id, docId })
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("GET /api/knowledge-bases/[id]/documents/[docId]/status", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("returns {documentId, status, chunkCount, errorMessage, indexedAt, createdAt}", async () => {
    vi.mocked(resolveAuthenticatedUserId).mockResolvedValue({ userId: "user-1" })
    vi.mocked(db.query.kbDocuments.findFirst).mockResolvedValue(SAMPLE_DOC as never)

    const req = new Request("http://localhost/api/knowledge-bases/kb-uuid/documents/doc-uuid/status")
    const res = await GET(req, { params: buildParams() })
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body).toMatchObject({
      documentId: "doc-uuid",
      status: "indexed",
      chunkCount: 42,
      errorMessage: null,
    })
    // All 6 fields present
    expect(Object.keys(body)).toEqual(
      expect.arrayContaining(["documentId", "status", "chunkCount", "errorMessage", "indexedAt", "createdAt"])
    )
  })

  it("returns 404 when document not owned by user", async () => {
    vi.mocked(resolveAuthenticatedUserId).mockResolvedValue({ userId: "user-1" })
    vi.mocked(db.query.kbDocuments.findFirst).mockResolvedValue(undefined as never)

    const req = new Request("http://localhost/api/knowledge-bases/kb-uuid/documents/other-doc/status")
    const res = await GET(req, { params: buildParams("kb-uuid", "other-doc") })
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body).toHaveProperty("error")
  })

  it("returns 401 when unauthenticated", async () => {
    vi.mocked(resolveAuthenticatedUserId).mockResolvedValue({
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    })

    const req = new Request("http://localhost/api/knowledge-bases/kb-uuid/documents/doc-uuid/status")
    const res = await GET(req, { params: buildParams() })

    expect(res.status).toBe(401)
  })
})
