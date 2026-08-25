/**
 * Row-Level Security session scoping.
 *
 * Wraps a block of queries in a transaction and sets the Postgres session
 * variable `app.user_id`, which the RLS policies in
 * drizzle/migrations/0013_row_level_security.sql read via
 * current_setting('app.user_id', true). This is a database-level backstop
 * on top of existing application-level userId filters — callers should keep
 * their existing `eq(table.userId, userId)` filters, not remove them.
 *
 * Uses set_config() (a normal parameterized function call) rather than a
 * raw `SET LOCAL app.user_id = ...` string, so the userId value goes through
 * drizzle's parameterized sql`` tag instead of being string-interpolated.
 */
import { sql } from "drizzle-orm"
import { db } from "./index"

export async function withUserScope<T>(
  userId: string,
  fn: (tx: Parameters<Parameters<typeof db.transaction>[0]>[0]) => Promise<T>
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('app.user_id', ${userId}, true)`)
    return fn(tx)
  })
}
