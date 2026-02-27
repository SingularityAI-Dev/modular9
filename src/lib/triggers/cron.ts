/**
 * Cron trigger backend — schedules workflow executions via BullMQ job schedulers.
 *
 * Uses upsertJobScheduler (BullMQ v5.16+) with a stable triggerId as the scheduler key.
 * This makes the operation fully idempotent — calling upsertCronTrigger with the same
 * triggerId updates the schedule without creating duplicate jobs.
 *
 * SERVER-SIDE ONLY — never import from client components.
 */

import { executionQueue } from "@/lib/execution/queue"

// ---------------------------------------------------------------------------
// CRON_PRESETS — exported for triggers popover UI (Plan 07)
// ---------------------------------------------------------------------------

export const CRON_PRESETS = [
  { label: "Every hour", pattern: "0 * * * *" },
  { label: "Daily at 9am", pattern: "0 9 * * *" },
  { label: "Weekly on Monday", pattern: "0 9 * * 1" },
  { label: "Every 15 minutes", pattern: "*/15 * * * *" },
  { label: "Twice daily (9am, 5pm)", pattern: "0 9,17 * * *" },
] as const

// ---------------------------------------------------------------------------
// Scheduler management
// ---------------------------------------------------------------------------

/**
 * Upsert a cron-based job scheduler.
 *
 * Uses triggerId as the stable scheduler key — idempotent: calling this again
 * with the same triggerId updates the schedule without creating a duplicate.
 *
 * The job data does NOT include nodes/edges — the worker loads the full workflow
 * from DB at execution time to ensure it runs the latest saved canvas.
 */
export async function upsertCronTrigger(
  triggerId: string,
  cronPattern: string,
  workflowId: string,
  userId: string
): Promise<void> {
  await executionQueue.upsertJobScheduler(
    triggerId, // stable ID — idempotent upsert
    { pattern: cronPattern },
    {
      name: "workflow-execution",
      data: {
        workflowId,
        userId,
        source: "cron" as const,
        // tokenCeiling and timeoutMinutes loaded from workflow at execution time
        // Placeholder values — worker overwrites from DB
        runId: "", // populated by worker after DB insert
        tokenCeiling: 100000,
        timeoutMinutes: 5,
        nodes: [],
        edges: [],
        payload: { triggerId },
      },
    }
  )
}

/**
 * Remove a cron job scheduler by its trigger ID.
 * Safe to call even if the scheduler doesn't exist — BullMQ handles gracefully.
 */
export async function removeCronTrigger(triggerId: string): Promise<void> {
  await executionQueue.removeJobScheduler(triggerId)
}
