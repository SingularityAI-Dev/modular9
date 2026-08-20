import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { createChunkCoalescer } from "@/hooks/use-execution-stream"
import type { ExecutionEvent } from "@/types/execution"

// Phase 6a: node:chunk arrives per token; the coalescer turns N chunks per
// window into one state commit. Ordering rule: flush() runs before any
// non-chunk event applies; dispose() drops the buffer (catch-up snapshots
// already contain the buffered text).

const chunk = (textDelta: string): ExecutionEvent =>
  ({ event: "node:chunk", nodeId: "n1", textDelta }) as ExecutionEvent

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe("createChunkCoalescer", () => {
  it("batches all chunks in a window into one applyBatch call", () => {
    const applyBatch = vi.fn()
    const c = createChunkCoalescer(applyBatch, 50)
    c.push(chunk("a"))
    c.push(chunk("b"))
    c.push(chunk("c"))
    expect(applyBatch).not.toHaveBeenCalled()
    vi.advanceTimersByTime(50)
    expect(applyBatch).toHaveBeenCalledTimes(1)
    expect(applyBatch.mock.calls[0][0].map((e: { textDelta: string }) => e.textDelta)).toEqual(["a", "b", "c"])
  })

  it("flush applies the buffer immediately and cancels the timer", () => {
    const applyBatch = vi.fn()
    const c = createChunkCoalescer(applyBatch, 50)
    c.push(chunk("a"))
    c.flush()
    expect(applyBatch).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(100)
    expect(applyBatch).toHaveBeenCalledTimes(1) // no double fire
  })

  it("flush with an empty buffer is a no-op", () => {
    const applyBatch = vi.fn()
    const c = createChunkCoalescer(applyBatch, 50)
    c.flush()
    expect(applyBatch).not.toHaveBeenCalled()
  })

  it("dispose drops buffered chunks without applying", () => {
    const applyBatch = vi.fn()
    const c = createChunkCoalescer(applyBatch, 50)
    c.push(chunk("a"))
    c.dispose()
    vi.advanceTimersByTime(100)
    expect(applyBatch).not.toHaveBeenCalled()
  })

  it("a new window opens after each flush", () => {
    const applyBatch = vi.fn()
    const c = createChunkCoalescer(applyBatch, 50)
    c.push(chunk("a"))
    vi.advanceTimersByTime(50)
    c.push(chunk("b"))
    vi.advanceTimersByTime(50)
    expect(applyBatch).toHaveBeenCalledTimes(2)
  })
})
