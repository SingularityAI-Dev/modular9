import { describe, it, expect, vi, beforeEach } from "vitest"
import { makeNimMock, makeNimEmbeddingResponse } from "./_helpers"

// `vi.mock` is hoisted to the top of the file; use `vi.hoisted` so the mock
// references are defined before the mock factory runs.
const { credFindFirst } = vi.hoisted(() => ({ credFindFirst: vi.fn() }))

vi.mock("@/lib/db", () => {
  const db = {
    query: {
      encryptedCredentials: { findFirst: credFindFirst },
    },
    execute: vi.fn().mockResolvedValue(undefined),
    transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(db)),
  }
  return { db }
})
vi.mock("@/lib/crypto", () => ({ decryptApiKey: () => "fake-nvidia-key" }))

const nim = makeNimMock()
vi.stubGlobal("fetch", nim.mockFetch)

// Import AFTER mocks are wired.
import { embed } from "@/lib/knowledge-base/embeddings"
import { MissingCredentialError } from "@/lib/execution/errors"

beforeEach(() => {
  nim.reset()
  credFindFirst.mockReset()
})

describe("embed() — happy path", () => {
  it("short-circuits empty input without calling db or fetch", async () => {
    const result = await embed([], "user-1")
    expect(result).toEqual([])
    expect(credFindFirst).not.toHaveBeenCalled()
    expect(nim.mockFetch).not.toHaveBeenCalled()
  })

  it("returns 1024-dim vectors for each input", async () => {
    credFindFirst.mockResolvedValueOnce({ encryptedKey: "iv:tag:ct" })
    nim.pushResponse({
      ok: true,
      status: 200,
      body: makeNimEmbeddingResponse(3),
    })
    const vectors = await embed(["a", "b", "c"], "user-1")
    expect(vectors).toHaveLength(3)
    expect(vectors[0]).toHaveLength(1024)
    expect(vectors[2]).toHaveLength(1024)
  })
})

describe("embed() — failure modes", () => {
  it("throws MissingCredentialError when no NVIDIA key stored", async () => {
    credFindFirst.mockResolvedValue(undefined)
    await expect(embed(["hello"], "user-42")).rejects.toBeInstanceOf(MissingCredentialError)
    await expect(embed(["hello"], "user-42")).rejects.toMatchObject({
      provider: "nvidia",
      userId: "user-42",
    })
  })

  it("retries 429 three times with 1s/2s/4s backoff, then throws", async () => {
    vi.useFakeTimers()
    credFindFirst.mockResolvedValueOnce({ encryptedKey: "iv:tag:ct" })
    for (let i = 0; i < 4; i++) {
      nim.pushResponse({ ok: false, status: 429, body: { error: "rate-limit" } })
    }
    const p = embed(["hello"], "user-1")
    // Swallow unhandled rejection noise while advancing timers.
    p.catch(() => {})
    await vi.advanceTimersByTimeAsync(1000)
    await vi.advanceTimersByTimeAsync(2000)
    await vi.advanceTimersByTimeAsync(4000)
    await expect(p).rejects.toThrow(/NIM API error 429/)
    expect(nim.mockFetch).toHaveBeenCalledTimes(4)
    vi.useRealTimers()
  })

  it("fails fast on non-429 non-2xx (no retry)", async () => {
    credFindFirst.mockResolvedValueOnce({ encryptedKey: "iv:tag:ct" })
    nim.pushResponse({ ok: false, status: 500, body: { error: "nim down" } })
    await expect(embed(["hello"], "user-1")).rejects.toThrow(/NIM API error 500/)
    expect(nim.mockFetch).toHaveBeenCalledTimes(1)
  })
})
