/**
 * Access control static analysis test
 *
 * Verifies by static file analysis that every auth-required API route
 * contains an authentication gate. The accepted gates track the current auth
 * architecture (Phase 21 migration): resolveAuthenticatedUserId (dual
 * Bearer+session), resolveSessionUserId (session-only), getSessionUserId
 * (inline session), auth() (NextAuth), or a documented special gate
 * (NODE_ENV dev-only routes, CRON_SECRET bearer).
 * Also verifies that hot routes have IDOR protection (userId scoping).
 *
 * This is a static analysis test: no live server or HTTP requests needed.
 * It reads the route files from disk and checks for required patterns.
 */

import fs from "fs"
import path from "path"

// ---------------------------------------------------------------------------
// Routes that are intentionally public (no auth required)
// ---------------------------------------------------------------------------

const PUBLIC_ROUTES = [
  "/api/health",
  "/api/plugins",
  "/api/triggers/webhook",
  "/api/version",
  "/api/auth",
  "/api/templates",
]

// Accepted auth-gate call sites. A route passes if it contains ANY of these.
const AUTH_PATTERNS = [
  "resolveAuthenticatedUserId",
  "resolveSessionUserId",
  "getSessionUserId",
  "auth()",
  "getJurisdiction", // session-derived; returns null when unauthenticated
]

// Routes gated by mechanisms other than a user session or API key.
// Each entry maps a route-path fragment to the string its gate must contain.
const SPECIAL_GATES: Record<string, string> = {
  "api/dev-prompt": 'process.env.NODE_ENV',
  "api/dev-uat-composer": 'process.env.NODE_ENV',
  "api/cron/reap-stale": "CRON_SECRET",
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function isPublicRoute(filePath: string): boolean {
  const normalized = filePath.replace(/\\/g, "/")
  return PUBLIC_ROUTES.some((pub) => normalized.includes(pub.replace("/api/", "api/")))
}

function specialGateFor(filePath: string): string | null {
  const normalized = filePath.replace(/\\/g, "/")
  for (const [fragment, gate] of Object.entries(SPECIAL_GATES)) {
    if (normalized.includes(fragment)) return gate
  }
  return null
}

function readRouteFile(filePath: string): string {
  return fs.readFileSync(filePath, "utf-8")
}

function hasAuthGate(content: string): boolean {
  return AUTH_PATTERNS.some((p) => content.includes(p))
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("Access control: all authenticated routes have auth gates", () => {
  let routeFiles: string[]

  beforeAll(async () => {
    // Discover all API route files
    const apiDir = path.join(process.cwd(), "src/app/api")
    const files: string[] = []

    // Walk the directory recursively
    function walkDir(dir: string) {
      const entries = fs.readdirSync(dir, { withFileTypes: true })
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name)
        if (entry.isDirectory()) {
          walkDir(fullPath)
        } else if (entry.name === "route.ts" || entry.name === "route.tsx") {
          files.push(fullPath)
        }
      }
    }
    walkDir(apiDir)
    routeFiles = files
  })

  it("finds at least 5 API route files (sanity check that glob is working)", () => {
    expect(routeFiles.length).toBeGreaterThanOrEqual(5)
  })

  it("every non-public route file contains an accepted auth gate", () => {
    const authRequiredRoutes = routeFiles.filter((f) => !isPublicRoute(f))

    const missingAuth: string[] = []
    for (const routeFile of authRequiredRoutes) {
      const content = readRouteFile(routeFile)
      const specialGate = specialGateFor(routeFile)
      const gated = specialGate ? content.includes(specialGate) : hasAuthGate(content)
      if (!gated) {
        missingAuth.push(routeFile)
      }
    }

    if (missingAuth.length > 0) {
      const relPaths = missingAuth.map((f) =>
        f.replace(process.cwd(), "").replace(/\\/g, "/")
      )
      throw new Error(
        `The following routes are missing auth gates (${AUTH_PATTERNS.join(", ")} or their documented special gate):\n${relPaths.join("\n")}`
      )
    }

    expect(missingAuth).toHaveLength(0)
  })

  it("SSE stream route contains an auth gate", () => {
    const streamRoute = routeFiles.find((f) =>
      f.replace(/\\/g, "/").includes("executions") &&
      f.replace(/\\/g, "/").includes("stream")
    )
    expect(streamRoute).toBeDefined()
    const content = readRouteFile(streamRoute!)
    expect(hasAuthGate(content)).toBe(true)
  })

  it("SSE stream route contains userId scoping in DB query (IDOR protection)", () => {
    const streamRoute = routeFiles.find((f) =>
      f.replace(/\\/g, "/").includes("executions") &&
      f.replace(/\\/g, "/").includes("stream")
    )
    expect(streamRoute).toBeDefined()
    const content = readRouteFile(streamRoute!)

    // Verify IDOR protection: the query must scope by userId
    // Look for userId in eq() call (Drizzle ORM pattern)
    const hasUserIdScope =
      content.includes("userId") &&
      (content.includes("eq(executionHistory.userId") ||
        content.includes("eq(executions.userId"))
    expect(hasUserIdScope).toBe(true)
  })

  it("cancel route contains an auth gate and userId scoping (IDOR protection)", () => {
    const cancelRoute = routeFiles.find((f) =>
      f.replace(/\\/g, "/").includes("cancel")
    )
    expect(cancelRoute).toBeDefined()
    const content = readRouteFile(cancelRoute!)
    expect(hasAuthGate(content)).toBe(true)
    expect(content).toContain("userId")
    // Should scope the cancel key lookup by userId
    const hasUserIdScope =
      content.includes("eq(executionHistory.userId") ||
      content.includes("eq(executions.userId")
    expect(hasUserIdScope).toBe(true)
  })

  it("triggers route contains an auth gate", () => {
    const triggersRoute = routeFiles.find((f) => {
      const norm = f.replace(/\\/g, "/")
      return norm.endsWith("api/triggers/route.ts")
    })
    expect(triggersRoute).toBeDefined()
    const content = readRouteFile(triggersRoute!)
    expect(hasAuthGate(content)).toBe(true)
  })

  it("webhook route is in public list (no auth gate required; HMAC-only)", () => {
    const webhookRoute = routeFiles.find((f) =>
      f.replace(/\\/g, "/").includes("webhook") &&
      !f.replace(/\\/g, "/").includes("triggers/route")
    )
    expect(webhookRoute).toBeDefined()
    // Webhook route should NOT have session auth (it's HMAC-only by design)
    const content = readRouteFile(webhookRoute!)
    // It should have HMAC verification instead (verifyWebhookRequest wraps the
    // timestamped + legacy HMAC schemes; verifyHmacSignature was its precursor)
    const hasHmacVerification =
      content.includes("verifyWebhookRequest") || content.includes("verifyHmacSignature")
    expect(hasHmacVerification).toBe(true)
  })
})
