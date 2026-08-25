/**
 * Credential-aware utility-model resolution (DB half).
 *
 * Lives in its own module, NOT in actions/agent.ts (a server-action module),
 * because the execution worker imports it. Only reads the provider column,
 * no key decryption is needed for model selection. The pure selection half
 * (pickUtilityModel) lives in default-model.ts so it is testable without a
 * database.
 */

import { withUserScope } from "@/lib/db/scoped"
import { encryptedCredentials } from "@/lib/db/schema"
import { eq } from "drizzle-orm"
import { pickUtilityModelChain } from "@/lib/execution/default-model"

/**
 * NEVER-THROW CONTRACT: callers sit in post-complete worker paths (summary
 * generation after updateRunComplete) where a throw would propagate to the
 * worker's top-level catch and flip an already-completed run's status to
 * "error". Degraded model selection beats propagation: on any lookup failure
 * we log one line and fall back to the no-keys default (same model a user
 * with no BYOK keys gets).
 */
export async function resolveUtilityModelChain(userId: string): Promise<string[]> {
  try {
    const credentials = await withUserScope(userId, (tx) =>
      tx
        .select({ provider: encryptedCredentials.provider })
        .from(encryptedCredentials)
        .where(eq(encryptedCredentials.userId, userId))
    )
    return pickUtilityModelChain(new Set(credentials.map((c) => c.provider)))
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.error("[model-resolver] credential lookup failed, using default:", message)
    return pickUtilityModelChain(new Set())
  }
}

/**
 * Back-compatible single-model resolver: the head of the fallback chain. Kept
 * for any caller that wants one model; new call sites should prefer the chain.
 */
export async function resolveUtilityModel(userId: string): Promise<string> {
  return (await resolveUtilityModelChain(userId))[0]!
}
