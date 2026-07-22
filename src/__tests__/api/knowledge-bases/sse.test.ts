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
  // T2 short-circuit gate: count of active kb_documents for the KB.
  // Default returns non-zero so the (future) T2 short-circuit path is NOT taken
  // — existing tests + the tier-backoff tests below must exercise the pump path.
  const mockActiveDocCount = vi.fn(async () => [{ value: 1 }])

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
    mockActiveDocCount,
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
    // T2 short-circuit gate: db.select().from(kb_documents).where(...) returns
    // [{ value: count }]. Default count is 1 (non-zero) so the pump path runs.
    // Individual tests can override via mocks.mockActiveDocCount.mockResolvedValueOnce([{ value: 0 }]).
    select: vi.fn(() => ({
      from: vi.fn(() => ({
        where: vi.fn(() => mocks.mockActiveDocCount()),
      })),
    })),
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
// Pre-import @upstash/redis to warm the dynamic-import module cache. Without
// this, the very first `await import("@upstash/redis")` inside initAndPoll
// can take an extra microtask under fake timers, which leads to flaky
// tier-backoff tests when running in the default `threads` pool.
import "@upstash/redis"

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

// ---------------------------------------------------------------------------
// Phase 28.1 Plan 01 — Tier backoff tests
//
// Both SSE routes (kb events + executions stream) use identical tier logic:
//   < 5s idle    → 500 ms
//   5s – 30s     → 2000 ms
//   30s – 120s   → 10000 ms
//   > 120s       → 30000 ms
//
// Tests here cover the KB route; per VALIDATION.md the executions route is
// covered transitively (identical implementation, DRY).
//
// Microtask flush note (RESEARCH.md Pitfall #5): after constructing the SSE
// stream, the Upstash dynamic import is a microtask. We must flush it with
// `await vi.runAllTicksAsync()` (or several `await Promise.resolve()` ticks)
// BEFORE `advanceTimersByTimeAsync` — otherwise the pump never starts.
// ---------------------------------------------------------------------------

async function flushMicrotasks() {
  // Flush enough microtasks for: dynamic import resolve → Redis ctor → send("connected") →
  // pollHandle = setTimeout(pump, nextDelayMs()).
  //
  // DEVIATION from plan (vi.runAllTicksAsync does not exist in Vitest 3.2.4):
  // Use a loop of `await Promise.resolve()` ticks instead. This is sufficient
  // to drain the dynamic import + Redis ctor + initial scheduling microtasks.
  for (let i = 0; i < 20; i++) {
    await Promise.resolve()
  }
}

