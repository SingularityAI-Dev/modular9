import { createCipheriv, createDecipheriv, randomBytes } from "crypto"

const ALGORITHM = "aes-256-gcm"
const KEY_LENGTH = 32 // 256 bits
const IV_LENGTH = 12 // 96 bits — GCM standard
const _TAG_LENGTH = 16 // 128-bit auth tag (GCM default, kept for documentation)

function getMasterKey(): Buffer {
  const key = process.env.ENCRYPTION_KEY
  if (!key) throw new Error("ENCRYPTION_KEY env var is not set")
  const buf = Buffer.from(key, "hex")
  if (buf.length !== KEY_LENGTH) {
    throw new Error(
      "ENCRYPTION_KEY must be exactly 32 bytes (64 hex characters). Generate with: openssl rand -hex 32"
    )
  }
  return buf
}

/**
 * Encrypts an API key with AES-256-GCM.
 * Each call generates a fresh random IV — never reuses IV with the same key.
 * Returns: "{ivHex}:{tagHex}:{ciphertextHex}"
 *
 * SERVER-SIDE ONLY. Do not import from client components.
 */
export function encryptApiKey(plaintext: string): string {
  const iv = randomBytes(IV_LENGTH)
  const key = getMasterKey()
  const cipher = createCipheriv(ALGORITHM, key, iv)
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()])
  const tag = cipher.getAuthTag()
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`
}

/**
 * Decrypts a stored API key. Server-side only — never call from client code.
 * Expects format: "{ivHex}:{tagHex}:{ciphertextHex}"
 */
export function decryptApiKey(stored: string): string {
  const parts = stored.split(":")
  if (parts.length !== 3) throw new Error("Invalid encrypted key format")
  const [ivHex, tagHex, encHex] = parts
  const key = getMasterKey()
  const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(ivHex, "hex"))
  decipher.setAuthTag(Buffer.from(tagHex, "hex"))
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encHex, "hex")),
    decipher.final(),
  ])
  return decrypted.toString("utf8")
}

/**
 * Returns a safe display format: "****...{last4chars}"
 * Safe to store in DB and return to browser.
 */
export function maskApiKey(plaintext: string): string {
  const trimmed = plaintext.trim()
  if (trimmed.length <= 4) return "****"
  return `****...${trimmed.slice(-4)}`
}
