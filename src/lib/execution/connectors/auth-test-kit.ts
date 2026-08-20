/**
 * Building blocks for connector auth probes (see auth-test-registry.ts).
 *
 * probe(): one HTTP request with the standard timeout and the normalised
 * `${status} ${statusText}` failure shape. googleServiceAccountProbe():
 * minting a scoped access token IS the auth test for service-account APIs.
 * unsupported(): an explicit named reason instead of a silent unknown.
 */

import { getGoogleAccessToken, getGoogleAccessTokenWithScopes } from "./google-auth"

export type AuthTestResult = { ok: boolean; message: string }
export type ConnectorAuthTester = (auth: Record<string, string>) => Promise<AuthTestResult>

export const TIMEOUT_MS = 10_000

const statusFail = (res: Response): AuthTestResult => ({
  ok: false,
  message: `${res.status} ${res.statusText}`,
})

type ProbeSpec =
  | { error: string }
  | {
      url: string
      init?: RequestInit
      /** Non-2xx statuses that still count as success (e.g. 405 on OPTIONS). */
      okStatuses?: number[]
      ok: (res: Response) => Promise<AuthTestResult> | AuthTestResult
      fail?: (res: Response) => Promise<AuthTestResult> | AuthTestResult
    }

export function probe(build: (auth: Record<string, string>) => ProbeSpec): ConnectorAuthTester {
  return async (auth) => {
    const spec = build(auth)
    if ("error" in spec) return { ok: false, message: spec.error }
    const res = await fetch(spec.url, { ...spec.init, signal: AbortSignal.timeout(TIMEOUT_MS) })
    if (res.ok || spec.okStatuses?.includes(res.status)) return spec.ok(res)
    return spec.fail ? spec.fail(res) : statusFail(res)
  }
}

export function googleServiceAccountProbe(scopes: string[] | null, label: string): ConnectorAuthTester {
  return async (auth) => {
    const sa = JSON.parse(auth.service_account_json || "{}")
    const token = scopes
      ? await getGoogleAccessTokenWithScopes(sa, scopes)
      : await getGoogleAccessToken(sa)
    return token
      ? { ok: true, message: `Service account authenticated for ${label}` }
      : { ok: false, message: "Failed to authenticate service account" }
  }
}

export function unsupported(message: string): ConnectorAuthTester {
  return async () => ({ ok: false, message })
}
