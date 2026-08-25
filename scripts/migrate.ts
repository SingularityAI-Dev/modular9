import { drizzle } from "drizzle-orm/postgres-js"
import { migrate } from "drizzle-orm/postgres-js/migrator"
import postgres from "postgres"

// Migrations need schema-altering privileges (ALTER TABLE, CREATE POLICY, ...).
// Once RLS Phase 1 is in place, DATABASE_URL is the low-privilege app runtime
// role — MIGRATE_DATABASE_URL (the owner/superuser role) takes precedence here
// so migrations keep working after the app role switch.
const DATABASE_URL = process.env.MIGRATE_DATABASE_URL ?? process.env.DATABASE_URL
if (!DATABASE_URL) throw new Error("MIGRATE_DATABASE_URL (or DATABASE_URL) environment variable is required")

async function main() {
  const sql = postgres(DATABASE_URL!, { max: 1 })
  const db = drizzle(sql)

  console.log("Running migrations...")
  await migrate(db, { migrationsFolder: "./drizzle/migrations" })
  console.log("Migrations complete.")
  await sql.end()
}

main().catch((err) => {
  console.error("Migration failed:", err)
  process.exit(1)
})
