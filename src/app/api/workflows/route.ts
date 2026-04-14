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
import { resolveApiKeyUserId } from "@/lib/api-key-auth"
import { getSessionUserId } from "@/lib/auth"
import { db } from "@/lib/db"
import { workflows } from "@/lib/db/schema"
import { WORKFLOW_TEMPLATES } from "@/lib/templates"

export const dynamic = "force-dynamic"

async function resolveUserId(request: Request): Promise<string> {
  return (await resolveApiKeyUserId(request)) ?? (await getSessionUserId())
}

export async function GET(request: Request) {
  const userId = await resolveUserId(request)
  const rows = await db
    .select({
      id: workflows.id,
      name: workflows.name,
      description: workflows.description,
      updatedAt: workflows.updatedAt,
      createdAt: workflows.createdAt,
    })
    .from(workflows)
    .where(eq(workflows.userId, userId))
  return NextResponse.json(rows)
}

const createFromTemplateSchema = z.object({
  templateId: z.string().min(1),
  name: z.string().min(1).max(200).optional(),
})

export async function POST(request: Request) {
  const userId = await resolveUserId(request)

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

  const template = WORKFLOW_TEMPLATES.find((t) => t.id === parsed.data.templateId)
  if (!template) {
    return NextResponse.json({ error: "Template not found" }, { status: 404 })
  }

  const [created] = await db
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

  return NextResponse.json(created, { status: 201 })
}
