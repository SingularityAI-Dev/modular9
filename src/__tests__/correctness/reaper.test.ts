import { describe, it, expect, vi, beforeEach } from "vitest"

// Capture calls to the update builder chain
const captured: {
  setArg?: Record<string, unknown>
  whereArg?: unknown
} = {}

vi.mock("@/lib/db", () => ({
  db: {
    update: vi.fn(() => ({
      set: vi.fn((arg) => {
        captured.setArg = arg
        return {
          where: vi.fn((arg) => {
            captured.whereArg = arg
            return {
              returning: vi.fn(async () => [{ id: "row-1" }, { id: "row-2" }]),
            }
          }),
        }
      }),
    })),
  },
}))

import { reapStaleRuns, resolveStaleMinutes } from "@/lib/execution/reaper"

beforeEach(() => {
  captured.setArg = undefined
  captured.whereArg = undefined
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
  it("SET clause sets status='failed' and failureReason='stale'", async () => {
    await reapStaleRuns(15)
    expect(captured.setArg).toBeDefined()
    expect(captured.setArg!.status).toBe("failed")
    expect(captured.setArg!.failureReason).toBe("stale")
    expect(captured.setArg!.completedAt).toBeInstanceOf(Date)
  })
  it("computes cutoff as now minus staleMinutes", async () => {
    const before = Date.now()
    const result = await reapStaleRuns(10)
    const after = Date.now()
    const cutoffMs = result.cutoff.getTime()
    expect(cutoffMs).toBeGreaterThanOrEqual(before - 10 * 60 * 1000)
    expect(cutoffMs).toBeLessThanOrEqual(after - 10 * 60 * 1000)
  })
})