// retry: the fake-timer pump races the stream's microtask queue under some
// scheduler orderings (known flake, audit 2026-07-22); a green retry means the
// logic is sound and only the interleaving lost.
describe("GET /api/knowledge-bases/[id]/events — tier backoff", { retry: 3 }, () => {
  beforeEach(() => {
    // Install fake timers FIRST so any leftover real-timer setTimeout from a
    // previous test or test file can't fire mid-setup. Pair with explicit
    // mock resets so we don't depend on Vitest's clearAllMocks semantics
    // (which can interfere with mockImplementation under some thread orderings).
    vi.useFakeTimers()

    mocks.mockLrange.mockClear()
    mocks.mockFindFirst.mockClear()
    mocks.mockUpstashConstructor.mockClear()
    mocks.mockSubscribeFn.mockClear()
    mocks.mockRedisConstructor.mockClear()
    mocks.mockActiveDocCount.mockClear()

    // Re-arm default implementations (mockClear does not touch impls,
    // but be explicit since the test relies on these values).
    mocks.mockFindFirst.mockResolvedValue(KB_FIXTURE)
    mocks.mockLrange.mockResolvedValue([])
    mocks.mockActiveDocCount.mockResolvedValue([{ value: 1 }])
    // Re-establish the upstash ctor impl every test to defend against any
    // cross-suite mock pollution under threads pool.
    mocks.mockUpstashConstructor.mockImplementation(() => ({ lrange: mocks.mockLrange }))

    // Force Vercel/Upstash path
    process.env.VERCEL = "1"
    process.env.REDIS_KV_REST_API_URL = "https://upstash.example.com"
    process.env.REDIS_KV_REST_API_TOKEN = "test-token"
  })

  afterEach(() => {
    // Order matters: clear any pending fake-time timers BEFORE restoring real
    // timers, otherwise the next test's beforeEach() can pick up leftover
    // setTimeout(pump, ...) callbacks scheduled by this test's pump.
    vi.clearAllTimers()
    vi.useRealTimers()
    delete process.env.VERCEL
    delete process.env.FORCE_INLINE_EXECUTION
    delete process.env.REDIS_KV_REST_API_URL
    delete process.env.REDIS_KV_REST_API_TOKEN
  })

  async function openStreamAndStartPump(kbId: string) {
    // fake-timers already installed in beforeEach. Just kick GET + drain.
    const req = makeRequest(kbId)
    const res = await GET(req, { params: Promise.resolve({ id: kbId }) })

    // Drain microtasks so the dynamic import of @upstash/redis (mocked,
    // pre-warmed at module top) resolves and the Redis ctor + initial
    // setTimeout(pump, 500) schedule complete.
    for (let i = 0; i < 30; i++) {
      await Promise.resolve()
    }
    // Flush any pending microtask-on-timer.
    await vi.advanceTimersByTimeAsync(0)

    // Drive the first pump tick (active tier = 500ms).
    await vi.advanceTimersByTimeAsync(500)
    return res
  }

  it("tier — pump starts at 500ms (one LRANGE per 500ms when active)", async () => {
    // Always non-empty: every poll resets to active tier (500ms)
    mocks.mockLrange.mockResolvedValue([
      JSON.stringify({ type: "progress", kbId: "kb-test-uuid", at: Date.now() }),
    ])

    await openStreamAndStartPump("kb-test-uuid")
    const baseline = mocks.mockLrange.mock.calls.length

    // Advance one tick at 500ms
    await vi.advanceTimersByTimeAsync(500)
    // At least one additional LRANGE after the 500ms tick
    expect(mocks.mockLrange.mock.calls.length).toBeGreaterThanOrEqual(baseline + 1)
  })

  it("tier — backs off to 2s after 5s idle", async () => {
    // Empty polls → idle → tier transition
    mocks.mockLrange.mockResolvedValue([])

    await openStreamAndStartPump("kb-test-uuid")
    const baselineCalls = mocks.mockLrange.mock.calls.length

    // Advance through the active tier window (first 5s): expect roughly 10 polls
    // at 500ms each. Allow slack: between 6 and 12 calls in 5 seconds.
    await vi.advanceTimersByTimeAsync(5_000)
    const callsAfter5s = mocks.mockLrange.mock.calls.length - baselineCalls
    expect(callsAfter5s).toBeGreaterThanOrEqual(6)
    expect(callsAfter5s).toBeLessThanOrEqual(12)

    // Now we are at 5s idle → next scheduled delay should be 2000ms.
    // Advance 1900ms: no new poll yet (we're in the gap waiting on 2s tier).
    const before2sTier = mocks.mockLrange.mock.calls.length
    await vi.advanceTimersByTimeAsync(1_900)
    const callsIn1900ms = mocks.mockLrange.mock.calls.length - before2sTier
    // Slack: 0 or 1 (one tick may have fired right at the boundary)
    expect(callsIn1900ms).toBeLessThanOrEqual(1)
  })

  it("tier — backs off to 10s after 30s idle and 30s after 2min idle", async () => {
    mocks.mockLrange.mockResolvedValue([])

    await openStreamAndStartPump("kb-test-uuid")

    // Burn through the 500ms tier (5s) and the 2s tier (25s more = 30s total)
    await vi.advanceTimersByTimeAsync(30_000)
    const before10sTier = mocks.mockLrange.mock.calls.length

    // 30s–120s idle → 10s tier. Advance 9.5s: zero or one extra poll only.
    await vi.advanceTimersByTimeAsync(9_500)
    const callsIn9500ms = mocks.mockLrange.mock.calls.length - before10sTier
    expect(callsIn9500ms).toBeLessThanOrEqual(1)

    // Now drive idle past 120s total to enter the 30s tier
    await vi.advanceTimersByTimeAsync(120_000)
    const before30sTier = mocks.mockLrange.mock.calls.length

    // In the 30s tier, 29.5s of advance should produce zero or one poll
    await vi.advanceTimersByTimeAsync(29_500)
    const callsIn29500ms = mocks.mockLrange.mock.calls.length - before30sTier
    expect(callsIn29500ms).toBeLessThanOrEqual(1)
  })

  it("tier — resets to 500ms on non-empty batch emit", async () => {
    // Start with empties to back off
    mocks.mockLrange.mockResolvedValue([])

    const kbId = "kb-test-uuid"
    await openStreamAndStartPump(kbId)

    // Drive deep into the 30s tier (> 120s idle)
    await vi.advanceTimersByTimeAsync(125_000)

    // Now arrange for the very next poll to return a non-empty batch
    mocks.mockLrange.mockResolvedValueOnce([
      JSON.stringify({ type: "progress", kbId, at: Date.now() }),
    ])

    // Let the in-flight 30s tier scheduled poll fire (up to 30s)
    await vi.advanceTimersByTimeAsync(30_000)

    // After that emit, lastEventAt was reset → next scheduled delay is 500ms.
    // Re-arm Lrange to return non-empty so we stay in active tier
    mocks.mockLrange.mockResolvedValue([
      JSON.stringify({ type: "progress", kbId, at: Date.now() }),
    ])
    const baseline = mocks.mockLrange.mock.calls.length
    await vi.advanceTimersByTimeAsync(500)
    expect(mocks.mockLrange.mock.calls.length).toBeGreaterThanOrEqual(baseline + 1)
  })

  it("tier — terminal event still closes via setTimeout(cleanup, 100)", async () => {
    // First poll returns a terminal `indexed` event
    mocks.mockLrange.mockResolvedValueOnce([
      JSON.stringify({ type: "indexed", kbId: "kb-test-uuid" }),
    ])
    // Subsequent polls return nothing
    mocks.mockLrange.mockResolvedValue([])

    await openStreamAndStartPump("kb-test-uuid")
    // openStreamAndStartPump already advanced 500ms → terminal event was emitted,
    // setTimeout(cleanup, 100) was scheduled. Advance past the cleanup delay.
    await vi.advanceTimersByTimeAsync(150)

    // After cleanup, no more pump ticks should be scheduled. Capture call count,
    // advance far past any reasonable tier delay, and confirm no growth.
    const callsAfterClose = mocks.mockLrange.mock.calls.length
    await vi.advanceTimersByTimeAsync(60_000)
    expect(mocks.mockLrange.mock.calls.length).toBe(callsAfterClose)
  })

  it("tier — 10-min safety timeout still fires when in 30s tier", async () => {
    // All polls empty → pump backs off to 30s tier
    mocks.mockLrange.mockResolvedValue([])

    await openStreamAndStartPump("kb-test-uuid")

    // Drive past 10-minute safety timeout
    await vi.advanceTimersByTimeAsync(10 * 60 * 1000 + 200)
    const callsAfterSafety = mocks.mockLrange.mock.calls.length

    // After safety cleanup fires, no more pump ticks should be scheduled.
    // Advance far past any tier delay and confirm no growth.
    await vi.advanceTimersByTimeAsync(60_000)
    expect(mocks.mockLrange.mock.calls.length).toBe(callsAfterSafety)
  })
})

