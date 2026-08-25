import { describe, it, expect, vi, beforeEach } from "vitest"
import { mockResolveSessionUserId, mockResolveSessionUserIdUnauth, mockDbWrite } from "./_helpers"

vi.mock("@/lib/api-key-auth", () => ({ resolveAuthenticatedUserId: vi.fn() }))
vi.mock("@/lib/db", () => {
  const db = {
    insert: vi.fn(),
    execute: vi.fn().mockResolvedValue(undefined),
    transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(db)),
  }
  return { db }
})
vi.mock("@/lib/db/schema", () => ({
  knowledgeBases: {},
  kbDocuments: {},
  knowledgeChunks: {},
}))
vi.mock("drizzle-orm", () => ({
  sql: vi.fn(),
  eq: vi.fn(),
}))

import { resolveAuthenticatedUserId } from "@/lib/api-key-auth"
import { db } from "@/lib/db"
import { POST } from "@/app/api/knowledge-bases/route"

const createdKb = {
  id: "kb-new",
  userId: "user-test-uuid",
  name: "My KB",
  description: "test",
  createdAt: new Date("2024-01-01"),
  updatedAt: new Date("2024-01-01"),
}

describe("POST /api/knowledge-bases", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("creates KB with {name, description}", async () => {
    vi.mocked(resolveAuthenticatedUserId).mockImplementation(mockResolveSessionUserId())
    const chain = mockDbWrite([createdKb])
    vi.mocked(db.insert).mockReturnValue(chain as unknown as ReturnType<typeof db.insert>)

    const req = new Request("https://test/api/knowledge-bases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "My KB", description: "test" }),
    })
    const res = await POST(req)
    const json = await res.json()

    expect(res.status).toBe(201)
    expect(json.knowledgeBase).toMatchObject({ id: "kb-new", name: "My KB" })
  })

  it("400 when name missing", async () => {
    vi.mocked(resolveAuthenticatedUserId).mockImplementation(mockResolveSessionUserId())

    const req = new Request("https://test/api/knowledge-bases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    })
    const res = await POST(req)
    const json = await res.json()

    expect(res.status).toBe(400)
    expect(json.error).toContain("name is required")
  })

  it("401 when unauthenticated", async () => {
    vi.mocked(resolveAuthenticatedUserId).mockImplementation(mockResolveSessionUserIdUnauth())

    const req = new Request("https://test/api/knowledge-bases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "KB" }),
    })
    const res = await POST(req)
    expect(res.status).toBe(401)
  })
})
