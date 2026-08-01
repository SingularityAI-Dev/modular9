/**
 * Plan definitions: the SSOT for what a given account is allowed to consume.
 *
 * Read this file before writing any quota copy. The pricing page currently
 * states that executions are "not metered or limited during the beta", and the
 * shipped `beta` plan below honours that literally: `monthlyTokens: null` means
 * no cap, so the enforcement path runs and allows. The machinery is real and
 * under test (see plans.test.ts / usage.test.ts, which exercise a capped plan);
 * only the current default declines to cap.
 *
 * When a paid tier ships, add it here with a number instead of null. Nothing
 * else has to change: enforcement, the usage API, and the settings card all
 * read from this table. Never hardcode a quota anywhere else.
 */

export type PlanId = "beta" | "unlimited"

export interface Plan {
  id: PlanId
  label: string
  /** Tokens per calendar month, or null for uncapped. */
  monthlyTokens: number | null
  /**
   * Runs per rolling hour. Enforced separately by the Upstash sliding window in
   * execution/rate-limit.ts; recorded here so one table describes the whole
   * allowance rather than splitting it across two files.
   */
  runsPerHour: number
  /** Shown to the user in the usage card. */
  description: string
}

export const PLANS: Record<PlanId, Plan> = {
  beta: {
    id: "beta",
    label: "Open beta",
    monthlyTokens: null,
    runsPerHour: 60,
    description:
      "Usage is measured and shown to you, but not capped. You bring your own model keys, so inference is billed by your provider, not by us.",
  },
  unlimited: {
    id: "unlimited",
    label: "Self-hosted",
    monthlyTokens: null,
    runsPerHour: 60,
    description: "No usage ceiling. Intended for self-host and internal accounts.",
  },
}

export const DEFAULT_PLAN_ID: PlanId = "beta"

/** Resolves a stored plan string to a Plan, falling back to the default. */
export function getPlan(planId: string | null | undefined): Plan {
  if (planId && planId in PLANS) return PLANS[planId as PlanId]
  return PLANS[DEFAULT_PLAN_ID]
}

export function isPlanId(value: string): value is PlanId {
  return value in PLANS
}
