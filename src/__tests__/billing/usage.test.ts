/**
 * Usage aggregation and plan-quota gate.
 *
 * The shipped `beta` plan is uncapped, matching the pricing page's "not metered
 * or limited during the beta". These tests therefore exercise BOTH: that the
 * uncapped plan never blocks, and that a capped plan blocks exactly at its
 * ceiling — so the enforcement path is proven now rather than the first time a
 * paid tier is switched on.
 */

import { describe, it, expect, vi, beforeEach } from "vitest"

const { selectMock, usageRows, planRows } = vi.hoisted(() => {
  const usageRows: Array<{ tokensUsed: number; runs: number }> = []
  const planRows: Array<{ plan: string | null }> = []
  return { selectMock: vi.fn(), usageRows, planRows }
})

vi.mock("@/lib/db", () => {
  const db = {
    select: (fields: Record<string, unknown>) => {
      selectMock(fields)
      const isPlanQuery = "plan" in fields
      const rows = isPlanQuery ? planRows : usageRows
      const chain = {
        from: () => chain,
        where: () => chain,
        limit: () => Promise.resolve(rows),
        then: (resolve: (v: unknown) => unknown) => resolve(rows),
      }
      return chain
    },
    execute: vi.fn().mockResolvedValue(undefined),
    transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(db)),
  }
  return { db }
})

import {
  currentBillingPeriod,
  summarize,
  getPeriodUsage,
  getUserPlan,
  checkPlanQuota,
} from "@/lib/billing/usage"
import { PLANS, getPlan, DEFAULT_PLAN_ID } from "@/lib/billing/plans"

beforeEach(() => {
  usageRows.length = 0
  planRows.length = 0
  selectMock.mockClear()
})

describe("billing period", () => {
  it("is the calendar month in UTC, end-exclusive", () => {
    const period = currentBillingPeriod(new Date("2026-08-14T22:31:00Z"))
    expect(period.start.toISOString()).toBe("2026-08-01T00:00:00.000Z")
    expect(period.end.toISOString()).toBe("2026-09-01T00:00:00.000Z")
  })

  it("rolls over at a year boundary", () => {
    const period = currentBillingPeriod(new Date("2026-12-31T23:59:59Z"))
    expect(period.start.toISOString()).toBe("2026-12-01T00:00:00.000Z")
    expect(period.end.toISOString()).toBe("2027-01-01T00:00:00.000Z")
  })

  it("uses UTC, not local time, for an instant that is a different month locally", () => {
    // 2026-09-01T00:30Z is still August in any negative-offset zone
    const period = currentBillingPeriod(new Date("2026-09-01T00:30:00Z"))
    expect(period.start.toISOString()).toBe("2026-09-01T00:00:00.000Z")
  })
})

describe("plan resolution", () => {
  it("falls back to the default plan for unknown or missing ids", () => {
    expect(getPlan(undefined).id).toBe(DEFAULT_PLAN_ID)
    expect(getPlan(null).id).toBe(DEFAULT_PLAN_ID)
    expect(getPlan("enterprise-that-does-not-exist").id).toBe(DEFAULT_PLAN_ID)
  })

  it("keeps the shipped beta plan uncapped, matching the pricing page", () => {
    expect(PLANS.beta.monthlyTokens).toBeNull()
  })

  it("reads the stored plan for a user", async () => {
    planRows.push({ plan: "unlimited" })
    await expect(getUserPlan("user-1")).resolves.toMatchObject({ id: "unlimited" })
  })
})

describe("summarize", () => {
  const period = currentBillingPeriod(new Date("2026-08-14T00:00:00Z"))

  it("reports no remaining/fraction for an uncapped plan and never flags over-quota", () => {
    const s = summarize(PLANS.beta, period, { tokensUsed: 999_999_999, runs: 4_000 })
    expect(s.tokensRemaining).toBeNull()
    expect(s.fractionUsed).toBeNull()
    expect(s.overQuota).toBe(false)
  })

  it("computes remaining and fraction for a capped plan", () => {
    const capped = { ...PLANS.beta, monthlyTokens: 1_000 }
    const s = summarize(capped, period, { tokensUsed: 250, runs: 3 })
    expect(s.tokensRemaining).toBe(750)
    expect(s.fractionUsed).toBeCloseTo(0.25)
    expect(s.overQuota).toBe(false)
  })

  it("flags over-quota exactly AT the ceiling, not after it", () => {
    const capped = { ...PLANS.beta, monthlyTokens: 1_000 }
    expect(summarize(capped, period, { tokensUsed: 999, runs: 1 }).overQuota).toBe(false)
    expect(summarize(capped, period, { tokensUsed: 1_000, runs: 1 }).overQuota).toBe(true)
  })

  it("clamps remaining at zero when usage overshoots", () => {
    const capped = { ...PLANS.beta, monthlyTokens: 1_000 }
    expect(summarize(capped, period, { tokensUsed: 1_500, runs: 1 }).tokensRemaining).toBe(0)
  })
})

describe("getPeriodUsage", () => {
  it("coerces a null SUM to zero rather than NaN", async () => {
    usageRows.push({ tokensUsed: null as unknown as number, runs: 0 })
    await expect(
      getPeriodUsage("user-1", currentBillingPeriod(new Date("2026-08-01T00:00:00Z")))
    ).resolves.toEqual({ tokensUsed: 0, runs: 0 })
  })
})

describe("checkPlanQuota", () => {
  it("allows on the uncapped beta plan no matter the spend", async () => {
    planRows.push({ plan: "beta" })
    usageRows.push({ tokensUsed: 50_000_000, runs: 900 })
    await expect(checkPlanQuota("user-1", new Date("2026-08-14T00:00:00Z"))).resolves.toEqual({
      ok: true,
    })
  })

  it("fails OPEN when the usage lookup throws, so metering cannot take execution down", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {})
    const { db } = await import("@/lib/db")
    const original = db.select
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- deliberate fault injection on the mock
    ;(db as any).select = () => {
      throw new Error("database unavailable")
    }
    await expect(checkPlanQuota("user-1", new Date("2026-08-14T00:00:00Z"))).resolves.toEqual({
      ok: true,
    })
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- restore
    ;(db as any).select = original
    spy.mockRestore()
  })
})
