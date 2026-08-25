import { sql } from "drizzle-orm"
import { db } from "@/lib/db"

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
 *
 * Cross-tenant by design — there is no single userId to scope this with, it
 * sweeps every user's stuck runs in one statement. Routes through the
 * reap_stale_runs() SECURITY DEFINER function (migration 0014) rather than
 * withUserScope: under RLS, an unscoped query here would silently reap zero
 * rows forever, every cron run, with no error and a healthy-looking 200.
 */
export async function reapStaleRuns(staleMinutes: number): Promise<ReaperResult> {
  const cutoff = new Date(Date.now() - staleMinutes * 60 * 1000)
  const result = await db.execute(sql`SELECT * FROM reap_stale_runs(${staleMinutes})`)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows = ((result as any).rows ?? result ?? []) as Array<{ id: string }>
  return { reaped: rows.length, staleMinutes, cutoff }
}

export function resolveStaleMinutes(raw: string | undefined): number {
  const DEFAULT_MINUTES = 15
  if (!raw) return DEFAULT_MINUTES
  const n = Number.parseInt(raw, 10)
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_MINUTES
  return n
}
