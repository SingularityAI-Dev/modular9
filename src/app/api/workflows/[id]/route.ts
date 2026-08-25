/**
 * GET /api/workflows/:id — Get single workflow
 *
 * Dual auth: Bearer token OR session. IDOR-protected.
 */
import { NextResponse } from "next/server"
import { eq, and } from "drizzle-orm"
import { resolveAuthenticatedUserId } from "@/lib/api-key-auth"
import { withUserScope } from "@/lib/db/scoped"
import { workflows } from "@/lib/db/schema"

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await resolveAuthenticatedUserId(request)
  if ('response' in auth) return auth.response
  const userId = auth.userId
  const { id } = await params

  const workflow = await withUserScope(userId, (tx) =>
    tx.query.workflows.findFirst({
      where: and(eq(workflows.id, id), eq(workflows.userId, userId)),
    })
  )

  if (!workflow) {
    return NextResponse.json({ error: "Workflow not found" }, { status: 404 })
  }

  return NextResponse.json({
    id: workflow.id,
    name: workflow.name,
    description: workflow.description,
    canvas: workflow.canvas,
    tokenCeiling: workflow.tokenCeiling,
    timeoutMinutes: workflow.timeoutMinutes,
    createdAt: workflow.createdAt,
    updatedAt: workflow.updatedAt,
  })
}
