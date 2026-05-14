import { NextResponse } from "next/server"
import { resolveApiKeyUserId } from "@/lib/api-key-auth"
import { loadEnabledPlugins } from "@/lib/plugins/registry"

/**
 * GET /api/plugins
 *
 * Returns an array of validated plugin manifests.
 * Plugin metadata is static content, not user data — so anonymous access is
 * allowed. However, if a Bearer token IS supplied we validate it: an invalid
 * Bearer is an explicit signal of a misconfigured client (e.g. an MCP tool
 * with a revoked key), so we return 401 rather than silently serving the
 * public plugin list.
 *
 * force-dynamic ensures this route executes at request time instead of being
 * pre-rendered at build time.  Without this, Next.js caches the response as a
 * static JSON file and Vercel's CDN may serve stale data after new plugins are
 * added (even across deployments).
 */
export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  // Optional auth — plugins are public but validate Bearer if present
  const authHeader = request.headers.get("Authorization")
  if (authHeader?.startsWith("Bearer ")) {
    const userId = await resolveApiKeyUserId(request)
    if (!userId) {
      return NextResponse.json({ error: "Invalid API key" }, { status: 401 })
    }
  }

  const plugins = await loadEnabledPlugins()
  return NextResponse.json(plugins)
}
