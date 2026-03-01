/**
 * Version status endpoint — exposes cached version check result to the UI.
 *
 * The version check runs on startup (via instrumentation.ts) in self-host mode.
 * This endpoint simply returns the cached result so the version banner can display it.
 *
 * Returns a safe fallback if the check hasn't run yet (not self-host mode or
 * instrumentation hasn't completed).
 */

import { getVersionStatus } from "@/lib/version-check"

export const dynamic = "force-dynamic"

export async function GET() {
  const status = getVersionStatus()

  if (status === null) {
    return Response.json({
      current: "unknown",
      latest: null,
      updateAvailable: false,
    })
  }

  return Response.json(status)
}
