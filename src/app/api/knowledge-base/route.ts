/**
 * Knowledge Base CRUD API
 *
 * GET  /api/knowledge-base         — List user's knowledge bases
 * POST /api/knowledge-base         — Create a new knowledge base
 */

import { NextResponse } from "next/server"
import { eq } from "drizzle-orm"
import { db } from "@/lib/db"
import { knowledgeBases } from "@/lib/db/schema"
import { resolveSessionUserId } from "@/lib/api-key-auth"

export async function GET() {
  const auth = await resolveSessionUserId()
  if ('response' in auth) return auth.response
  const { userId } = auth
  try {

    const bases = await db
      .select()
      .from(knowledgeBases)
      .where(eq(knowledgeBases.userId, userId))
      .orderBy(knowledgeBases.createdAt)

    return NextResponse.json({ bases })
  } catch (err: any) {
    console.error("[api/knowledge-base] GET error:", err)
    return NextResponse.json(
      { error: err?.message ?? "Failed to list knowledge bases" },
      { status: 500 },
    )
  }
}

export async function POST(request: Request) {
  const authPost = await resolveSessionUserId()
  if ('response' in authPost) return authPost.response
  const { userId } = authPost
  try {
    const { name, description, workflowId } = await request.json()

    if (!name || typeof name !== "string") {
      return NextResponse.json({ error: "Name is required" }, { status: 400 })
    }

    const [created] = await db
      .insert(knowledgeBases)
      .values({
        userId,
        name: name.trim(),
        description: description?.trim() ?? "",
        workflowId: workflowId ?? null,
      })
      .returning()

    return NextResponse.json({ knowledgeBase: created }, { status: 201 })
  } catch (err: any) {
    console.error("[api/knowledge-base] POST error:", err)
    return NextResponse.json(
      { error: err?.message ?? "Failed to create knowledge base" },
      { status: 500 },
    )
  }
}
