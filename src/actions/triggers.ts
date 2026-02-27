"use server"

/**
 * Server actions for trigger CRUD management.
 *
 * Consumed by the triggers popover UI (Plan 07) and the trigger API route.
 * All operations are scoped to the authenticated user — IDOR-protected at DB layer.
 *
 * Trigger types:
 *   - 'cron': BullMQ job scheduler via upsertCronTrigger
 *   - 'webhook': HMAC-SHA256 verified public endpoint with auto-generated secret
 *   - 'chat': Fuzzy-matched from chat messages (no extra config needed)
 */

import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { workflowTriggers, workflows } from "@/lib/db/schema"
import { eq, and } from "drizzle-orm"
import {
  upsertCronTrigger,
  removeCronTrigger,
} from "@/lib/triggers/cron"
import {
  generateWebhookSecret,
  generateWebhookUrl,
} from "@/lib/triggers/webhook"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type TriggerType = "cron" | "webhook" | "chat"

export interface TriggerRecord {
  id: string
  workflowId: string
  userId: string
  type: TriggerType
  config: Record<string, unknown>
  enabled: boolean
  createdAt: Date
  updatedAt: Date
  /** Computed — only present for webhook type */
  webhookUrl?: string
}

// ---------------------------------------------------------------------------
// Read
// ---------------------------------------------------------------------------

/**
 * Get all triggers for a workflow, scoped to the authenticated user.
 */
export async function getTriggers(
  workflowId: string
): Promise<TriggerRecord[]> {
  const session = await auth()
  if (!session?.user?.id) throw new Error("Unauthorized")

  const rows = await db.query.workflowTriggers.findMany({
    where: and(
      eq(workflowTriggers.workflowId, workflowId),
      eq(workflowTriggers.userId, session.user.id)
    ),
  })

  return rows.map((row) => ({
    id: row.id,
    workflowId: row.workflowId,
    userId: row.userId,
    type: row.type as TriggerType,
    config: row.config as Record<string, unknown>,
    enabled: row.enabled,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    ...(row.type === "webhook" && {
      webhookUrl: generateWebhookUrl(row.id),
    }),
  }))
}

// ---------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------

/**
 * Create a new trigger for a workflow.
 *
 * - webhook: auto-generates a HMAC secret and stores it in config
 * - cron: schedules the BullMQ job scheduler immediately if enabled
 * - chat: no extra lifecycle management needed
 */
export async function createTrigger(
  workflowId: string,
  type: TriggerType,
  config: Record<string, unknown>
): Promise<TriggerRecord> {
  const session = await auth()
  if (!session?.user?.id) throw new Error("Unauthorized")

  const userId = session.user.id

  // Verify workflow ownership before creating a trigger for it
  const workflow = await db.query.workflows.findFirst({
    where: and(eq(workflows.id, workflowId), eq(workflows.userId, userId)),
  })
  if (!workflow) throw new Error("Workflow not found")

  // Build the stored config based on type
  let storedConfig: Record<string, unknown> = { ...config }

  if (type === "webhook") {
    // Auto-generate HMAC secret — never expose to client after creation
    storedConfig = {
      ...storedConfig,
      webhookSecret: generateWebhookSecret(),
    }
  }

  // Insert trigger record
  const [trigger] = await db
    .insert(workflowTriggers)
    .values({
      workflowId,
      userId,
      type,
      config: storedConfig,
      enabled: true,
    })
    .returning()

  // For cron triggers, schedule the BullMQ job immediately
  if (type === "cron" && trigger.enabled) {
    const pattern = storedConfig.pattern as string
    if (pattern) {
      await upsertCronTrigger(trigger.id, pattern, workflowId, userId)
    }
  }

  return {
    id: trigger.id,
    workflowId: trigger.workflowId,
    userId: trigger.userId,
    type: trigger.type as TriggerType,
    config: trigger.config as Record<string, unknown>,
    enabled: trigger.enabled,
    createdAt: trigger.createdAt,
    updatedAt: trigger.updatedAt,
    ...(type === "webhook" && {
      webhookUrl: generateWebhookUrl(trigger.id),
    }),
  }
}

