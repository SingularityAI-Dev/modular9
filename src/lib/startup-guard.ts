/**
 * Startup guard — validates that secrets are set to secure values before the app starts.
 *
 * Called via src/instrumentation.ts on server startup (Node.js runtime only).
 * If any secret is missing or matches a known default/placeholder, the process exits
 * immediately so the app never starts in an insecure state.
 */

const KNOWN_DEFAULTS = ["CHANGE_ME", "changeme", "your-secret-here", "example", ""]

/**
 * Returns true if the given value is insecure — either matches a known default
 * pattern (case-insensitive) or is shorter than 32 characters.
 */
function isInsecure(value: string | undefined): boolean {
  if (!value) return true
  if (value.length < 32) return true
  const lower = value.toLowerCase()
  return KNOWN_DEFAULTS.some((d) => lower.includes(d.toLowerCase()))
}

/**
 * Asserts that ENCRYPTION_KEY and NEXTAUTH_SECRET are set to secure values.
 *
 * Writes a clear error to stderr and calls process.exit(1) if either secret
 * is missing, too short, or matches a known default placeholder.
 *
 * This is intentionally fatal — an insecure startup is worse than no startup.
 */
/**
 * Asserts NODE_ENV === "production" in deployed environments.
 *
 * The guest-user fallback, sentinel-write rejection, and dev-route 404 gates
 * all key off NODE_ENV. Vercel sets it automatically; self-host Docker and the
 * Render worker must set it explicitly or the app silently accepts guest
 * writes. Deployment is detected via SELF_HOST_MODE or Render's RENDER marker.
 */
export function assertProductionNodeEnv(): void {
  const deployed = process.env.SELF_HOST_MODE === "true" || process.env.RENDER === "true"
  if (deployed && process.env.NODE_ENV !== "production") {
    process.stderr.write(
      [
        "",
        "[MODULAR9] FATAL: NODE_ENV is not 'production' in a deployed environment.",
        `  NODE_ENV=${JSON.stringify(process.env.NODE_ENV ?? "")}`,
        "  Auth gates and guest-fallback protection depend on it. Set NODE_ENV=production.",
        "",
      ].join("\n")
    )
    process.exit(1)
  }
}

export function assertSecureSecrets(): void {
  const encryptionKey = process.env.ENCRYPTION_KEY
  const nextAuthSecret = process.env.NEXTAUTH_SECRET

  const encryptionInsecure = isInsecure(encryptionKey)
  const nextAuthInsecure = isInsecure(nextAuthSecret)

  if (encryptionInsecure || nextAuthInsecure) {
    const problems: string[] = []
    if (encryptionInsecure) problems.push("ENCRYPTION_KEY")
    if (nextAuthInsecure) problems.push("NEXTAUTH_SECRET")

    process.stderr.write(
      [
        "",
        "[MODULAR9] FATAL: Insecure or missing secrets detected.",
        `  Affected variables: ${problems.join(", ")}`,
        "  Run ./setup.sh to generate secure secrets before starting.",
        "  See .env.self-host.example for required variables.",
        "",
      ].join("\n")
    )
    process.exit(1)
  }
}
