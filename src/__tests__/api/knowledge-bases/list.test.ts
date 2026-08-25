import { describe, it, expect, vi, beforeEach } from "vitest"
import { mockResolveSessionUserId, mockResolveSessionUserIdUnauth, mockDbSelect } from "./_helpers"

vi.mock("@/lib/api-key-auth", () => ({ resolveAuthenticatedUserId: vi.fn() }))
vi.mock("@/lib/db", () => {
  const db = {
    select: vi.fn(),
    execute: vi.fn().mockResolvedValue(undefined),
    transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(db)),
  }
  return { db }
})
vi.mock("@/lib/db/schema", () => ({
  knowledgeBases: { id: "id", name: "name", description: "description", createdAt: "createdAt", updatedAt: "updatedAt", userId: "userId" },
  kbDocuments: { kbId: "kbId" },
  knowledgeChunks: { knowledgeBaseId: "knowledgeBaseId" },
}))
vi.mock("drizzle-orm", () => ({
  sql: vi.fn((strings: TemplateStringsArray, ...values: unknown[]) => {
    const expr = { __sql: true, strings, values, as: vi.fn().mockReturnThis() }
    return expr
  }),
  eq: vi.fn((a: unknown, b: unknown) => ({ __eq: true, a, b })),
}))

import { resolveAuthenticatedUserId } from "@/lib/api-key-auth"
import { db } from "@/lib/db"
import { GET } from "@/app/api/knowledge-bases/route"

const mockRows = [
  { id: "kb-1", name: "My KB", description: "desc", createdAt: new Date("2024-01-01"), updatedAt: new Date("2024-01-01"), documentCount: 2, chunkCount: 10 },
  { id: "kb-2", name: "Other KB", description: "", createdAt: new Date("2024-02-01"), updatedAt: new Date("2024-02-01"), documentCount: 0, chunkCount: 0 },
]

describe("GET /api/knowledge-bases", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("returns list with documentCount and chunkCount per row", async () => {
    vi.mocked(resolveAuthenticatedUserId).mockImplementation(mockResolveSessionUserId())
    const chain = mockDbSelect(mockRows)
    vi.mocked(db.select).mockReturnValue(chain as unknown as ReturnType<typeof db.select>)

    const res = await GET(new Request("https://test/api/knowledge-bases"))
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(json.bases).toHaveLength(2)
    expect(json.bases[0]).toMatchObject({ id: "kb-1", documentCount: 2, chunkCount: 10 })
    expect(json.bases[1]).toMatchObject({ id: "kb-2", documentCount: 0, chunkCount: 0 })
  })

  it("returns 401 when resolveAuthenticatedUserId returns response", async () => {
    vi.mocked(resolveAuthenticatedUserId).mockImplementation(mockResolveSessionUserIdUnauth())

    const res = await GET(new Request("https://test/api/knowledge-bases"))
    expect(res.status).toBe(401)
    const json = await res.json()
    expect(json.error).toBe("Unauthorized")
  })

  it("orders results by createdAt", async () => {
    vi.mocked(resolveAuthenticatedUserId).mockImplementation(mockResolveSessionUserId())
    const chain = mockDbSelect(mockRows)
    vi.mocked(db.select).mockReturnValue(chain as unknown as ReturnType<typeof db.select>)

    await GET(new Request("https://test/api/knowledge-bases"))

    expect(chain.orderBy).toHaveBeenCalled()
  })
})
