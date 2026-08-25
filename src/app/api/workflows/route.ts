/**
 * GET /api/workflows — List user's workflows
 * POST /api/workflows — Create workflow from template
 *
 * Dual auth: Bearer token (API key) OR NextAuth session.
 * IDOR-protected: all queries scoped to resolved userId.
 */
import { NextResponse } from "next/server"
import { z } from "zod"
import { eq } from "drizzle-orm"
import { resolveAuthenticatedUserId } from "@/lib/api-key-auth"
import { withUserScope } from "@/lib/db/scoped"
import { workflows } from "@/lib/db/schema"
import { getEnabledTemplates } from "@/lib/templates/server"

export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  const auth = await resolveAuthenticatedUserId(request)
  if ('response' in auth) return auth.response
  const userId = auth.userId
  const rows = await withUserScope(userId, (tx) =>
    tx
      .select({
        id: workflows.id,
        name: workflows.name,
        description: workflows.description,
        updatedAt: workflows.updatedAt,
        createdAt: workflows.createdAt,
      })
      .from(workflows)
      .where(eq(workflows.userId, userId))
  )
  return NextResponse.json(rows)
}

const createFromTemplateSchema = z.object({
  templateId: z.string().min(1),
  name: z.string().min(1).max(200).optional(),
})

export async function POST(request: Request) {
  const auth = await resolveAuthenticatedUserId(request)
  if ('response' in auth) return auth.response
  const userId = auth.userId

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  const parsed = createFromTemplateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation error", issues: parsed.error.issues },
      { status: 400 }
    )
  }

  const template = getEnabledTemplates().find((t) => t.id === parsed.data.templateId)
  if (!template) {
    return NextResponse.json({ error: "Template not found" }, { status: 404 })
  }

  const [created] = await withUserScope(userId, (tx) =>
    tx
      .insert(workflows)
      .values({
        userId,
        name: parsed.data.name ?? template.name,
        description: template.description,
        canvas: template.canvas,
      })
      .returning({
        id: workflows.id,
        name: workflows.name,
        description: workflows.description,
        createdAt: workflows.createdAt,
      })
  )

  return NextResponse.json(created, { status: 201 })
}
