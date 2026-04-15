import { and, eq, lt, sql } from "drizzle-orm"
import { db } from "@/lib/db"
import { executionHistory } from "@/lib/db/schema"

export interface ReaperResult {
  reaped: number
  staleMinutes: number
  cutoff: Date
}

/**
 * OPS-02: Transition execution_history rows stuck in `running` past the
 * staleness threshold into `failed` with `failureReason='stale'`.
 * Forward-only (D-11). Does not touch pending or historical rows outside
 * the window.
 */
export async function reapStaleRuns(staleMinutes: number): Promise<ReaperResult> {
  const cutoff = new Date(Date.now() - staleMinutes * 60 * 1000)
  const result = await db
    .update(executionHistory)
    .set({
      status: "failed",
      failureReason: "stale",
      completedAt: new Date(),
      errorMessage: sql`coalesce(${executionHistory.errorMessage}, 'Reaped by stale-run sweeper')`,
    })
    .where(
      and(
        eq(executionHistory.status, "running"),
        lt(executionHistory.startedAt, cutoff)
      )
    )
    .returning({ id: executionHistory.id })
  return { reaped: result.length, staleMinutes, cutoff }
}

export function resolveStaleMinutes(raw: string | undefined): number {
  const DEFAULT_MINUTES = 15
  if (!raw) return DEFAULT_MINUTES
  const n = Number.parseInt(raw, 10)
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_MINUTES
  return n
}
