/**
 * Single enqueue path for workflow runs: inline via after() when
 * FORCE_INLINE_EXECUTION is set (local dev without a worker), BullMQ queue
 * otherwise (the Render-hosted worker is the canonical path everywhere).
 * Was duplicated across /api/executions, its retry route, and the webhook
 * trigger route.
 *
 * Inline mode's send() is a no-op by design: events go via Redis pub/sub,
 * which the SSE stream route forwards to the client.
 */

import { after } from "next/server"
import type { ExecutionJobData } from "@/types/execution"

export async function enqueueExecutionRun(jobData: ExecutionJobData): Promise<void> {
  if (process.env.FORCE_INLINE_EXECUTION) {
    after(async () => {
      const { executeInline } = await import("@/lib/execution/inline-executor")
      await executeInline({ jobData, send: () => {} })
    })
  } else {
    const { getExecutionQueue } = await import("@/lib/execution/queue")
    await getExecutionQueue().add("workflow-execution", jobData)
  }
}
