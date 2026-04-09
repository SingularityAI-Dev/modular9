/**
 * Audit script: prints all users with a non-null defaultModel.
 *
 * Run BEFORE deploying after reverting the OUTDATED_DB_DEFAULTS migrations.
 * Previous migrations may have rewritten valid model strings — manually
 * correct any rows that look wrong via psql. Do NOT add migration code.
 *
 * Usage: npm run audit:defaults
 */

import { drizzle } from "drizzle-orm/postgres-js"
import postgres from "postgres"
import { sql } from "drizzle-orm"

async function main() {
  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) {
    console.error("DATABASE_URL is not set")
    process.exit(1)
  }

  const client = postgres(databaseUrl)
  const db = drizzle(client)

  const rows = await db.execute<{ id: string; email: string; defaultModel: string }>(
    sql`SELECT id, email, "defaultModel" FROM users WHERE "defaultModel" IS NOT NULL ORDER BY email`
  )

  if (rows.length === 0) {
    console.log("No users with a non-null defaultModel found.")
    await client.end()
    return
  }

  // Print table header
  const idW = 36
  const emailW = 40
  const modelW = 50
  console.log(
    "id".padEnd(idW) + " | " +
    "email".padEnd(emailW) + " | " +
    "defaultModel"
  )
  console.log("-".repeat(idW) + "-+-" + "-".repeat(emailW) + "-+-" + "-".repeat(modelW))

  for (const row of rows) {
    console.log(
      String(row.id).padEnd(idW) + " | " +
      String(row.email ?? "").padEnd(emailW) + " | " +
      String(row.defaultModel)
    )
  }

  console.log(`\n${rows.length} row(s) total.`)
  await client.end()
}

main().catch((err) => {
  console.error("Audit failed:", err)
  process.exit(1)
})
