/**
 * Next.js instrumentation hook — runs once on server startup (stable since Next.js 14).
 *
 * Gated on NEXT_RUNTIME === "nodejs" to skip Edge runtime where Node.js APIs
 * (process.exit, native crypto) are unavailable.
 *
 * Responsibilities:
 * 1. Assert that secrets are secure before the app accepts any requests
 * 2. Fire-and-forget version check in self-host mode (non-blocking)
 */

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // Guard runs only in self-host mode — SaaS (Vercel) manages secrets differently
    if (process.env.SELF_HOST_MODE === "true") {
      const { assertSecureSecrets, assertProductionNodeEnv } = await import("./lib/startup-guard")
      assertProductionNodeEnv()
      assertSecureSecrets()
    }

    // Version check runs only in self-host mode (SELF_HOST_MODE=true)
    // SaaS deployments never set this variable
    if (process.env.SELF_HOST_MODE === "true") {
      const { checkVersion } = await import("./lib/version-check")
      // Fire-and-forget — don't block startup for version check
      checkVersion().catch(() => {})
    }
  }
}
