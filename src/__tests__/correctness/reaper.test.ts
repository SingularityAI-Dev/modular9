import { describe, it, expect, vi, beforeEach } from "vitest"

// Capture the raw SQL query passed to db.execute — reapStaleRuns now routes
// through the reap_stale_runs() SECURITY DEFINER function (migration 0014)
// rather than a direct db.update(executionHistory), since the low-privilege
// app role has no other way to sweep across every user's stuck runs under RLS.
const captured: { query?: unknown } = {}

vi.mock("@/lib/db", () => ({
  db: {
    execute: vi.fn(async (query: unknown) => {
      captured.query = query
      return { rows: [{ id: "row-1" }, { id: "row-2" }] }
    }),
  },
}))

import { reapStaleRuns, resolveStaleMinutes } from "@/lib/execution/reaper"

beforeEach(() => {
  captured.query = undefined
})

describe("resolveStaleMinutes", () => {
  it("defaults to 15 when env unset", () => {
    expect(resolveStaleMinutes(undefined)).toBe(15)
  })
  it("defaults to 15 for empty string", () => {
    expect(resolveStaleMinutes("")).toBe(15)
  })
  it("defaults to 15 for non-numeric", () => {
    expect(resolveStaleMinutes("abc")).toBe(15)
  })
  it("defaults to 15 for zero", () => {
    expect(resolveStaleMinutes("0")).toBe(15)
  })
  it("defaults to 15 for negative", () => {
    expect(resolveStaleMinutes("-5")).toBe(15)
  })
  it("accepts positive integer override", () => {
    expect(resolveStaleMinutes("30")).toBe(30)
  })
})

describe("reapStaleRuns", () => {
  it("returns reaped count and threshold", async () => {
    const result = await reapStaleRuns(15)
    expect(result.reaped).toBe(2)
    expect(result.staleMinutes).toBe(15)
    expect(result.cutoff).toBeInstanceOf(Date)
  })
  it("calls db.execute with the reap_stale_runs() function and staleMinutes param", async () => {
    await reapStaleRuns(15)
    expect(captured.query).toBeDefined()
    // drizzle's sql`` tag produces a query object with .queryChunks / a
    // stringified template — assert the function name and param made it in,
    // without coupling to drizzle's internal shape.
    const serialized = JSON.stringify(captured.query)
    expect(serialized).toContain("reap_stale_runs")
    expect(serialized).toContain("15")
  })
  it("computes cutoff as now minus staleMinutes", async () => {
    const before = Date.now()
    const result = await reapStaleRuns(10)
    const after = Date.now()
    const cutoffMs = result.cutoff.getTime()
    expect(cutoffMs).toBeGreaterThanOrEqual(before - 10 * 60 * 1000)
    expect(cutoffMs).toBeLessThanOrEqual(after - 10 * 60 * 1000)
  })
  it("returns zero reaped when the function returns no rows", async () => {
    const { db } = await import("@/lib/db")
    vi.mocked(db.execute).mockResolvedValueOnce({ rows: [] } as never)
    const result = await reapStaleRuns(15)
    expect(result.reaped).toBe(0)
  })
})
