/**
 * Credential-aware utility-model resolution (DB half).
 *
 * Lives in its own module, NOT in actions/agent.ts (a server-action module),
 * because the execution worker imports it. Only reads the provider column,
 * no key decryption is needed for model selection. The pure selection half
 * (pickUtilityModel) lives in default-model.ts so it is testable without a
 * database.
 */

import { pickUtilityModelChainFromCatalog, DEFAULT_SUMMARIZER_MODEL } from "@/lib/execution/default-model"
import { getUserModelCatalog } from "@/lib/models/catalog"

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
    const groups = await getUserModelCatalog(userId)
    const chain = pickUtilityModelChainFromCatalog(groups)
    // Empty chain = no reachable provider; the DEFAULT keeps the old no-keys
    // behaviour (callLLM surfaces MissingCredentialError) instead of throwing.
    return chain.length > 0 ? chain : [DEFAULT_SUMMARIZER_MODEL]
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.error("[model-resolver] catalog lookup failed, using default:", message)
    return [DEFAULT_SUMMARIZER_MODEL]
  }
}

/**
 * Back-compatible single-model resolver: the head of the fallback chain. Kept
 * for any caller that wants one model; new call sites should prefer the chain.
 */
export async function resolveUtilityModel(userId: string): Promise<string> {
  return (await resolveUtilityModelChain(userId))[0]!
}
