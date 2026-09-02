/**
 * Narrowing helpers for `unknown` catch bindings.
 *
 * Every `catch` parameter is `unknown` under strict mode. Re-typing it as `any`
 * turns off checking for everything read off the error, which is how
 * `err?.message` sites drift into reading fields that do not exist on the real
 * thrown value. These two helpers are the single narrowing point instead.
 *
 * Deliberately dependency-free: the execution engine, the worker, and client
 * components all import this, so it must not pull UI or server-only code into
 * either bundle.
 */

/** Extracts a message string from an unknown thrown value; "" when absent. */
export function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message
  if (typeof err === "string") return err
  if (err && typeof err === "object" && "message" in err) {
    const message = (err as { message: unknown }).message
    if (typeof message === "string") return message
  }
  return ""
}

/**
 * Extracts the HTTP status from an unknown thrown value.
 *
 * Reads `status` AND `statusCode`: the NVIDIA path stamps `status`, the AI SDK
 * stamps `statusCode`, and a classifier that reads only one silently misses
 * half the providers (see error-normalizer f6342d7). Every HTTP-status
 * classification in this codebase goes through here.
 */
export function getErrorStatus(err: unknown): number | undefined {
  if (err && typeof err === "object") {
    const e = err as { status?: unknown; statusCode?: unknown }
    if (typeof e.status === "number") return e.status
    if (typeof e.statusCode === "number") return e.statusCode
  }
  return undefined
}

/**
 * Extracts the raw HTTP response body from an unknown thrown value; "" when
 * absent.
 *
 * The AI SDK's APICallError keeps the provider's body on `responseBody` and
 * out of `message`, so a caller reading only `getErrorMessage` sees "Not Found"
 * and nothing else. Google's 404 body names the model that replaced the dead
 * one; that suggestion is only reachable through this field.
 *
 * This exists so a message can be ENRICHED with a narrow, validated detail —
 * never so an error can be classified by its body text. Classification stays on
 * HTTP status (see error-normalizer.ts), and a raw body must never be shown to
 * a user: some providers echo request headers into it.
 */
export function getErrorResponseBody(err: unknown): string {
  if (err && typeof err === "object" && "responseBody" in err) {
    const body = (err as { responseBody: unknown }).responseBody
    if (typeof body === "string") return body
  }
  return ""
}

/**
 * Extracts the `name` of an unknown thrown value, for the abort/timeout checks
 * that key off `AbortError` and `TimeoutError`. Returns "" when absent.
 */
export function getErrorName(err: unknown): string {
  if (err instanceof Error) return err.name
  if (err && typeof err === "object" && "name" in err) {
    const name = (err as { name: unknown }).name
    if (typeof name === "string") return name
  }
  return ""
}
