"use client"

import { useState, useEffect } from "react"
import { X } from "lucide-react"

interface VersionStatus {
  current: string
  latest: string | null
  updateAvailable: boolean
}

/**
 * Version update banner — shown at the top of the page when a newer version is available.
 *
 * Only renders in self-host mode (NEXT_PUBLIC_SELF_HOST_MODE must be truthy).
 * Fetches /api/version on mount and shows a dismissable amber banner if an update exists.
 * Dismissed state is session-scoped (useState) — reappears on next page load.
 *
 * Uses useEffect + fetch (no SWR) to avoid adding new dependencies.
 */
export default function VersionBanner() {
  const [status, setStatus] = useState<VersionStatus | null>(null)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    // Only fetch in self-host mode
    if (!process.env.NEXT_PUBLIC_SELF_HOST_MODE) return

    fetch("/api/version")
      .then((res) => res.json())
      .then((data: VersionStatus) => setStatus(data))
      .catch(() => {
        // Non-fatal — silently ignore fetch errors
      })
  }, [])

  if (!status?.updateAvailable || dismissed) return null

  return (
    <div
      role="banner"
      className="flex items-center justify-between gap-4 bg-amber-900 px-4 py-2 text-sm text-amber-100"
    >
      <span>
        A new version of Vulpin Modular is available (v{status.latest}). You are running v
        {status.current}.
      </span>
      <button
        type="button"
        aria-label="Dismiss update notification"
        onClick={() => setDismissed(true)}
        className="shrink-0 rounded p-0.5 hover:bg-amber-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400"
      >
        <X className="size-4" />
      </button>
    </div>
  )
}
