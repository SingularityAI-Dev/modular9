import { getUsageSummary } from "@/lib/billing/usage"

const PERIOD_FORMAT: Intl.DateTimeFormatOptions = {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
}

/**
 * Read-only usage panel: what this account has spent in the current period,
 * and what its plan allows.
 *
 * Server component so the aggregate is one query on the same request rather
 * than a client fetch. During the open beta the plan is uncapped, so this shows
 * consumption with no progress bar; the bar appears automatically for a capped
 * plan because both branches read the same plan record.
 */
export async function UsageCard({ userId }: { userId: string }) {
  const summary = await getUsageSummary(userId, new Date())
  const { plan, period, tokensUsed, runs, tokensRemaining, fractionUsed } = summary

  const periodLabel = `${period.start.toLocaleDateString("en-GB", PERIOD_FORMAT)} to ${new Date(
    period.end.getTime() - 1
  ).toLocaleDateString("en-GB", PERIOD_FORMAT)} UTC`

  return (
    <div className="rounded-lg border border-border p-4 space-y-3">
      <div className="flex items-baseline justify-between gap-4">
        <span className="text-sm font-medium text-foreground">{plan.label}</span>
        <span className="text-xs text-muted-foreground tabular-nums">{periodLabel}</span>
      </div>

      <div className="flex gap-6">
        <div>
          <div className="text-lg font-semibold text-foreground tabular-nums">
            {tokensUsed.toLocaleString("en-GB")}
          </div>
          <div className="text-xs text-muted-foreground">tokens this period</div>
        </div>
        <div>
          <div className="text-lg font-semibold text-foreground tabular-nums">
            {runs.toLocaleString("en-GB")}
          </div>
          <div className="text-xs text-muted-foreground">
            {runs === 1 ? "workflow run" : "workflow runs"}
          </div>
        </div>
      </div>

      {plan.monthlyTokens !== null && fractionUsed !== null && (
        <div className="space-y-1">
          <div
            className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={plan.monthlyTokens}
            aria-valuenow={tokensUsed}
            aria-label="Tokens used this period"
          >
            <div
              className="h-full rounded-full bg-foreground/70"
              style={{ width: `${Math.min(100, fractionUsed * 100)}%` }}
            />
          </div>
          <p className="text-xs text-muted-foreground tabular-nums">
            {(tokensRemaining ?? 0).toLocaleString("en-GB")} of{" "}
            {plan.monthlyTokens.toLocaleString("en-GB")} remaining
          </p>
        </div>
      )}

      <p className="text-xs text-muted-foreground leading-snug">{plan.description}</p>
    </div>
  )
}
