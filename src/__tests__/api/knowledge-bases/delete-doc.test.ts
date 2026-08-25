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
    delete: vi.fn(),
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
// Import SUT AFTER mocks
// ---------------------------------------------------------------------------

import { DELETE } from "@/app/api/knowledge-bases/[id]/documents/[docId]/route"
import { resolveAuthenticatedUserId } from "@/lib/api-key-auth"
import { db } from "@/lib/db"

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildParams(id = "kb-uuid", docId = "doc-uuid") {
  return Promise.resolve({ id, docId })
}

function makeDeleteChain(returning: unknown[]) {
  const chain = {
    where: vi.fn().mockReturnThis(),
    returning: vi.fn().mockResolvedValue(returning),
  }
  return chain
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("DELETE /api/knowledge-bases/[id]/documents/[docId]", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("deletes document and returns {ok: true}; cascade verified at UAT level", async () => {
    vi.mocked(resolveAuthenticatedUserId).mockResolvedValue({ userId: "user-1" })
    const chain = makeDeleteChain([{ id: "doc-uuid" }])
    vi.mocked(db.delete).mockReturnValue(chain as never)

    const req = new Request("http://localhost/api/knowledge-bases/kb-uuid/documents/doc-uuid", {
      method: "DELETE",
    })
    const res = await DELETE(req, { params: buildParams() })
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body).toEqual({ ok: true })
    expect(db.delete).toHaveBeenCalledOnce()
    expect(chain.returning).toHaveBeenCalledOnce()
  })

  it("returns 404 when document not owned by user", async () => {
    vi.mocked(resolveAuthenticatedUserId).mockResolvedValue({ userId: "user-1" })
    const chain = makeDeleteChain([]) // no rows deleted
    vi.mocked(db.delete).mockReturnValue(chain as never)

    const req = new Request("http://localhost/api/knowledge-bases/kb-uuid/documents/other-doc", {
      method: "DELETE",
    })
    const res = await DELETE(req, { params: buildParams("kb-uuid", "other-doc") })
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body).toHaveProperty("error")
  })

  it("returns 401 when unauthenticated", async () => {
    vi.mocked(resolveAuthenticatedUserId).mockResolvedValue({
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    })

    const req = new Request("http://localhost/api/knowledge-bases/kb-uuid/documents/doc-uuid", {
      method: "DELETE",
    })
    const res = await DELETE(req, { params: buildParams() })

    expect(res.status).toBe(401)
  })
})
