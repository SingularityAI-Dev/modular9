import { describe, it, expect, vi, beforeEach } from "vitest"
import { mockResolveSessionUserId, mockResolveSessionUserIdUnauth, mockDbWrite } from "./_helpers"

vi.mock("@/lib/api-key-auth", () => ({ resolveAuthenticatedUserId: vi.fn() }))
vi.mock("@/lib/db", () => {
  const db = {
    delete: vi.fn(),
    execute: vi.fn().mockResolvedValue(undefined),
    transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(db)),
  }
  return { db }
})
vi.mock("@/lib/db/schema", () => ({
  knowledgeBases: { id: "id", userId: "userId" },
}))
vi.mock("drizzle-orm", () => ({
  and: vi.fn((...args: unknown[]) => ({ __and: args })),
  eq: vi.fn((a: unknown, b: unknown) => ({ __eq: true, a, b })),
  desc: vi.fn((col: unknown) => ({ __desc: col })),
  sql: vi.fn(),
}))

import { resolveAuthenticatedUserId } from "@/lib/api-key-auth"
import { db } from "@/lib/db"
import { DELETE } from "@/app/api/knowledge-bases/[id]/route"

describe("DELETE /api/knowledge-bases/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("returns 400 when ?confirm=true missing", async () => {
    vi.mocked(resolveAuthenticatedUserId).mockImplementation(mockResolveSessionUserId())

    const req = new Request("https://test/api/knowledge-bases/kb-1", {
      method: "DELETE",
    })
    const res = await DELETE(req, { params: Promise.resolve({ id: "kb-1" }) })
    const json = await res.json()

    expect(res.status).toBe(400)
    expect(json.error).toBe("Pass ?confirm=true to confirm cascade delete")
  })

  it("deletes KB when ?confirm=true present", async () => {
    vi.mocked(resolveAuthenticatedUserId).mockImplementation(mockResolveSessionUserId())
    const chain = mockDbWrite([{ id: "kb-1" }])
    vi.mocked(db.delete).mockReturnValue(chain as unknown as ReturnType<typeof db.delete>)

    const req = new Request("https://test/api/knowledge-bases/kb-1?confirm=true", {
      method: "DELETE",
    })
    const res = await DELETE(req, { params: Promise.resolve({ id: "kb-1" }) })
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(json.ok).toBe(true)
  })

  it("returns 404 when KB not owned (IDOR)", async () => {
    vi.mocked(resolveAuthenticatedUserId).mockImplementation(mockResolveSessionUserId())
    const chain = mockDbWrite([])
    vi.mocked(db.delete).mockReturnValue(chain as unknown as ReturnType<typeof db.delete>)

    const req = new Request("https://test/api/knowledge-bases/other-kb?confirm=true", {
      method: "DELETE",
    })
    const res = await DELETE(req, { params: Promise.resolve({ id: "other-kb" }) })
    const json = await res.json()

    expect(res.status).toBe(404)
    expect(json.error).toBe("Not found")
  })

  it("returns 401 when unauthenticated", async () => {
    vi.mocked(resolveAuthenticatedUserId).mockImplementation(mockResolveSessionUserIdUnauth())

    const req = new Request("https://test/api/knowledge-bases/kb-1?confirm=true", {
      method: "DELETE",
    })
    const res = await DELETE(req, { params: Promise.resolve({ id: "kb-1" }) })

    expect(res.status).toBe(401)
  })
})
