/**
 * Phase 27 Plan 07: SSE route unit tests.
 *
 * Covers smoke-level assertions for:
 * 1. IDOR: 404 when KB not owned by user (no stream opened)
 * 2. Auth: 401 when unauthenticated
 * 3. Vercel path: LRANGE targets kb:<kbId>:events list key
 * 4. Self-host path: ioredis subscribe called with kb:<kbId>:progress channel
 *
 * Full streaming behavior (event bytes, terminal close, replay) is covered
 * by UAT (Plan 10 curl -N against a live instance during real ingest).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"

// ---------------------------------------------------------------------------
// Hoist mock factories above vi.mock() hoisting boundary
// ---------------------------------------------------------------------------
const mocks = vi.hoisted(() => {
  const mockLrange = vi.fn(async () => [] as string[])
  const mockSubscribeFn = vi.fn((channel: string, cb: (err: Error | null) => void) => { cb(null); return Promise.resolve() })
  const mockOnFn = vi.fn()
  const mockUnsubscribe = vi.fn(async () => {})
  const mockDisconnect = vi.fn()

  // ioredis constructor mock (self-host path)
  const mockRedisConstructor = vi.fn().mockImplementation(() => ({
    lrange: mockLrange,
    subscribe: mockSubscribeFn,
    on: mockOnFn,
    unsubscribe: mockUnsubscribe,
    disconnect: mockDisconnect,
  }))

  // @upstash/redis constructor mock (Vercel path)
  // Returns an instance with a shared mockLrange spy so we can assert on it
  const mockUpstashConstructor = vi.fn().mockImplementation(() => ({
    lrange: mockLrange,
  }))

  const mockFindFirst = vi.fn()
  const mockResolveSessionUserId = vi.fn(async () => ({ userId: "user-test-uuid" }))

  return {
    mockLrange,
    mockSubscribeFn,
    mockOnFn,
    mockUnsubscribe,
    mockDisconnect,
    mockRedisConstructor,
    mockUpstashConstructor,
    mockFindFirst,
    mockResolveSessionUserId,
  }
})

// ---------------------------------------------------------------------------
// Module mocks
// ---------------------------------------------------------------------------
vi.mock("@/lib/api-key-auth", () => ({
  resolveAuthenticatedUserId: mocks.mockResolveSessionUserId,
}))

vi.mock("@/lib/db", () => ({
  db: {
    query: {
      knowledgeBases: {
        findFirst: mocks.mockFindFirst,
      },
    },
  },
}))

// Mock @upstash/redis for Vercel path — use hoisted mockLrange so the spy is shared
vi.mock("@upstash/redis", () => ({
  Redis: mocks.mockUpstashConstructor,
}))

// Mock ioredis for self-host path
vi.mock("ioredis", () => ({
  Redis: mocks.mockRedisConstructor,
}))

// ---------------------------------------------------------------------------
// Import route after mocks
// ---------------------------------------------------------------------------
import { GET } from "@/app/api/knowledge-bases/[id]/events/route"

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function makeRequest(kbId: string, opts?: { lastEventId?: string; vercel?: boolean }): Request {
  const url = new URL(`http://localhost/api/knowledge-bases/${kbId}/events`)
  if (opts?.lastEventId) url.searchParams.set("lastEventId", opts.lastEventId)
  return new Request(url.toString())
}

const KB_FIXTURE = {
  id: "kb-test-uuid",
  userId: "user-test-uuid",
  name: "Test KB",
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe("GET /api/knowledge-bases/[id]/events (SSE)", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // Default: KB found (owned by user)
    mocks.mockFindFirst.mockResolvedValue(KB_FIXTURE)
    // Default: no events in list
    mocks.mockLrange.mockResolvedValue([])
    // Default: env is NOT Vercel (self-host path)
    delete process.env.VERCEL
    delete process.env.FORCE_INLINE_EXECUTION
  })

  afterEach(() => {
    delete process.env.VERCEL
    delete process.env.FORCE_INLINE_EXECUTION
    delete process.env.REDIS_KV_REST_API_URL
    delete process.env.REDIS_KV_REST_API_TOKEN
  })

  it("returns 404 when KB not owned by user (IDOR before stream open)", async () => {
    // KB not found / not owned
    mocks.mockFindFirst.mockResolvedValue(undefined)

    const req = makeRequest("kb-other-uuid")
    const res = await GET(req, { params: Promise.resolve({ id: "kb-other-uuid" }) })

    expect(res.status).toBe(404)
    const body = await res.json() as { error: string }
    expect(body.error).toBe("Not found")
    // No Redis connections should have been opened
    expect(mocks.mockRedisConstructor).not.toHaveBeenCalled()
  })

  it("returns 401 when unauthenticated", async () => {
    const { NextResponse } = await import("next/server")
    mocks.mockResolveSessionUserId.mockResolvedValueOnce({
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    } as never)

    const req = makeRequest("kb-test-uuid")
    const res = await GET(req, { params: Promise.resolve({ id: "kb-test-uuid" }) })

    expect(res.status).toBe(401)
    // No DB or Redis access before auth check
    expect(mocks.mockFindFirst).not.toHaveBeenCalled()
  })

  it("Vercel path uses kb:<kbId>:events list key for LRANGE", async () => {
    process.env.VERCEL = "1"
    process.env.REDIS_KV_REST_API_URL = "https://upstash.example.com"
    process.env.REDIS_KV_REST_API_TOKEN = "test-token"

    const kbId = "kb-test-uuid"
    const req = makeRequest(kbId)
    const res = await GET(req, { params: Promise.resolve({ id: kbId }) })

    // SSE response headers
    expect(res.status).toBe(200)
    expect(res.headers.get("content-type")).toBe("text/event-stream")

    // Wait for initAndPoll() async chain: dynamic import → Redis constructor → setInterval fires
    // Poll up to 1500ms (3 × POLL_INTERVAL_MS) for the first lrange call
    const deadline = Date.now() + 1500
    while (mocks.mockLrange.mock.calls.length === 0 && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 50))
    }

    // @upstash/redis lrange was called with the correct list key
    expect(mocks.mockLrange).toHaveBeenCalledWith(
      `kb:${kbId}:events`,
      expect.any(Number),
      -1,
    )
  }, 5000)

  it("self-host path subscribes to kb:<kbId>:progress channel", async () => {
    // Ensure NOT Vercel
    delete process.env.VERCEL
    delete process.env.FORCE_INLINE_EXECUTION

    const kbId = "kb-test-uuid"
    const req = makeRequest(kbId)
    const res = await GET(req, { params: Promise.resolve({ id: kbId }) })

    // SSE response headers
    expect(res.status).toBe(200)
    expect(res.headers.get("content-type")).toBe("text/event-stream")

    // Give the subscribe call a tick to complete
    await new Promise((r) => setTimeout(r, 10))

    // ioredis subscribe was called with the correct channel
    expect(mocks.mockSubscribeFn).toHaveBeenCalledWith(
      `kb:${kbId}:progress`,
      expect.any(Function),
    )
  })
})
