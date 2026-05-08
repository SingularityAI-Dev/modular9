/**
 * Defense-in-depth URL validation for KB ingest.
 *
 * Firecrawl resolves URLs from its server, not ours, so this is server-side
 * SSRF defense — keep users from spelunking cloud metadata services or
 * internal networks via the platform.
 */
const PRIVATE_IPV4_PATTERNS = [
  /^10\./,
  /^127\./,
  /^0\./,
  /^169\.254\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2[0-9]|3[0-1])\./,
]
const PRIVATE_IPV6_PATTERNS = [/^::1$/, /^fc/i, /^fe[89ab]/i]
const BLOCKED_HOSTNAMES = new Set(["localhost", "0.0.0.0", "::1"])

export function isPublicHttpUrl(raw: string): boolean {
  let u: URL
  try {
    u = new URL(raw)
  } catch {
    return false
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return false
  const host = u.hostname.toLowerCase()
  if (BLOCKED_HOSTNAMES.has(host)) return false
  if (PRIVATE_IPV4_PATTERNS.some((re) => re.test(host))) return false
  if (PRIVATE_IPV6_PATTERNS.some((re) => re.test(host))) return false
  return true
}
