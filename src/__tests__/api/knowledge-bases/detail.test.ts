import { describe, it, expect, vi, beforeEach } from "vitest"
import { mockResolveSessionUserId, mockResolveSessionUserIdUnauth, mockDbSelect } from "./_helpers"

vi.mock("@/lib/api-key-auth", () => ({ resolveAuthenticatedUserId: vi.fn() }))
vi.mock("@/lib/db", () => {
  const db = {
    query: { knowledgeBases: { findFirst: vi.fn() } },
    select: vi.fn(),
    execute: vi.fn().mockResolvedValue(undefined),
    transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(db)),
  }
  return { db }
})
vi.mock("@/lib/db/schema", () => ({
  knowledgeBases: { id: "id", userId: "userId" },
  kbDocuments: { kbId: "kbId", createdAt: "createdAt" },
}))
vi.mock("drizzle-orm", () => ({
  and: vi.fn((...args: unknown[]) => ({ __and: args })),
  eq: vi.fn((a: unknown, b: unknown) => ({ __eq: true, a, b })),
  desc: vi.fn((col: unknown) => ({ __desc: col })),
  sql: vi.fn(),
}))

import { resolveAuthenticatedUserId } from "@/lib/api-key-auth"
import { db } from "@/lib/db"
import { GET } from "@/app/api/knowledge-bases/[id]/route"

const kbRow = {
  id: "kb-1",
  userId: "user-test-uuid",
  name: "My KB",
  description: "desc",
  createdAt: new Date("2024-01-01"),
  updatedAt: new Date("2024-01-01"),
}

const docRows = [
  { id: "doc-2", kbId: "kb-1", sourceRef: "file2.pdf", createdAt: new Date("2024-02-01") },
  { id: "doc-1", kbId: "kb-1", sourceRef: "file1.pdf", createdAt: new Date("2024-01-01") },
]

describe("GET /api/knowledge-bases/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("returns KB with embedded documents ordered by createdAt DESC", async () => {
    vi.mocked(resolveAuthenticatedUserId).mockImplementation(mockResolveSessionUserId())
    vi.mocked(db.query.knowledgeBases.findFirst).mockResolvedValue(kbRow as never)
    const chain = mockDbSelect(docRows)
    vi.mocked(db.select).mockReturnValue(chain as unknown as ReturnType<typeof db.select>)

    const req = new Request("https://test/api/knowledge-bases/kb-1")
    const res = await GET(req, { params: Promise.resolve({ id: "kb-1" }) })
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(json.knowledgeBase).toMatchObject({ id: "kb-1", name: "My KB" })
    expect(json.knowledgeBase.documents).toHaveLength(2)
    expect(chain.orderBy).toHaveBeenCalled()
  })

  it("returns 404 when KB not owned by user (IDOR)", async () => {
    vi.mocked(resolveAuthenticatedUserId).mockImplementation(mockResolveSessionUserId())
    vi.mocked(db.query.knowledgeBases.findFirst).mockResolvedValue(undefined as never)

    const req = new Request("https://test/api/knowledge-bases/other-kb")
    const res = await GET(req, { params: Promise.resolve({ id: "other-kb" }) })
    const json = await res.json()

    expect(res.status).toBe(404)
    expect(json.error).toBe("Not found")
  })

  it("returns 401 when unauthenticated", async () => {
    vi.mocked(resolveAuthenticatedUserId).mockImplementation(mockResolveSessionUserIdUnauth())

    const req = new Request("https://test/api/knowledge-bases/kb-1")
    const res = await GET(req, { params: Promise.resolve({ id: "kb-1" }) })

    expect(res.status).toBe(401)
  })
})
