/**
 * Google service-account auth: signed-JWT to access-token exchange.
 *
 *
 * Two variants exist because the Workspace connectors bake in their scope
 * while the Cloud API connectors pass one; both take the service account JSON
 * from the node's own config, never from server credentials.
 */

import { mergedSignal } from "./http"

export async function getGoogleAccessToken(
  sa: { client_email: string; private_key: string; token_uri: string },
  signal?: AbortSignal
): Promise<string | null> {
  try {
    const now = Math.floor(Date.now() / 1000)
    const header = btoa(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
    const claim = btoa(JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/documents',
      aud: sa.token_uri || 'https://oauth2.googleapis.com/token',
      exp: now + 3600,
      iat: now,
    }))

    // Import the private key and sign
    const pemContent = sa.private_key
      .replace(/-----BEGIN PRIVATE KEY-----/, '')
      .replace(/-----END PRIVATE KEY-----/, '')
      .replace(/\n/g, '')

    const binaryKey = Uint8Array.from(atob(pemContent), (c) => c.charCodeAt(0))

    const key = await crypto.subtle.importKey(
      'pkcs8',
      binaryKey,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['sign']
    )

    const signatureInput = new TextEncoder().encode(`${header}.${claim}`)
    const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, signatureInput)
    const sig = btoa(String.fromCharCode(...new Uint8Array(signature)))
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

    const jwt = `${header}.${claim}.${sig}`

    const merged = mergedSignal(signal, 10_000)
    try {
      const tokenRes = await fetch(sa.token_uri || 'https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${jwt}`,
        signal: merged.signal,
      })

      const tokenData = await tokenRes.json()
      return tokenData.access_token || null
    } finally {
      merged.cleanup()
    }
  } catch (err) {
    console.error('[connector-executor] Google auth failed:', err)
    return null
  }
}

// ---------------------------------------------------------------------------
// Gmail
// TODO: Replace with OAuth flow in Phase 2
// ---------------------------------------------------------------------------

export async function getGoogleAccessTokenWithScopes(
  sa: { client_email: string; private_key: string; token_uri: string },
  scopes: string[],
  signal?: AbortSignal
): Promise<string | null> {
  try {
    const now = Math.floor(Date.now() / 1000)
    const header = btoa(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
    const claim = btoa(JSON.stringify({
      iss: sa.client_email,
      scope: scopes.join(' '),
      aud: sa.token_uri || 'https://oauth2.googleapis.com/token',
      exp: now + 3600,
      iat: now,
    }))

    const pemContent = sa.private_key
      .replace(/-----BEGIN PRIVATE KEY-----/, '')
      .replace(/-----END PRIVATE KEY-----/, '')
      .replace(/\n/g, '')

    const binaryKey = Uint8Array.from(atob(pemContent), (c) => c.charCodeAt(0))

    const key = await crypto.subtle.importKey(
      'pkcs8',
      binaryKey,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['sign']
    )

    const signatureInput = new TextEncoder().encode(`${header}.${claim}`)
    const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, signatureInput)
    const sig = btoa(String.fromCharCode(...new Uint8Array(signature)))
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

    const jwt = `${header}.${claim}.${sig}`

    const merged = mergedSignal(signal, 10_000)
    try {
      const tokenRes = await fetch(sa.token_uri || 'https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${jwt}`,
        signal: merged.signal,
      })

      const tokenData = await tokenRes.json()
      return tokenData.access_token || null
    } finally {
      merged.cleanup()
    }
  } catch (err) {
    console.error('[connector-executor] Google auth (scoped) failed:', err)
    return null
  }
}

