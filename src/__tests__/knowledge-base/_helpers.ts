import fs from "node:fs"
import path from "node:path"
import { vi } from "vitest"

/**
 * Shared NVIDIA NIM fetch mock for src/__tests__/knowledge-base/*.test.ts.
 *
 * Usage:
 *   const nim = makeNimMock()
 *   vi.stubGlobal("fetch", nim.mockFetch)
 *   beforeEach(() => nim.reset())
 *   nim.pushResponse({ ok: true, status: 200, body: makeNimEmbeddingResponse(3) })
 */
export function makeNimMock() {
  type Queued = { ok: boolean; status: number; body: unknown }
  let queue: Queued[] = []
  const mockFetch = vi.fn(async () => {
    const r = queue.shift()
    if (!r) throw new Error("[nim-mock] fetch called but no response queued")
    return {
      ok: r.ok,
      status: r.status,
      text: async () => JSON.stringify(r.body),
      json: async () => r.body,
    } as Response
  })
  return {
    mockFetch,
    pushResponse: (r: Queued) => queue.push(r),
    reset: () => {
      queue = []
      mockFetch.mockClear()
    },
    pendingCount: () => queue.length,
  }
}

/** Builds a realistic NIM embeddings response body with `count` 1024-dim vectors. */
export function makeNimEmbeddingResponse(count: number, dim = 1024) {
  return {
    data: Array.from({ length: count }, (_, i) => ({
      index: i,
      embedding: new Array(dim).fill(0.01 * (i + 1)),
    })),
  }
}

/** Reads a fixture buffer from tests/fixtures/kb/<name>. Used by extractor tests in Plan 04. */
export function readFixture(name: string): Buffer {
  const p = path.resolve(__dirname, "../../../tests/fixtures/kb", name)
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- fixture names are test-controlled, not user input
  return fs.readFileSync(p)
}
