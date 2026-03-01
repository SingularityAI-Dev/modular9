"use server"

import { db } from "@/lib/db"
import { users } from "@/lib/db/schema"
import { count, eq } from "drizzle-orm"
import { hash } from "bcrypt"

/**
 * Check whether the first-run admin account has been created.
 * Returns true if at least one user exists in the database.
 */
export async function isSetupComplete(): Promise<boolean> {
  const [result] = await db.select({ count: count() }).from(users)
  return (result?.count ?? 0) > 0
}

/**
 * Create the initial admin account during first-run setup.
 * Rejects if an account already exists (idempotency guard).
 */
export async function createAdminAccount(data: {
  name: string
  email: string
  password: string
}): Promise<{ success: boolean; error?: string }> {
  // Basic email validation
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (!emailRegex.test(data.email)) {
    return { success: false, error: "Invalid email address" }
  }

  // Password length validation
  if (data.password.length < 8) {
    return { success: false, error: "Password must be at least 8 characters" }
  }

  try {
    // Guard: if any user already exists, setup is complete
    const [result] = await db.select({ count: count() }).from(users)
    if ((result?.count ?? 0) > 0) {
      return { success: false, error: "Setup already complete" }
    }

    const hashedPassword = await hash(data.password, 12)

    await db.insert(users).values({
      name: data.name,
      email: data.email,
      password: hashedPassword,
      emailVerified: new Date(), // Admin is auto-verified
    })

    return { success: true }
  } catch (err: unknown) {
    // Unique constraint violation (email already exists)
    if (
      err instanceof Error &&
      (err.message.includes("unique") || err.message.includes("duplicate"))
    ) {
      return { success: false, error: "An account with that email already exists" }
    }
    console.error("[setup] createAdminAccount error:", err)
    return { success: false, error: "Failed to create account. Please try again." }
  }
}

/**
 * Fetch health status from the /api/health endpoint.
 * Returns simplified booleans for database, redis, and worker status.
 * On fetch error, returns all false.
 */
export async function getHealthStatus(): Promise<{
  db: boolean
  redis: boolean
  worker: boolean
}> {
  try {
    const base = process.env.NEXTAUTH_URL ?? "http://localhost:3000"
    const res = await fetch(new URL("/api/health", base), {
      cache: "no-store",
    })
    if (!res.ok) return { db: false, redis: false, worker: false }
    const json = (await res.json()) as {
      db?: boolean
      redis?: boolean
      worker?: boolean
    }
    return {
      db: json.db === true,
      redis: json.redis === true,
      worker: json.worker === true,
    }
  } catch {
    return { db: false, redis: false, worker: false }
  }
}
