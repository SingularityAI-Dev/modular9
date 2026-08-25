import { describe, it, expect, vi, beforeEach } from "vitest"
import { mockResolveSessionUserId, mockResolveSessionUserIdUnauth, mockDbWrite } from "./_helpers"

vi.mock("@/lib/api-key-auth", () => ({ resolveAuthenticatedUserId: vi.fn() }))
vi.mock("@/lib/db", () => {
  const db = {
    update: vi.fn(),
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
import { PATCH } from "@/app/api/knowledge-bases/[id]/route"

const updatedKb = {
  id: "kb-1",
  userId: "user-test-uuid",
  name: "Updated KB",
  description: "new desc",
  createdAt: new Date("2024-01-01"),
  updatedAt: new Date("2024-02-01"),
}

describe("PATCH /api/knowledge-bases/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("updates name and description", async () => {
    vi.mocked(resolveAuthenticatedUserId).mockImplementation(mockResolveSessionUserId())
    const chain = mockDbWrite([updatedKb])
    vi.mocked(db.update).mockReturnValue(chain as unknown as ReturnType<typeof db.update>)

    const req = new Request("https://test/api/knowledge-bases/kb-1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Updated KB", description: "new desc" }),
    })
    const res = await PATCH(req, { params: Promise.resolve({ id: "kb-1" }) })
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(json.knowledgeBase).toMatchObject({ id: "kb-1", name: "Updated KB" })
  })

  it("returns 404 when KB not owned by user", async () => {
    vi.mocked(resolveAuthenticatedUserId).mockImplementation(mockResolveSessionUserId())
    const chain = mockDbWrite([])
    vi.mocked(db.update).mockReturnValue(chain as unknown as ReturnType<typeof db.update>)

    const req = new Request("https://test/api/knowledge-bases/other-kb", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "New Name" }),
    })
    const res = await PATCH(req, { params: Promise.resolve({ id: "other-kb" }) })
    const json = await res.json()

    expect(res.status).toBe(404)
    expect(json.error).toBe("Not found")
  })

  it("returns 401 when unauthenticated", async () => {
    vi.mocked(resolveAuthenticatedUserId).mockImplementation(mockResolveSessionUserIdUnauth())

    const req = new Request("https://test/api/knowledge-bases/kb-1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "New Name" }),
    })
    const res = await PATCH(req, { params: Promise.resolve({ id: "kb-1" }) })

    expect(res.status).toBe(401)
  })
})
