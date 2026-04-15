/**
 * OPS-03: Session fail-closed unit tests
 *
 * Verifies that getSessionUserId() in src/lib/auth.ts:
 *   - Throws UnauthenticatedError when NODE_ENV === "production" and no session
 *   - Returns GUEST_USER_ID in dev/test when no session (preserves local demo flow)
 *   - Returns session.user.id when a session exists (regardless of NODE_ENV)
 *
 * Also verifies that assertNonSentinelUserId() fails closed in prod when handed
 * the sentinel userId, and is a no-op otherwise.
 *
 * Module-load side effects (NextAuth factory, DrizzleAdapter, db client) are
 * mocked before the module under test is imported.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"

// ---------------------------------------------------------------------------
// Module-load mocks — must be declared before importing @/lib/auth
// ---------------------------------------------------------------------------

// Use vi.hoisted so authMock is initialized before vi.mock factories run
// (vi.mock calls are hoisted to the top of the file by the vitest transformer).
const { authMock } = vi.hoisted(() => ({
  authMock: vi.fn(async () => null as { user?: { id?: string } } | null),
}))

vi.mock("next-auth", () => ({
  default: () => ({
    auth: authMock,
    handlers: {},
    signIn: vi.fn(),
    signOut: vi.fn(),
  }),
}))

vi.mock("next-auth/providers/credentials", () => ({
  default: vi.fn(() => ({})),
}))

vi.mock("next-auth/providers/google", () => ({
  default: vi.fn(() => ({})),
}))

vi.mock("next-auth/providers/github", () => ({
  default: vi.fn(() => ({})),
}))

vi.mock("@auth/drizzle-adapter", () => ({
  DrizzleAdapter: vi.fn(() => ({})),
}))

vi.mock("@/lib/db", () => ({
  db: {
    insert: vi.fn(() => ({
      values: vi.fn(() => ({
        onConflictDoNothing: vi.fn(async () => undefined),
      })),
    })),
    select: vi.fn(() => ({
      from: vi.fn(() => ({
        where: vi.fn(() => ({
          limit: vi.fn(async () => []),
        })),
      })),
    })),
  },
}))

// Import AFTER mocks are registered
import {
  GUEST_USER_ID,
  UnauthenticatedError,
  assertNonSentinelUserId,
  getSessionUserId,
} from "@/lib/auth"

const originalNodeEnv = process.env.NODE_ENV

// Bracket-notation assignment bypasses the Next.js readonly typing on NODE_ENV.
// Tests need to mutate NODE_ENV to exercise the prod/dev branches of getSessionUserId.
function setNodeEnv(value: string | undefined): void {
  const env = process.env as Record<string, string | undefined>
  if (value === undefined) {
    delete env.NODE_ENV
  } else {
    env.NODE_ENV = value
  }
}

beforeEach(() => {
  authMock.mockReset()
  authMock.mockResolvedValue(null)
})

afterEach(() => {
  setNodeEnv(originalNodeEnv)
})

// ---------------------------------------------------------------------------
// UnauthenticatedError shape
// ---------------------------------------------------------------------------

describe("UnauthenticatedError", () => {
  it("is an Error subclass with name='UnauthenticatedError'", () => {
    const err = new UnauthenticatedError()
    expect(err).toBeInstanceOf(Error)
    expect(err.name).toBe("UnauthenticatedError")
  })
})

// ---------------------------------------------------------------------------
// assertNonSentinelUserId — runtime guard on insert sites
// ---------------------------------------------------------------------------

describe("assertNonSentinelUserId", () => {
  it("throws UnauthenticatedError when prod + sentinel userId", () => {
    setNodeEnv("production")
    expect(() => assertNonSentinelUserId(GUEST_USER_ID)).toThrow(
      UnauthenticatedError
    )
  })

  it("is a no-op in development even with sentinel userId", () => {
    setNodeEnv("development")
    expect(() => assertNonSentinelUserId(GUEST_USER_ID)).not.toThrow()
  })

  it("is a no-op in test even with sentinel userId", () => {
    setNodeEnv("test")
    expect(() => assertNonSentinelUserId(GUEST_USER_ID)).not.toThrow()
  })

  it("is a no-op in production with a real userId", () => {
    setNodeEnv("production")
    expect(() =>
      assertNonSentinelUserId("11111111-1111-1111-1111-111111111111")
    ).not.toThrow()
  })
})

// ---------------------------------------------------------------------------
// getSessionUserId — fail-closed in prod, permissive in dev/test
// ---------------------------------------------------------------------------

describe("getSessionUserId", () => {
  it("throws UnauthenticatedError in production when no session", async () => {
    setNodeEnv("production")
    authMock.mockResolvedValueOnce(null)
    await expect(getSessionUserId()).rejects.toThrow(UnauthenticatedError)
  })

  it("returns GUEST_USER_ID in development when no session", async () => {
    setNodeEnv("development")
    authMock.mockResolvedValueOnce(null)
    const id = await getSessionUserId()
    expect(id).toBe(GUEST_USER_ID)
  })

  it("returns GUEST_USER_ID in test when no session", async () => {
    setNodeEnv("test")
    authMock.mockResolvedValueOnce(null)
    const id = await getSessionUserId()
    expect(id).toBe(GUEST_USER_ID)
  })

  it("returns session.user.id when a session exists (regardless of NODE_ENV)", async () => {
    setNodeEnv("production")
    const realUserId = "22222222-2222-2222-2222-222222222222"
    authMock.mockResolvedValueOnce({ user: { id: realUserId } })
    const id = await getSessionUserId()
    expect(id).toBe(realUserId)
    expect(id).not.toBe(GUEST_USER_ID)
  })
})
