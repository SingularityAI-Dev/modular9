/**
 * GET /api/cron/reap-stale — OPS-02 reaper cron endpoint.
 *
 * Secured by `Authorization: Bearer $CRON_SECRET` header (D-03).
 * Configured via vercel.json crons entry.
 * Staleness threshold: REAPER_STALE_MINUTES env var, default 15 (D-04).
 */
import { NextResponse } from "next/server"
import { reapStaleRuns, resolveStaleMinutes } from "@/lib/execution/reaper"

export const runtime = "nodejs"
export const maxDuration = 60

export async function GET(request: Request) {
  const expected = process.env.CRON_SECRET
  if (!expected) {
    // Fail closed if cron secret is not configured
    return NextResponse.json({ error: "Reaper not configured" }, { status: 503 })
  }
  const provided = request.headers.get("authorization")
  if (provided !== `Bearer ${expected}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const staleMinutes = resolveStaleMinutes(process.env.REAPER_STALE_MINUTES)
  const result = await reapStaleRuns(staleMinutes)
  return NextResponse.json(result, { status: 200 })
}
