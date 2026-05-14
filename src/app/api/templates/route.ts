/**
 * GET /api/templates — List available workflow templates
 *
 * Returns lightweight summary (no canvas data — it's large and not useful over API).
 * No auth required — templates are static content like plugins.
 */
import { NextResponse } from "next/server"
import { getEnabledTemplates } from "@/lib/templates/server"

export const dynamic = "force-dynamic"

export async function GET() {
  const templates = getEnabledTemplates().map(
    ({ id, name, description, triggerType, pluginIds }) => ({
      id,
      name,
      description,
      triggerType,
      pluginIds,
    })
  )
  return NextResponse.json(templates)
}