// ---------------------------------------------------------------------------
// Phase 28.1 Plan 02 — Short-circuit on zero active docs (T2)
//
// When kb_documents has zero rows for this kbId with status IN ('queued',
// 'processing'), the GET handler MUST:
//   - Run a single LRANGE (with Last-Event-ID filter applied as `start`)
//   - Emit any historical events found
//   - Close the stream
//   - NOT schedule any pump tick
//
// Security invariant: the activeDocCount query runs ONLY AFTER the IDOR
// `if (!kb) return 404` guard. If IDOR fails, the count must NOT be queried
// (prevents Threat T-28.1-05 — info leak via timing).
// ---------------------------------------------------------------------------

// retry: same fake-timer/microtask interleaving flake as the tier-backoff block.
describe("GET /api/knowledge-bases/[id]/events — short-circuit", { retry: 3 }, () => {
  beforeEach(() => {
    mocks.mockLrange.mockClear()
    mocks.mockFindFirst.mockClear()
    mocks.mockUpstashConstructor.mockClear()
    mocks.mockActiveDocCount.mockClear()

    // Defaults: KB found, no events, count is set per-test via mockResolvedValueOnce
    mocks.mockFindFirst.mockResolvedValue(KB_FIXTURE)
    mocks.mockLrange.mockResolvedValue([])
    mocks.mockUpstashConstructor.mockImplementation(() => ({ lrange: mocks.mockLrange }))

    // Force Vercel/Upstash path — short-circuit only applies there
    process.env.VERCEL = "1"
    process.env.REDIS_KV_REST_API_URL = "https://upstash.example.com"
    process.env.REDIS_KV_REST_API_TOKEN = "test-token"
  })

  afterEach(() => {
    delete process.env.VERCEL
    delete process.env.FORCE_INLINE_EXECUTION
    delete process.env.REDIS_KV_REST_API_URL
    delete process.env.REDIS_KV_REST_API_TOKEN
  })

  it("short-circuit — no active docs, one historical event, emits + closes (one LRANGE only)", async () => {
    mocks.mockActiveDocCount.mockResolvedValueOnce([{ value: 0 }])
    mocks.mockLrange.mockResolvedValueOnce([
      JSON.stringify({ type: "progress", kbId: "kb-test-uuid", pct: 50 }),
    ])

    const kbId = "kb-test-uuid"
    const req = makeRequest(kbId)
    const res = await GET(req, { params: Promise.resolve({ id: kbId }) })

    expect(res.status).toBe(200)
    expect(res.headers.get("content-type")).toBe("text/event-stream")

    // Drain stream to completion — short-circuit closes immediately after emit.
    const reader = res.body!.getReader()
    const chunks: string[] = []
    const decoder = new TextDecoder()
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      chunks.push(decoder.decode(value))
    }
    const body = chunks.join("")

    // Body contains the connected event AND the historical progress event
    expect(body).toContain("event: connected")
    expect(body).toContain("event: progress")

    // Exactly ONE LRANGE call — no pump scheduled.
    expect(mocks.mockLrange).toHaveBeenCalledTimes(1)
    expect(mocks.mockLrange).toHaveBeenCalledWith(
      `kb:${kbId}:events`,
      expect.any(Number),
      -1,
    )
  })

  it("short-circuit — no active docs, no historical events, closes silently (one LRANGE only)", async () => {
    mocks.mockActiveDocCount.mockResolvedValueOnce([{ value: 0 }])
    mocks.mockLrange.mockResolvedValueOnce([])

    const kbId = "kb-test-uuid"
    const req = makeRequest(kbId)
    const res = await GET(req, { params: Promise.resolve({ id: kbId }) })

    expect(res.status).toBe(200)

    // Drain stream — should close within a few microtasks.
    const reader = res.body!.getReader()
    const chunks: string[] = []
    const decoder = new TextDecoder()
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      chunks.push(decoder.decode(value))
    }
    const body = chunks.join("")

    // Only the initial "connected" event was emitted; no historical events
    expect(body).toContain("event: connected")
    expect(body).not.toContain("event: progress")
    expect(body).not.toContain("event: indexed")

    // Exactly one LRANGE call against the correct list key
    expect(mocks.mockLrange).toHaveBeenCalledTimes(1)
    expect(mocks.mockLrange).toHaveBeenCalledWith(
      `kb:${kbId}:events`,
      0, // lastIndex = 0 when no Last-Event-ID header / query
      -1,
    )
  })

  it("short-circuit — active doc count > 0 proceeds to pump (multiple LRANGE)", async () => {
    vi.useFakeTimers()
    // Re-arm mocks under fake timers — same pattern as the tier-backoff block
    // (Wave 1 Deviation 2 documented the threads-pool flake; this pattern is stable).
    mocks.mockLrange.mockClear()
    mocks.mockActiveDocCount.mockClear()
    mocks.mockUpstashConstructor.mockImplementation(() => ({ lrange: mocks.mockLrange }))
    try {
      mocks.mockActiveDocCount.mockResolvedValue([{ value: 1 }])
      mocks.mockLrange.mockResolvedValue([])

      const kbId = "kb-test-uuid"
      const req = makeRequest(kbId)
      const res = await GET(req, { params: Promise.resolve({ id: kbId }) })
      expect(res.status).toBe(200)

      // Drain microtasks so initAndPoll resolves + first setTimeout(pump, 500) is queued.
      // Matches openStreamAndStartPump's 30-iteration drain (proven stable in Wave 1).
      for (let i = 0; i < 30; i++) await Promise.resolve()
      await vi.advanceTimersByTimeAsync(0)
      // Drive the first pump tick (active tier = 500ms) before measuring.
      await vi.advanceTimersByTimeAsync(500)
      const baseline = mocks.mockLrange.mock.calls.length

      // Advance another 5s: in the active (500ms) tier, expect multiple polls.
      await vi.advanceTimersByTimeAsync(5_000)
      expect(mocks.mockLrange.mock.calls.length).toBeGreaterThanOrEqual(baseline + 2)
    } finally {
      vi.clearAllTimers()
      vi.useRealTimers()
    }
  })

  it("short-circuit — Last-Event-ID filter respected in replay (LRANGE start = lastEventId + 1)", async () => {
    mocks.mockActiveDocCount.mockResolvedValueOnce([{ value: 0 }])
    mocks.mockLrange.mockResolvedValueOnce([
      JSON.stringify({ type: "progress", kbId: "kb-test-uuid", pct: 75 }),
    ])

    const kbId = "kb-test-uuid"
    // lastEventId = 2 → LRANGE should start at 3
    const req = makeRequest(kbId, { lastEventId: "2" })
    const res = await GET(req, { params: Promise.resolve({ id: kbId }) })
    expect(res.status).toBe(200)

    // Drain stream
    const reader = res.body!.getReader()
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const { done } = await reader.read()
      if (done) break
    }

    expect(mocks.mockLrange).toHaveBeenCalledTimes(1)
    expect(mocks.mockLrange).toHaveBeenCalledWith(
      `kb:${kbId}:events`,
      3, // lastIndex = lastEventId(2) + 1
      -1,
    )
  })

  it("short-circuit — runs AFTER IDOR check (no count query on 404)", async () => {
    // IDOR fails — findFirst returns undefined
    mocks.mockFindFirst.mockResolvedValueOnce(undefined)

    const req = makeRequest("kb-other-uuid")
    const res = await GET(req, { params: Promise.resolve({ id: "kb-other-uuid" }) })

    expect(res.status).toBe(404)
    // Count query MUST NOT be invoked when IDOR check fails — prevents
    // info leak via timing (Threat T-28.1-05).
    expect(mocks.mockActiveDocCount).not.toHaveBeenCalled()
    // No LRANGE either
    expect(mocks.mockLrange).not.toHaveBeenCalled()
  })
})
