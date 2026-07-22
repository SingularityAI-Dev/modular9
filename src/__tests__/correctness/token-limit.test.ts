/**
 * SC-03: Token limit termination test
 *
 * Verifies that checkTokenLimit() enforces the token ceiling correctly:
 * - Under ceiling: no throw
 * - At ceiling (>=): throws TokenLimitExceededError
 * - Over ceiling: throws TokenLimitExceededError
 *
 * Also verifies that the thrown error produces a human-readable message,
 * not a raw stack trace, and that normalizeError() handles it correctly.
 */

import { checkTokenLimit, TokenLimitExceededError } from "@/lib/execution/limits"
import { normalizeError } from "@/lib/execution/error-normalizer"

// checkTokenLimit(runTokensUsed, tokenCeiling)
// throws when runTokensUsed >= tokenCeiling
describe("SC-03: Token limit enforcement", () => {
  it("does NOT throw when tokens used is below the ceiling", () => {
    // 50 used, ceiling 100 — should NOT throw
    expect(() => checkTokenLimit(50, 100)).not.toThrow()
  })

  it("does NOT throw when tokens used is zero", () => {
    // 0 used, ceiling 100000 — should NOT throw
    expect(() => checkTokenLimit(0, 100000)).not.toThrow()
  })

  it("throws TokenLimitExceededError when tokens used equals the ceiling (>= comparison)", () => {
    // 100 used, ceiling 100 — equals ceiling, must throw
    expect(() => checkTokenLimit(100, 100)).toThrow(TokenLimitExceededError)
  })

  it("throws TokenLimitExceededError when tokens used exceeds the ceiling", () => {
    // 150 used, ceiling 100 — over ceiling, must throw
    expect(() => checkTokenLimit(150, 100)).toThrow(TokenLimitExceededError)
  })

  it("thrown error has a human-readable message (contains 'token', 'limit', or 'exceeded')", () => {
    let caughtError: unknown
    try {
      // 150000 used, ceiling 100000 — over ceiling
      checkTokenLimit(150000, 100000)
    } catch (err) {
      caughtError = err
    }
    expect(caughtError).toBeInstanceOf(TokenLimitExceededError)
    const msg = (caughtError as TokenLimitExceededError).message.toLowerCase()
    const isHumanReadable =
      msg.includes("token") || msg.includes("limit") || msg.includes("exceeded")
    expect(isHumanReadable).toBe(true)
  })

  it("thrown error message includes the actual token counts", () => {
    let caughtError: unknown
    try {
      // 75000 used, ceiling 50000 — over ceiling
      checkTokenLimit(75000, 50000)
    } catch (err) {
      caughtError = err
    }
    expect(caughtError).toBeInstanceOf(TokenLimitExceededError)
    const msg = (caughtError as TokenLimitExceededError).message
    // Both the limit and actual usage should appear in the message.
    // The source formats via toLocaleString(), whose group separator is
    // locale-dependent (comma, space, narrow no-break space); assert against
    // the same formatting instead of hardcoding commas.
    expect(msg).toContain((50000).toLocaleString())
    expect(msg).toContain((75000).toLocaleString())
  })

  it("thrown error name is 'TokenLimitExceededError' (not generic 'Error')", () => {
    let caughtError: unknown
    try {
      // 101 used, ceiling 100 — over ceiling
      checkTokenLimit(101, 100)
    } catch (err) {
      caughtError = err
    }
    expect(caughtError).toBeInstanceOf(TokenLimitExceededError)
    expect((caughtError as Error).name).toBe("TokenLimitExceededError")
  })
})

describe("SC-03: normalizeError handles TokenLimitExceededError", () => {
  it("normalizeError(TokenLimitExceededError) returns the human-readable message, not a class name or stack trace", () => {
    const err = new TokenLimitExceededError(100000, 125000)
    const normalized = normalizeError(err)

    // Should pass through the human-readable message directly
    expect(normalized).toContain("token")
    // Should NOT be a class name or stack trace
    expect(normalized).not.toContain("TokenLimitExceededError:")
    expect(normalized).not.toContain("at ")
    expect(normalized).not.toContain("stack")
  })

  it("normalizeError passes through the full TokenLimitExceededError message", () => {
    const err = new TokenLimitExceededError(50000, 75000)
    const normalized = normalizeError(err)
    // The normalized message should equal the error's own message
    expect(normalized).toBe(err.message)
  })
})
