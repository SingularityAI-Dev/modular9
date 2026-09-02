/**
 * Dev-only: seed an NVIDIA NIM API key onto the GUEST user row.
 *
 * The dev Composer UAT bridge (/api/dev-uat-composer) runs server actions with
 * no session, so getSessionUserId() falls back to the guest user. /settings is
 * auth-guarded and the guest user can't log in, so there is no UI path to this
 * row — this script is the only way to give the guest user a credential.
 *
 * Usage (key is passed inline, never committed):
 *   GUEST_NVIDIA_KEY="nvapi-..." pnpm tsx --env-file=.env.local scripts/seed-guest-nvidia-key.ts
 *
 * Remove it again with:
 *   pnpm tsx --env-file=.env.local scripts/seed-guest-nvidia-key.ts --remove
 */
import postgres from "postgres"
import { encryptApiKey, maskApiKey } from "../src/lib/crypto"

const GUEST_USER_ID = "00000000-0000-0000-0000-000000000000"
const PROVIDER = "nvidia"

const DATABASE_URL = process.env.DATABASE_URL
if (!DATABASE_URL) throw new Error("DATABASE_URL is required (use --env-file=.env.local)")

async function main() {
  const sql = postgres(DATABASE_URL!, { max: 1 })
  const remove = process.argv.includes("--remove")

  // encrypted_credentials is under RLS (migration 0013). Every statement must
  // run inside a transaction that has set app.user_id, exactly as the app does
  // via withUserScope, without it the INSERT trips the WITH CHECK clause and
  // the DELETE silently matches nothing.
  const scoped = <T>(fn: (tx: postgres.TransactionSql) => Promise<T>) =>
    sql.begin(async (tx) => {
      await tx`SELECT set_config('app.user_id', ${GUEST_USER_ID}, true)`
      return fn(tx)
    })

  if (remove) {
    await scoped((tx) =>
      tx`DELETE FROM encrypted_credentials WHERE user_id = ${GUEST_USER_ID} AND provider = ${PROVIDER}`
    )
    console.log(`Removed seeded ${PROVIDER} key for guest user.`)
    await sql.end()
    return
  }

  const rawKey = process.env.GUEST_NVIDIA_KEY?.trim()
  if (!rawKey) throw new Error("GUEST_NVIDIA_KEY env var is required (or pass --remove)")

  const encryptedKey = encryptApiKey(rawKey)
  const maskedKey = maskApiKey(rawKey)

  await scoped(
    (tx) => tx`
      INSERT INTO encrypted_credentials (user_id, provider, encrypted_key, masked_key)
      VALUES (${GUEST_USER_ID}, ${PROVIDER}, ${encryptedKey}, ${maskedKey})
      ON CONFLICT (user_id, provider)
      DO UPDATE SET encrypted_key = ${encryptedKey}, masked_key = ${maskedKey}, updated_at = now()
    `
  )
  console.log(`Seeded ${PROVIDER} key for guest user (${maskedKey}).`)
  await sql.end()
}

main().catch((err) => {
  console.error("Seed failed:", err)
  process.exit(1)
})