// ---------------------------------------------------------------------------
// Update
// ---------------------------------------------------------------------------

/**
 * Update a trigger's configuration.
 * Re-upserts BullMQ job scheduler if the trigger is a cron type.
 */
export async function updateTrigger(
  triggerId: string,
  config: Record<string, unknown>
): Promise<TriggerRecord> {
  const session = await auth()
  if (!session?.user?.id) throw new Error("Unauthorized")

  // Load trigger and verify ownership
  const existing = await db.query.workflowTriggers.findFirst({
    where: and(
      eq(workflowTriggers.id, triggerId),
      eq(workflowTriggers.userId, session.user.id)
    ),
  })
  if (!existing) throw new Error("Trigger not found")

  // Merge config — preserve fields not explicitly updated (e.g., webhookSecret)
  const mergedConfig = {
    ...(existing.config as Record<string, unknown>),
    ...config,
  }

  const [updated] = await db
    .update(workflowTriggers)
    .set({ config: mergedConfig, updatedAt: new Date() })
    .where(eq(workflowTriggers.id, triggerId))
    .returning()

  // Re-upsert cron scheduler with updated pattern
  if (existing.type === "cron" && updated.enabled) {
    const pattern = mergedConfig.pattern as string
    if (pattern) {
      await upsertCronTrigger(
        triggerId,
        pattern,
        existing.workflowId,
        session.user.id
      )
    }
  }

  return {
    id: updated.id,
    workflowId: updated.workflowId,
    userId: updated.userId,
    type: updated.type as TriggerType,
    config: updated.config as Record<string, unknown>,
    enabled: updated.enabled,
    createdAt: updated.createdAt,
    updatedAt: updated.updatedAt,
    ...(existing.type === "webhook" && {
      webhookUrl: generateWebhookUrl(updated.id),
    }),
  }
}

// ---------------------------------------------------------------------------
// Delete
// ---------------------------------------------------------------------------

/**
 * Delete a trigger. Removes the BullMQ job scheduler first for cron triggers.
 */
export async function deleteTrigger(triggerId: string): Promise<void> {
  const session = await auth()
  if (!session?.user?.id) throw new Error("Unauthorized")

  // Load trigger and verify ownership
  const existing = await db.query.workflowTriggers.findFirst({
    where: and(
      eq(workflowTriggers.id, triggerId),
      eq(workflowTriggers.userId, session.user.id)
    ),
  })
  if (!existing) throw new Error("Trigger not found")

  // Remove BullMQ scheduler before deleting DB record
  if (existing.type === "cron") {
    await removeCronTrigger(triggerId)
  }

  await db
    .delete(workflowTriggers)
    .where(eq(workflowTriggers.id, triggerId))
}

// ---------------------------------------------------------------------------
// Toggle enabled
// ---------------------------------------------------------------------------

/**
 * Enable or disable a trigger.
 * For cron triggers: upserts or removes the BullMQ job scheduler accordingly.
 */
export async function toggleTrigger(
  triggerId: string,
  enabled: boolean
): Promise<void> {
  const session = await auth()
  if (!session?.user?.id) throw new Error("Unauthorized")

  // Load trigger and verify ownership
  const existing = await db.query.workflowTriggers.findFirst({
    where: and(
      eq(workflowTriggers.id, triggerId),
      eq(workflowTriggers.userId, session.user.id)
    ),
  })
  if (!existing) throw new Error("Trigger not found")

  await db
    .update(workflowTriggers)
    .set({ enabled, updatedAt: new Date() })
    .where(eq(workflowTriggers.id, triggerId))

  // Sync BullMQ scheduler state with enabled flag
  if (existing.type === "cron") {
    if (enabled) {
      const config = existing.config as Record<string, unknown>
      const pattern = config.pattern as string
      if (pattern) {
        await upsertCronTrigger(
          triggerId,
          pattern,
          existing.workflowId,
          session.user.id
        )
      }
    } else {
      await removeCronTrigger(triggerId)
    }
  }
}
