/**
 * Usage aggregation: what an account has consumed in the current billing period.
 *
 * `execution_history` already persists per-run `tokenUsed` (and per-node counts
 * in `nodeLogs`), so the period total is an aggregate over that table rather
 * than a second write path that could drift from it. Migration 0012 adds the
 * (user_id, created_at) index this query needs.
 *
 * Periods are calendar months in UTC. Nothing here reads wall-clock time except
 * through the injectable `now` parameter, so the tests are deterministic.
 *
 * SERVER-SIDE ONLY.
 */

import { and, eq, gte, lt, sql } from "drizzle-orm"
import { db } from "@/lib/db"
import { withUserScope } from "@/lib/db/scoped"
import { executionHistory, users } from "@/lib/db/schema"
import { getPlan, type Plan } from "./plans"

export interface BillingPeriod {
  /** Inclusive start of the period. */
  start: Date
  /** Exclusive end of the period. */
  end: Date
}

export interface UsageSummary {
  plan: Plan
  period: BillingPeriod
  tokensUsed: number
  runs: number
  /** Null when the plan is uncapped. */
  tokensRemaining: number | null
  /** 0..1, or null when the plan is uncapped. */
  fractionUsed: number | null
  /** True when a capped plan has been exhausted. */
  overQuota: boolean
}

/** The calendar month containing `now`, in UTC. */
export function currentBillingPeriod(now: Date): BillingPeriod {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1))
  return { start, end }
}

/**
 * Tokens and run count for one user within a period.
 *
 * Counts every run created in the window regardless of terminal status: a run
 * that errored halfway still spent the tokens it spent.
 */
export async function getPeriodUsage(
  userId: string,
  period: BillingPeriod
): Promise<{ tokensUsed: number; runs: number }> {
  const [row] = await withUserScope(userId, (tx) =>
    tx
      .select({
        tokensUsed: sql<number>`COALESCE(SUM(${executionHistory.tokenUsed}), 0)::int`,
        runs: sql<number>`COUNT(*)::int`,
      })
      .from(executionHistory)
      .where(
        and(
          eq(executionHistory.userId, userId),
          gte(executionHistory.createdAt, period.start),
          lt(executionHistory.createdAt, period.end)
        )
      )
  )

  return { tokensUsed: Number(row?.tokensUsed ?? 0), runs: Number(row?.runs ?? 0) }
}

/** Resolves the user's plan from the users table, defaulting when unset. */
export async function getUserPlan(userId: string): Promise<Plan> {
  const [row] = await db
    .select({ plan: users.plan })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1)
  return getPlan(row?.plan)
}

/** Plan + consumption for the period containing `now`. */
export async function getUsageSummary(userId: string, now: Date): Promise<UsageSummary> {
  const period = currentBillingPeriod(now)
  const [plan, usage] = await Promise.all([getUserPlan(userId), getPeriodUsage(userId, period)])
  return summarize(plan, period, usage)
}

/** Pure assembly of a summary, separated so it is testable without a database. */
export function summarize(
  plan: Plan,
  period: BillingPeriod,
  usage: { tokensUsed: number; runs: number }
): UsageSummary {
  const cap = plan.monthlyTokens
  if (cap === null) {
    return {
      plan,
      period,
      tokensUsed: usage.tokensUsed,
      runs: usage.runs,
      tokensRemaining: null,
      fractionUsed: null,
      overQuota: false,
    }
  }
  return {
    plan,
    period,
    tokensUsed: usage.tokensUsed,
    runs: usage.runs,
    tokensRemaining: Math.max(0, cap - usage.tokensUsed),
    fractionUsed: cap === 0 ? 1 : usage.tokensUsed / cap,
    overQuota: usage.tokensUsed >= cap,
  }
}

export type PlanQuotaResult =
  | { ok: true }
  | { ok: false; status: 429; body: object; headers: Record<string, string> }

/**
 * Execution-start quota gate. Mirrors checkExecutionStartLimit's result shape so
 * route handlers treat both the same way.
 *
 * Fails OPEN on a database error, matching the rate limiter: a metering outage
 * must not take workflow execution down with it.
 */
export async function checkPlanQuota(userId: string, now: Date = new Date()): Promise<PlanQuotaResult> {
  try {
    const summary = await getUsageSummary(userId, now)
    if (!summary.overQuota) return { ok: true }

    const retryAfterSeconds = Math.max(1, Math.ceil((summary.period.end.getTime() - now.getTime()) / 1000))
    return {
      ok: false,
      status: 429,
      body: {
        error: `Monthly token quota reached for the ${summary.plan.label} plan`,
        plan: summary.plan.id,
        tokensUsed: summary.tokensUsed,
        monthlyTokens: summary.plan.monthlyTokens,
        resetsAt: summary.period.end.toISOString(),
      },
      headers: { "Retry-After": String(retryAfterSeconds) },
    }
  } catch (err) {
    console.error("[plan-quota] usage lookup failed, failing OPEN:", err)
    return { ok: true }
  }
}
