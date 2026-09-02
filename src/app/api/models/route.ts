/**
 * /api/models, the authenticated tenant's live model catalog.
 *
 * One group per provider the tenant holds a usable API key for, each populated
 * from that provider's own model-list endpoint using that tenant's key. This is
 * what the model pickers read; there is no hand-maintained model array behind
 * it any more.
 *
 * Auth: getSessionUserId only (via resolveSessionUserId). An API key must not
 * be able to enumerate the owner's provider catalog, so the dual-auth helper
 * used by execution routes is deliberately NOT used here, same reasoning as
 * T-21-05 on /api/api-keys.
 *
 * Response carries no key material: only model ids and labels.
 */
import { NextResponse } from "next/server"
import { resolveSessionUserId } from "@/lib/api-key-auth"
import { getUserModelCatalog } from "@/lib/models/catalog"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET() {
  const auth = await resolveSessionUserId()
  if ("response" in auth) return auth.response

  const groups = await getUserModelCatalog(auth.userId)
  return NextResponse.json(
    { groups },
    // Per-tenant and key-dependent: never cached by a shared cache.
    { headers: { "Cache-Control": "private, no-store" } }
  )
}
