import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"

// Track fetch calls
let fetchCalls: { url: string; init: RequestInit }[] = []
let fetchResponses: Array<{ ok: boolean; status: number; statusText: string; body: unknown }>

// Mock global fetch
const mockFetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
  const urlStr = typeof url === "string" ? url : url instanceof URL ? url.toString() : url.url
  fetchCalls.push({ url: urlStr, init: init ?? {} })
  const response = fetchResponses.shift() ?? { ok: false, status: 500, statusText: "No mock", body: {} }
  return {
    ok: response.ok,
    status: response.status,
    statusText: response.statusText,
    text: async () => JSON.stringify(response.body),
    json: async () => response.body,
  } as Response
})

vi.stubGlobal("fetch", mockFetch)

import { executeConnector } from "@/lib/execution/connector-executor"

beforeEach(() => {
  fetchCalls = []
  fetchResponses = []
  mockFetch.mockClear()
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe("StoryForge auth path", () => {
  it("sends X-API-Key header with auth.api_key to custom render_url", async () => {
    // Submit response with job_id
    fetchResponses.push({
      ok: true,
      status: 200,
      statusText: "OK",
      body: { job_id: "job_001" },
    })
    // Poll response with complete status
    fetchResponses.push({
      ok: true,
      status: 200,
      statusText: "OK",
      body: { status: "complete", video_url: "https://cdn/video.mp4" },
    })

    const promise = executeConnector(
      "storyforge-renderer",
      {
        action: "render_video",
        auth: { api_key: "sf_test_key_123", render_url: "https://custom.storyforge.dev" },
        params: {},
      },
      "test script"
    )

    // Advance past the 30s poll interval sleep
    await vi.advanceTimersByTimeAsync(31_000)

    const result = await promise

    expect(result.success).toBe(true)

    // Verify submit call
    expect(fetchCalls.length).toBeGreaterThanOrEqual(1)
    const submitCall = fetchCalls[0]
    expect(submitCall.url).toBe("https://custom.storyforge.dev/api/render")
    expect((submitCall.init.headers as Record<string, string>)["X-API-Key"]).toBe(
      "sf_test_key_123"
    )
    expect((submitCall.init.headers as Record<string, string>)["Content-Type"]).toBe(
      "application/json"
    )

    // Verify poll call also uses custom URL
    const pollCall = fetchCalls[1]
    expect(pollCall.url).toBe("https://custom.storyforge.dev/api/render/job_001")
    expect((pollCall.init.headers as Record<string, string>)["X-API-Key"]).toBe(
      "sf_test_key_123"
    )
  })

  it("falls back to default URL when auth.render_url is absent", async () => {
    fetchResponses.push({
      ok: true,
      status: 200,
      statusText: "OK",
      body: { job_id: "job_002" },
    })
    fetchResponses.push({
      ok: true,
      status: 200,
      statusText: "OK",
      body: { status: "complete", video_url: "https://cdn/video2.mp4" },
    })

    const promise = executeConnector(
      "storyforge-renderer",
      {
        action: "render_video",
        auth: { api_key: "sf_key_456" },
        params: {},
      },
      "test script"
    )

    await vi.advanceTimersByTimeAsync(31_000)

    const result = await promise

    expect(result.success).toBe(true)
    expect(fetchCalls[0].url).toBe(
      "https://storyforge-vfm5.onrender.com/api/render"
    )
  })

  it("returns failure without making fetch calls when api_key is missing", async () => {
    const result = await executeConnector(
      "storyforge-renderer",
      {
        action: "render_video",
        auth: {},
        params: {},
      },
      "test script"
    )

    expect(result.success).toBe(false)
    expect(result.raw).toContain("API key is required")
    expect(fetchCalls.length).toBe(0)
  })
})
