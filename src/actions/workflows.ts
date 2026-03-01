"use server"
import { getSessionUserId } from "@/lib/auth"
import { db } from "@/lib/db"
import { workflows } from "@/lib/db/schema"
import { eq, and, desc } from "drizzle-orm"

/**
 * Save a workflow — creates new if workflowId is null, updates existing otherwise.
 * Returns the workflow ID (new or existing).
 */
export async function saveWorkflow(
  workflowId: string | null,
  name: string,
  canvas: { nodes: unknown[]; edges: unknown[] }
): Promise<string> {
  const userId = await getSessionUserId()

  if (workflowId) {
    await db
      .update(workflows)
      .set({ name, canvas, updatedAt: new Date() })
      .where(
        and(
          eq(workflows.id, workflowId),
          eq(workflows.userId, userId)
        )
      )
    return workflowId
  }

  const [inserted] = await db
    .insert(workflows)
    .values({ userId, name, canvas })
    .returning({ id: workflows.id })

  return inserted.id
}

/**
 * List all workflows for the authenticated user, ordered by most recently updated.
 */
export async function getUserWorkflows(): Promise<
  { id: string; name: string; updatedAt: Date }[]
> {
  const userId = await getSessionUserId()

  return db
    .select({
      id: workflows.id,
      name: workflows.name,
      updatedAt: workflows.updatedAt,
    })
    .from(workflows)
    .where(eq(workflows.userId, userId))
    .orderBy(desc(workflows.updatedAt))
}

/**
 * Load a single workflow by ID. Only returns workflows owned by the authenticated user.
 * Throws if workflow is not found.
 */
export async function loadWorkflow(workflowId: string): Promise<{
  id: string
  name: string
  canvas: { nodes: unknown[]; edges: unknown[] } | null
}> {
  const userId = await getSessionUserId()

  const [workflow] = await db
    .select({
      id: workflows.id,
      name: workflows.name,
      canvas: workflows.canvas,
    })
    .from(workflows)
    .where(
      and(
        eq(workflows.id, workflowId),
        eq(workflows.userId, userId)
      )
    )
    .limit(1)

  if (!workflow) throw new Error("Workflow not found")

  return workflow as {
    id: string
    name: string
    canvas: { nodes: unknown[]; edges: unknown[] } | null
  }
}

/**
 * Duplicate a workflow. Creates a copy with '(copy)' appended to the name.
 * Returns the new workflow ID.
 */
export async function duplicateWorkflow(workflowId: string): Promise<string> {
  const userId = await getSessionUserId()

  const [source] = await db
    .select({
      id: workflows.id,
      name: workflows.name,
      canvas: workflows.canvas,
    })
    .from(workflows)
    .where(
      and(
        eq(workflows.id, workflowId),
        eq(workflows.userId, userId)
      )
    )
    .limit(1)

  if (!source) throw new Error("Workflow not found")

  const [inserted] = await db
    .insert(workflows)
    .values({
      userId,
      name: `${source.name} (copy)`,
      canvas: source.canvas,
    })
    .returning({ id: workflows.id })

  return inserted.id
}

/**
 * Delete a workflow. Only deletes workflows owned by the authenticated user.
 */
export async function deleteWorkflow(workflowId: string): Promise<void> {
  const userId = await getSessionUserId()

  await db
    .delete(workflows)
    .where(
      and(
        eq(workflows.id, workflowId),
        eq(workflows.userId, userId)
      )
    )
}

/**
 * Rename a workflow. Only renames workflows owned by the authenticated user.
 */
export async function renameWorkflow(
  workflowId: string,
  name: string
): Promise<void> {
  const userId = await getSessionUserId()

  await db
    .update(workflows)
    .set({ name, updatedAt: new Date() })
    .where(
      and(
        eq(workflows.id, workflowId),
        eq(workflows.userId, userId)
      )
    )
}
