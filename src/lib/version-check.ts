/**
 * Version check — compares the running app version against the latest GitHub release.
 *
 * Non-fatal: any error (no network, rate limited, bad response) is caught and silently
 * discarded. The app must always start regardless of version check outcome.
 *
 * Only runs when SELF_HOST_MODE=true (triggered from instrumentation.ts).
 * Result is stored in a module-level variable and exposed via getVersionStatus().
 */

interface VersionStatus {
  current: string
  latest: string | null
  updateAvailable: boolean
}

/** Module-level cache — populated once on startup, read by /api/version on demand */
let versionStatus: VersionStatus | null = null

/**
 * Compares two semver strings (e.g. "1.2.3" and "1.3.0").
 * Returns true if `latest` is strictly greater than `current`.
 *
 * Handles simple numeric semver only — no pre-release suffix parsing.
 */
function isNewerVersion(current: string, latest: string): boolean {
  const parseParts = (v: string) => v.split(".").map((n) => parseInt(n, 10) || 0)
  const currentParts = parseParts(current)
  const latestParts = parseParts(latest)
  const len = Math.max(currentParts.length, latestParts.length)
  for (let i = 0; i < len; i++) {
    // eslint-disable-next-line security/detect-object-injection -- i is a numeric loop index bounded by array length, not user input
    const c = currentParts[i] ?? 0
    // eslint-disable-next-line security/detect-object-injection -- i is a numeric loop index bounded by array length, not user input
    const l = latestParts[i] ?? 0
    if (l > c) return true
    if (l < c) return false
  }
  return false
}

/**
 * Fetches the latest release from GitHub and sets `versionStatus`.
 *
 * Wrapped in try/catch — any error is swallowed and versionStatus.latest is set to null.
 * Startup continues regardless.
 */
export async function checkVersion(): Promise<void> {
  const current = process.env.npm_package_version ?? "0.0.0"

  try {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 5_000)

    let latest: string | null = null
    try {
      const response = await fetch(
        "https://api.github.com/repos/vulpin/vulpin-modular/releases/latest",
        {
          signal: controller.signal,
          headers: {
            Accept: "application/vnd.github.v3+json",
            "User-Agent": "vulpin-modular-self-host",
          },
        }
      )
      if (response.ok) {
        const data = (await response.json()) as { tag_name?: string }
        if (data.tag_name) {
          // Strip leading "v" from tag name (e.g. "v1.2.3" → "1.2.3")
          latest = data.tag_name.replace(/^v/, "")
        }
      }
    } finally {
      clearTimeout(timeoutId)
    }

    versionStatus = {
      current,
      latest,
      updateAvailable: latest !== null ? isNewerVersion(current, latest) : false,
    }
  } catch {
    // Non-fatal: network unavailable, rate limited, timeout, etc.
    // Set a safe fallback so callers always get a valid object
    versionStatus = {
      current,
      latest: null,
      updateAvailable: false,
    }
  }
}

/**
 * Returns the cached version status, or null if checkVersion() has not been called yet.
 * Used by /api/version to expose the result to the UI banner.
 */
export function getVersionStatus(): VersionStatus | null {
  return versionStatus
}
