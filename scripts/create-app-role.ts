/**
 * Bootstraps (or refreshes) the low-privilege Postgres role the app runtime
 * connects as — RLS Phase 1 requires it, since the owner/superuser role that
 * runs migrations always bypasses Row-Level Security, FORCE included.
 *
 * Idempotent: safe to re-run. Connects with MIGRATE_DATABASE_URL (the owner
 * role — CREATE ROLE and ALTER DEFAULT PRIVILEGES both need that), creates
 * APP_DB_ROLE (default modular9_app) if missing or refreshes its password if
 * it already exists, then grants CRUD on every current and future table in
 * the public schema.
 */
import postgres from "postgres"

const MIGRATE_DATABASE_URL = process.env.MIGRATE_DATABASE_URL ?? process.env.DATABASE_URL
const APP_ROLE = process.env.APP_DB_ROLE ?? "modular9_app"
const APP_PASSWORD = process.env.APP_DB_PASSWORD

if (!MIGRATE_DATABASE_URL) {
  throw new Error(
    "MIGRATE_DATABASE_URL (or DATABASE_URL) is required — must be the owner/superuser connection string"
  )
}
if (!APP_PASSWORD) {
  throw new Error("APP_DB_PASSWORD is required — set a password for the low-privilege app role")
}

function escapeLiteral(value: string): string {
  return value.replace(/'/g, "''")
}

async function main() {
  const sql = postgres(MIGRATE_DATABASE_URL!, { max: 1 })
  const password = escapeLiteral(APP_PASSWORD!)

  const [{ exists }] = await sql<{ exists: boolean }[]>`
    SELECT EXISTS (SELECT FROM pg_roles WHERE rolname = ${APP_ROLE}) AS exists
  `

  if (!exists) {
    await sql.unsafe(
      `CREATE ROLE "${APP_ROLE}" WITH LOGIN PASSWORD '${password}' NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE`
    )
    console.log(`Created role ${APP_ROLE}`)
  } else {
    await sql.unsafe(
      `ALTER ROLE "${APP_ROLE}" WITH LOGIN PASSWORD '${password}' NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE`
    )
    console.log(`Role ${APP_ROLE} already exists — refreshed password/attributes`)
  }

  await sql.unsafe(`GRANT USAGE ON SCHEMA public TO "${APP_ROLE}"`)
  await sql.unsafe(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO "${APP_ROLE}"`)
  await sql.unsafe(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO "${APP_ROLE}"`)
  await sql.unsafe(
    `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO "${APP_ROLE}"`
  )
  await sql.unsafe(`ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO "${APP_ROLE}"`)

  console.log(`Granted current + future table/sequence privileges to ${APP_ROLE}`)
  await sql.end()
}

main().catch((err) => {
  console.error("create-app-role failed:", err)
  process.exit(1)
})
