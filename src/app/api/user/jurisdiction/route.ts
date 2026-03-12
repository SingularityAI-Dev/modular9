/**
 * GET /api/user/jurisdiction — Returns the current user's jurisdiction.
 *
 * Lightweight endpoint consumed by client-side canvas components
 * (specialist nodes) that need jurisdiction for custom skill filtering.
 */

import { NextResponse } from "next/server"
import { getJurisdiction } from "@/actions/credentials"

export async function GET() {
  const jurisdiction = await getJurisdiction().catch(() => null)
  return NextResponse.json({ jurisdiction })
}
