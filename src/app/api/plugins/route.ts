import { NextResponse } from "next/server"
import { loadPlugins } from "@/lib/plugins/registry"

/**
 * GET /api/plugins
 *
 * Returns an array of validated plugin manifests.
 * No auth required — plugin metadata is static content, not user data.
 */
export async function GET() {
  const plugins = await loadPlugins()
  return NextResponse.json(plugins)
}
