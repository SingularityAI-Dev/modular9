/**
 * Credential-aware utility-model resolution (DB half).
 *
 * Lives in its own module, NOT in actions/agent.ts (a server-action module),
 * because the execution worker imports it. Only reads the provider column,
 * no key decryption is needed for model selection. The pure selection half
 * (pickUtilityModel) lives in default-model.ts so it is testable without a
 * database.
 */

import { db } from "@/lib/db"
import { encryptedCredentials } from "@/lib/db/schema"
import { eq } from "drizzle-orm"
import { pickUtilityModel } from "@/lib/execution/default-model"

export async function resolveUtilityModel(userId: string): Promise<string> {
  const credentials = await db
    .select({ provider: encryptedCredentials.provider })
    .from(encryptedCredentials)
    .where(eq(encryptedCredentials.userId, userId))
  return pickUtilityModel(new Set(credentials.map((c) => c.provider)))
}
