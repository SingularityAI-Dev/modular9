/**
 * GET /api/usage — the caller's consumption for the current billing period.
 *
 * Read-only. During the open beta the plan is uncapped, so this reports what
 * has been spent without limiting anything; the same endpoint reports remaining
 * allowance once a capped plan exists, because both come from the plan table.
 */

import { NextResponse } from "next/server"
import { resolveAuthenticatedUserId } from "@/lib/api-key-auth"
import { getUsageSummary } from "@/lib/billing/usage"

export const runtime = "nodejs"

export async function GET(request: Request) {
  const auth = await resolveAuthenticatedUserId(request)
  if ("response" in auth) return auth.response
  const { userId } = auth

  const summary = await getUsageSummary(userId, new Date())

  return NextResponse.json({
    plan: {
      id: summary.plan.id,
      label: summary.plan.label,
      description: summary.plan.description,
      monthlyTokens: summary.plan.monthlyTokens,
      runsPerHour: summary.plan.runsPerHour,
    },
    period: {
      start: summary.period.start.toISOString(),
      end: summary.period.end.toISOString(),
    },
    tokensUsed: summary.tokensUsed,
    runs: summary.runs,
    tokensRemaining: summary.tokensRemaining,
    fractionUsed: summary.fractionUsed,
    overQuota: summary.overQuota,
  })
}
