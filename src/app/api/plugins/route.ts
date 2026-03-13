import { NextResponse } from "next/server"
import { loadPlugins } from "@/lib/plugins/registry"

/**
 * GET /api/plugins
 *
 * Returns an array of validated plugin manifests.
 * No auth required — plugin metadata is static content, not user data.
 *
 * force-dynamic ensures this route executes at request time instead of being
 * pre-rendered at build time.  Without this, Next.js caches the response as a
 * static JSON file and Vercel's CDN may serve stale data after new plugins are
 * added (even across deployments).
 */
export const dynamic = "force-dynamic"

export async function GET() {
  const plugins = await loadPlugins()
  return NextResponse.json(plugins)
}
