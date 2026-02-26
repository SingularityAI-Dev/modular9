"use server"
import { db } from "@/lib/db"
import { users, verificationTokens } from "@/lib/db/schema"
import { eq, and, gt } from "drizzle-orm"
import { randomBytes } from "crypto"
import bcrypt from "bcrypt"
import { sendVerificationEmail } from "@/lib/email"
import { z } from "zod"

const registerSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
})

export async function registerUser(formData: FormData) {
  const raw = {
    email: formData.get("email") as string,
    password: formData.get("password") as string,
  }

  const parsed = registerSchema.safeParse(raw)
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message }
  }

  const { email, password } = parsed.data

  // Check if user already exists
  const existing = await db.select({ id: users.id })
    .from(users).where(eq(users.email, email)).limit(1)

  // Return generic message regardless — never reveal if email exists
  if (existing.length > 0) {
    return { success: "If this email is new, you'll receive a verification link shortly." }
  }

  const hashedPassword = await bcrypt.hash(password, 12)

  await db.insert(users).values({
    email,
    password: hashedPassword,
    emailVerified: null,
  })

  // Generate 24-hour token
  const token = randomBytes(32).toString("hex")
  const expires = new Date(Date.now() + 24 * 60 * 60 * 1000)

  await db.insert(verificationTokens).values({
    identifier: email,
    token,
    expires,
  })

  await sendVerificationEmail(email, token)

  return { success: "Check your email for a verification link." }
}

export async function verifyEmail(token: string) {
  if (!token) return { error: "Invalid verification link." }

  const now = new Date()
  const record = await db.select()
    .from(verificationTokens)
    .where(and(
      eq(verificationTokens.token, token),
      gt(verificationTokens.expires, now),
    ))
    .limit(1)

  if (!record[0]) {
    return { error: "Verification link is invalid or has expired." }
  }

  const { identifier: email } = record[0]

  // Mark email as verified
  await db.update(users)
    .set({ emailVerified: now })
    .where(eq(users.email, email))

  // Delete used token
  await db.delete(verificationTokens)
    .where(eq(verificationTokens.token, token))

  return { success: "Email verified. You can now sign in." }
}
