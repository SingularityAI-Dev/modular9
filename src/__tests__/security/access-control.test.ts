/**
 * Access control static analysis test
 *
 * Verifies by static file analysis that every auth-required API route
 * contains an authentication gate (getSessionUserId or auth() call).
 * Also verifies that the SSE stream route has IDOR protection (userId scoping).
 *
 * This is a static analysis test — no live server or HTTP requests needed.
 * It reads the route files from disk and checks for required patterns.
 */

import fs from "fs"
import path from "path"
import { glob } from "fs/promises"

// ---------------------------------------------------------------------------
// Routes that are intentionally public (no auth required)
// ---------------------------------------------------------------------------

const PUBLIC_ROUTES = [
  "/api/health",
  "/api/plugins",
  "/api/triggers/webhook",
  "/api/version",
  "/api/auth",
]

// ---------------------------------------------------------------------------
// Helper: check if a route path is public
// ---------------------------------------------------------------------------

function isPublicRoute(filePath: string): boolean {
  // Normalize path separators and extract the API route segment
  const normalized = filePath.replace(/\\/g, "/")
  return PUBLIC_ROUTES.some((pub) => normalized.includes(pub.replace("/api/", "api/")))
}

// ---------------------------------------------------------------------------
// Helper: read file content safely
// ---------------------------------------------------------------------------

function readRouteFile(filePath: string): string {
  return fs.readFileSync(filePath, "utf-8")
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

  it("every non-public route file contains getSessionUserId or auth() call", () => {
    const authRequiredRoutes = routeFiles.filter((f) => !isPublicRoute(f))

    const missingAuth: string[] = []
    for (const routeFile of authRequiredRoutes) {
      const content = readRouteFile(routeFile)
      const hasGetSessionUserId = content.includes("getSessionUserId")
      const hasAuthCall = content.includes("auth()")
      if (!hasGetSessionUserId && !hasAuthCall) {
        missingAuth.push(routeFile)
      }
    }

    if (missingAuth.length > 0) {
      const relPaths = missingAuth.map((f) =>
        f.replace(process.cwd(), "").replace(/\\/g, "/")
      )
      throw new Error(
        `The following routes are missing auth gates (getSessionUserId or auth()):\n${relPaths.join("\n")}`
      )
    }

    expect(missingAuth).toHaveLength(0)
  })

  it("SSE stream route contains getSessionUserId (auth gate)", () => {
    const streamRoute = routeFiles.find((f) =>
      f.replace(/\\/g, "/").includes("executions") &&
      f.replace(/\\/g, "/").includes("stream")
    )
    expect(streamRoute).toBeDefined()
    const content = readRouteFile(streamRoute!)
    expect(content).toContain("getSessionUserId")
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

  it("cancel route contains userId scoping in DB query (IDOR protection)", () => {
    const cancelRoute = routeFiles.find((f) =>
      f.replace(/\\/g, "/").includes("cancel")
    )
    expect(cancelRoute).toBeDefined()
    const content = readRouteFile(cancelRoute!)
    expect(content).toContain("getSessionUserId")
    expect(content).toContain("userId")
    // Should scope the cancel key lookup by userId
    const hasUserIdScope =
      content.includes("eq(executionHistory.userId") ||
      content.includes("eq(executions.userId")
    expect(hasUserIdScope).toBe(true)
  })

  it("triggers route contains getSessionUserId (auth gate)", () => {
    const triggersRoute = routeFiles.find((f) => {
      const norm = f.replace(/\\/g, "/")
      return norm.endsWith("api/triggers/route.ts")
    })
    expect(triggersRoute).toBeDefined()
    const content = readRouteFile(triggersRoute!)
    expect(content).toContain("getSessionUserId")
  })

  it("webhook route is in public list (no auth gate required — HMAC-only)", () => {
    const webhookRoute = routeFiles.find((f) =>
      f.replace(/\\/g, "/").includes("webhook") &&
      !f.replace(/\\/g, "/").includes("triggers/route")
    )
    expect(webhookRoute).toBeDefined()
    // Webhook route should NOT have session auth (it's HMAC-only by design)
    const content = readRouteFile(webhookRoute!)
    // It should have HMAC verification instead
    expect(content).toContain("verifyHmacSignature")
  })
})
