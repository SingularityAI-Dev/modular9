/**
 * SC-05: BYOK API key leakage prevention tests
 *
 * Verifies that:
 * 1. maskApiKey() never returns the plaintext key (only shows last 4 chars)
 * 2. encryptApiKey() output does not contain the plaintext key
 * 3. encryptApiKey() output matches the expected ciphertext format
 * 4. decryptApiKey(encryptApiKey(key)) round-trip returns original key
 * 5. Tampering with the encrypted value causes decryptApiKey() to throw
 *    (GCM authentication tag verification failure)
 *
 * ENCRYPTION_KEY is set to 'a'.repeat(64) in beforeAll (32 bytes hex).
 */

import { encryptApiKey, decryptApiKey, maskApiKey } from "@/lib/crypto"

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

beforeAll(() => {
  // 64 hex characters = 32 bytes = AES-256 key
  process.env.ENCRYPTION_KEY = "a".repeat(64)
})

afterAll(() => {
  delete process.env.ENCRYPTION_KEY
})

// ---------------------------------------------------------------------------
// maskApiKey tests
// ---------------------------------------------------------------------------

describe("SC-05: maskApiKey — key never appears in plaintext output", () => {
  it("does NOT contain the original key prefix in the masked output", () => {
    const key = "sk-real-key-abc123"
    const masked = maskApiKey(key)
    expect(masked).not.toContain("sk-real-key")
  })

  it("does NOT contain any part of the middle of the key", () => {
    const key = "sk-real-key-abc123"
    const masked = maskApiKey(key)
    // Only the last 4 chars are allowed
    expect(masked).not.toContain("sk-real")
    expect(masked).not.toContain("key-abc")
  })

  it("output matches the ****...{last4} mask pattern", () => {
    const key = "sk-real-key-abc123"
    const masked = maskApiKey(key)
    // Expected format: ****...{last4}
    expect(masked).toMatch(/^\*{4}\.\.\./)
    // Last 4 characters of the key should be present
    expect(masked).toContain("c123")
  })

  it("returns '****' for very short keys (4 chars or fewer)", () => {
    expect(maskApiKey("abc")).toBe("****")
    expect(maskApiKey("1234")).toBe("****")
  })

  it("masks a long Anthropic-style key correctly", () => {
    const key = "sk-ant-api03-verylongandhardtoguessapikey-xyz9"
    const masked = maskApiKey(key)
    expect(masked).not.toContain("sk-ant-api03")
    expect(masked).toContain("xyz9")
    expect(masked).toMatch(/^\*{4}\.\.\./)
  })
})

// ---------------------------------------------------------------------------
// encryptApiKey tests
// ---------------------------------------------------------------------------

describe("SC-05: encryptApiKey — ciphertext never contains plaintext", () => {
  it("encrypted output does NOT contain the plaintext key", () => {
    const key = "sk-plaintext-key"
    const encrypted = encryptApiKey(key)
    expect(encrypted).not.toContain("sk-plaintext-key")
  })

  it("encrypted output matches the {ivHex}:{tagHex}:{ciphertextHex} format", () => {
    const encrypted = encryptApiKey("my-api-key")
    // Format: three colon-separated hex groups
    expect(encrypted).toMatch(/^[a-f0-9]+:[a-f0-9]+:[a-f0-9]+$/)
  })

  it("produces different ciphertext on each call (fresh IV per call)", () => {
    const key = "same-key-every-time"
    const encrypted1 = encryptApiKey(key)
    const encrypted2 = encryptApiKey(key)
    // Fresh random IV means ciphertext must differ even for identical plaintext
    expect(encrypted1).not.toBe(encrypted2)
  })
})

// ---------------------------------------------------------------------------
// Round-trip and tamper detection tests
// ---------------------------------------------------------------------------

describe("SC-05: decryptApiKey — round-trip and tamper detection", () => {
  it("round-trip: decryptApiKey(encryptApiKey(key)) === original key", () => {
    const original = "my-secret-api-key"
    const encrypted = encryptApiKey(original)
    const decrypted = decryptApiKey(encrypted)
    expect(decrypted).toBe(original)
  })

  it("round-trip preserves keys with special characters", () => {
    const original = "sk-ant-api03-AB12345!@#$%^&*()"
    const encrypted = encryptApiKey(original)
    const decrypted = decryptApiKey(encrypted)
    expect(decrypted).toBe(original)
  })

  it("throws on tampered ciphertext (GCM auth tag mismatch)", () => {
    const encrypted = encryptApiKey("my-secret-key")
    // Tamper: modify the last hex character of the ciphertext segment
    const parts = encrypted.split(":")
    const ciphertext = parts[2]
    // Flip the last character
    const lastChar = ciphertext[ciphertext.length - 1]
    const flippedChar = lastChar === "a" ? "b" : "a"
    parts[2] = ciphertext.slice(0, -1) + flippedChar
    const tampered = parts.join(":")
    // GCM auth tag verification fails — must throw
    expect(() => decryptApiKey(tampered)).toThrow()
  })

  it("throws when the encrypted format has too many or too few segments", () => {
    expect(() => decryptApiKey("only-two:segments")).toThrow()
    expect(() => decryptApiKey("a:b:c:d")).toThrow()
  })
})
