"use server"
import { getSessionUserId } from "@/lib/auth"
import { withUserScope } from "@/lib/db/scoped"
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

  // DIAG (PHASE 1): surface the real failure the client masks as "Failed to save".
  const payloadBytes = JSON.stringify(canvas).length
  const meta = {
    workflowId,
    payloadBytes,
    nodeCount: canvas.nodes.length,
    edgeCount: canvas.edges.length,
  }

  try {
    return await withUserScope(userId, async (tx) => {
      if (workflowId) {
        await tx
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

      const [inserted] = await tx
        .insert(workflows)
        .values({ userId, name, canvas })
        .returning({ id: workflows.id })

      return inserted.id
    })
  } catch (err) {
    console.error(
      "[saveWorkflow] DB write failed",
      meta,
      err instanceof Error ? `${err.name}: ${err.message}` : String(err),
      err instanceof Error ? err.stack : undefined
    )
    throw err
  }
}

/**
 * List all workflows for the authenticated user, ordered by most recently updated.
 */
export async function getUserWorkflows(): Promise<
  { id: string; name: string; updatedAt: Date }[]
> {
  const userId = await getSessionUserId()

  return withUserScope(userId, (tx) =>
    tx
      .select({
        id: workflows.id,
        name: workflows.name,
        updatedAt: workflows.updatedAt,
      })
      .from(workflows)
      .where(eq(workflows.userId, userId))
      .orderBy(desc(workflows.updatedAt))
  )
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

  const workflow = await withUserScope(userId, async (tx) => {
    const [row] = await tx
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
    return row
  })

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

  return withUserScope(userId, async (tx) => {
    const [source] = await tx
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

    const [inserted] = await tx
      .insert(workflows)
      .values({
        userId,
        name: `${source.name} (copy)`,
        canvas: source.canvas,
      })
      .returning({ id: workflows.id })

    return inserted.id
  })
}

/**
 * Delete a workflow. Only deletes workflows owned by the authenticated user.
 */
export async function deleteWorkflow(workflowId: string): Promise<void> {
  const userId = await getSessionUserId()

  await withUserScope(userId, (tx) =>
    tx
      .delete(workflows)
      .where(
        and(
          eq(workflows.id, workflowId),
          eq(workflows.userId, userId)
        )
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

  await withUserScope(userId, (tx) =>
    tx
      .update(workflows)
      .set({ name, updatedAt: new Date() })
      .where(
        and(
          eq(workflows.id, workflowId),
          eq(workflows.userId, userId)
        )
      )
  )
}

// ---------------------------------------------------------------------------
// Export / Import (cross-deployment portability — DEPL-04)
// ---------------------------------------------------------------------------

/**
 * Export a workflow as a self-contained JSON blob.
 *
 * The export contains ONLY structural data (name, nodes, edges, viewport).
 * No user IDs, workflow IDs, API keys, or run history are included —
 * this is a locked design decision to ensure safe cross-deployment portability.
 */
export async function exportWorkflow(workflowId: string): Promise<{
  version: 1
  exportedAt: string
  workflow: { name: string; canvas: { nodes: unknown[]; edges: unknown[]; viewport?: unknown } }
}> {
  const userId = await getSessionUserId()

  const workflow = await withUserScope(userId, async (tx) => {
    const [row] = await tx
      .select({ name: workflows.name, canvas: workflows.canvas })
      .from(workflows)
      .where(and(eq(workflows.id, workflowId), eq(workflows.userId, userId)))
      .limit(1)
    return row
  })

  if (!workflow) throw new Error("Workflow not found")

  const canvas = workflow.canvas as {
    nodes: unknown[]
    edges: unknown[]
    viewport?: unknown
  } | null

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    workflow: {
      name: workflow.name,
      canvas: canvas ?? { nodes: [], edges: [] },
    },
  }
}

/**
 * Import a workflow from a previously exported JSON string.
 *
 * Validates the export format (version 1) and creates a new workflow owned by
 * the current user with "(imported)" appended to the name.
 * Returns the new workflow ID.
 */
export async function importWorkflow(exportJson: string): Promise<string> {
  const userId = await getSessionUserId()

  let parsed: unknown
  try {
    parsed = JSON.parse(exportJson)
  } catch {
    throw new Error("Invalid JSON format")
  }

  // Validate structure
  const data = parsed as {
    version?: number
    workflow?: { name?: string; canvas?: unknown }
  }
  if (data.version !== 1) throw new Error("Unsupported export version")
  if (!data.workflow?.name) throw new Error("Missing workflow name")

  const canvas = data.workflow.canvas ?? { nodes: [], edges: [] }
  const importedName = `${data.workflow.name} (imported)`

  return withUserScope(userId, async (tx) => {
    const [inserted] = await tx
      .insert(workflows)
      .values({
        userId,
        name: importedName,
        canvas: canvas as (typeof workflows.$inferInsert)["canvas"],
      })
      .returning({ id: workflows.id })

    return inserted.id
  })
}
