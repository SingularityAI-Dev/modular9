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

/** Deterministic guest user ID — used when auth is bypassed for demo access */
export const GUEST_USER_ID = "00000000-0000-0000-0000-000000000000"

/**
 * Get the session user ID, falling back to GUEST_USER_ID when no session exists.
 * Use this instead of `auth()` + manual null check in server actions and API routes.
 *
 * When falling back to guest, ensures the guest user row exists in the DB
 * (required by foreign key constraints on workflows, credentials, etc.).
 */
let guestEnsured = false
export async function getSessionUserId(): Promise<string> {
  const session = await auth()
  if (session?.user?.id) return session.user.id

  // Ensure guest user row exists (once per process lifetime)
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
    Google,
    GitHub,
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
