/**
 * Shared HTTP plumbing for connectors: signal merging and the JSON fetch
 *
 * wrapper every REST connector calls.
 *
 * mergedSignal is the reason-preserving combiner: a user cancel must stay
 * distinguishable from a timeout all the way into the error normalizer, and
 * its cleanup() must run in a finally or the run-level signal accumulates a
 * listener per call.
 */

import type { ConnectorResult } from "./types"

export interface MergedSignal {
  signal: AbortSignal
  /**
   * Detaches the outer-signal listener and clears the timeout timer. MUST be
   * called when the guarded call settles: the outer signal is the long-lived
   * run-level controller, so an uncollected {once:true} listener per call is a
   * leak (the StoryForge poll loop used to accumulate one per 30s iteration).
   */
  cleanup: () => void
}

/**
 * Combines the caller's run-level AbortSignal with a per-call timeout.
 *
 * The outer signal's abort REASON is propagated onto the merged signal so a
 * user cancel surfaces as "Execution cancelled by user" (not a bare
 * AbortError that the error normalizer would misclassify as a timeout).
 * The timeout branch aborts with a distinguishable TimeoutError reason.
 *
 * Exported for unit tests (reason propagation + listener cleanup).
 */
export function mergedSignal(signal?: AbortSignal, timeoutMs?: number): MergedSignal {
  const controller = new AbortController()
  const ms = timeoutMs ?? 30_000
  const timer = setTimeout(() => {
    controller.abort(new DOMException(`Connector call timed out after ${ms}ms`, 'TimeoutError'))
  }, ms)

  if (!signal) {
    return { signal: controller.signal, cleanup: () => clearTimeout(timer) }
  }

  if (signal.aborted) {
    clearTimeout(timer)
    controller.abort(signal.reason)
    return { signal: controller.signal, cleanup: () => {} }
  }

  const onAbort = () => {
    clearTimeout(timer)
    controller.abort(signal.reason)
  }
  signal.addEventListener('abort', onAbort, { once: true })
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer)
      signal.removeEventListener('abort', onAbort)
    },
  }
}

export async function apiCall(
  url: string,
  opts: RequestInit,
  signal?: AbortSignal,
  timeoutMs?: number
): Promise<ConnectorResult> {
  const merged = mergedSignal(signal, timeoutMs)
  try {
    const res = await fetch(url, { ...opts, signal: merged.signal })
    const text = await res.text()
    let data: unknown = text
    try { data = JSON.parse(text) } catch { /* keep as string */ }

    if (!res.ok) {
      return { success: false, data, raw: `${res.status} ${res.statusText}: ${text.slice(0, 500)}` }
    }
    return { success: true, data, raw: text }
  } finally {
    merged.cleanup()
  }
}

// ---------------------------------------------------------------------------
// GitHub
// ---------------------------------------------------------------------------

// Read-action caps: connector output flows verbatim into the downstream
// node's prompt, so bound it well below model context limits.
