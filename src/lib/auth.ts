import NextAuth from "next-auth"
import Credentials from "next-auth/providers/credentials"
import Google from "next-auth/providers/google"
import GitHub from "next-auth/providers/github"
import { DrizzleAdapter } from "@auth/drizzle-adapter"
import { db } from "@/lib/db"
import { users, accounts, sessions, verificationTokens } from "@/lib/db/schema"
import { eq } from "drizzle-orm"
import bcrypt from "bcrypt"
import { z } from "zod"
import { authConfig } from "./auth.config"

async function getUserByEmail(email: string) {
  const result = await db.select().from(users).where(eq(users.email, email)).limit(1)
  return result[0] ?? null
}

/** Deterministic guest user ID — used when auth is bypassed for local demo access only */
export const GUEST_USER_ID = "00000000-0000-0000-0000-000000000000"

/**
 * Thrown by getSessionUserId() in production when no authenticated session exists.
 * Callers MUST catch this and return HTTP 401 — never let it propagate as a 500
 * (would mask the auth failure) and never insert rows under the caught state
 * (would leak the sentinel userId per OPS-03).
 */
export class UnauthenticatedError extends Error {
  constructor(message = "No authenticated session") {
    super(message)
    this.name = "UnauthenticatedError"
  }
}

/**
 * Production-only guard: reject the sentinel userId at insert time.
 * In dev this is a no-op so local demo flows continue to work (D-07).
 * In production this fails closed — caller MUST handle the throw.
 */
export function assertNonSentinelUserId(userId: string): void {
  if (process.env.NODE_ENV === "production" && userId === GUEST_USER_ID) {
    throw new UnauthenticatedError(
      "Refusing to write row with sentinel userId in production (OPS-03)"
    )
  }
}

/**
 * Get the session user ID.
 *
 * Production (D-07): throws UnauthenticatedError if no session — callers MUST
 * convert to HTTP 401. Never falls back to GUEST_USER_ID.
 *
 * Non-production: falls back to GUEST_USER_ID for local demo access, ensuring
 * the guest user row exists (FK requirement on workflows/credentials).
 */
let guestEnsured = false
// Maps a JWT session user id to the user id that actually exists in THIS
// database. Usually identity; differs only in dev when the local DB minted a
// different uuid for the same person (see resolveDevUserId).
const resolvedSessionUsers = new Map<string, string>()

/** Test seam: clears the dev session-user reconciliation cache. */
export function __resetDevUserCache(): void {
  resolvedSessionUsers.clear()
  guestEnsured = false
}

/**
 * Dev-only reconciliation between a JWT-carried user id and the local database.
 *
 * A session JWT minted against the cloud (Neon) database carries a user id that
 * the local Postgres has never seen, so every FK to users.id fails. The previous
 * fix inserted the JWT id with `onConflictDoNothing()` and NO conflict target,
 * which Postgres applies to *any* unique violation: when the local DB already
 * held the same email under a different uuid, the insert was silently swallowed,
 * no row for the JWT id was ever created, and the caller still got a dangling id.
 *
 * Order matters: look up by id first (the common case), then by email (the same
 * human under a locally-minted uuid, return THAT id so existing local workflows
 * and credentials stay reachable), and only insert when neither exists.
 *
 * Never runs in production: there the DrizzleAdapter creates the row in the same
 * database that issued the JWT, so id and row always agree.
 */
export async function resolveDevUserId(
  userId: string,
  email: string | null | undefined,
  name: string | null | undefined,
  image: string | null | undefined
): Promise<string> {
  const [byId] = await db.select({ id: users.id }).from(users).where(eq(users.id, userId)).limit(1)
  if (byId) return byId.id

  if (email) {
    const [byEmail] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1)
    if (byEmail) return byEmail.id
  }

  const [inserted] = await db
    .insert(users)
    .values({
      id: userId,
      email: email ?? `${userId}@synced.local`,
      name: name ?? null,
      image: image ?? null,
    })
    .onConflictDoNothing({ target: users.id })
    .returning({ id: users.id })

  return inserted?.id ?? userId
}

export async function getSessionUserId(): Promise<string> {
  const session = await auth()

  if (session?.user?.id) {
    const userId = session.user.id

    if (process.env.NODE_ENV === "production") return userId

    const cached = resolvedSessionUsers.get(userId)
    if (cached) return cached

    const resolved = await resolveDevUserId(
      userId,
      session.user.email,
      session.user.name,
      session.user.image
    )
    resolvedSessionUsers.set(userId, resolved)
    return resolved
  }

  if (process.env.NODE_ENV === "production") {
    throw new UnauthenticatedError()
  }

  // Non-production guest fallback — ensure guest user row exists (once per process lifetime)
  if (!guestEnsured) {
    await db
      .insert(users)
      .values({
        id: GUEST_USER_ID,
        email: "guest@modular9.local",
        name: "Guest",
      })
      .onConflictDoNothing()
    guestEnsured = true
  }

  return GUEST_USER_ID
}

export const { auth, handlers, signIn, signOut } = NextAuth({
  ...authConfig,
  adapter: DrizzleAdapter(db, {
    usersTable: users,
    accountsTable: accounts,
    sessionsTable: sessions,
    verificationTokensTable: verificationTokens,
  }),
  session: { strategy: "jwt" },
  providers: [
    Google({ allowDangerousEmailAccountLinking: true }),
    GitHub({ allowDangerousEmailAccountLinking: true }),
    Credentials({
      async authorize(credentials) {
        const parsed = z
          .object({
            email: z.string().email(),
            password: z.string().min(8),
          })
          .safeParse(credentials)
        if (!parsed.success) return null

        const user = await getUserByEmail(parsed.data.email)
        if (!user || !user.password) return null
        // Block unverified accounts — credentials users must verify email
        if (!user.emailVerified) return null

        const match = await bcrypt.compare(parsed.data.password, user.password)
        if (!match) return null

        return { id: user.id, email: user.email, name: user.name, image: user.image }
      },
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id
      }
      return token
    },
    async session({ session, token }) {
      if (token.id && session.user) {
        session.user.id = token.id as string
      }
      return session
    },
  },
})
