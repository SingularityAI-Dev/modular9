/**
 * execution-flags.ts
 *
 * Single source of truth for execution-time flag semantics.
 * Imported by the canvas store, canvas-shell, and visualization components
 * (Tasks B, C, D). Frontend only: no executor/worker imports.
 *
 * Confirmed actionTaken vocabulary (from quality-gate-runner.ts):
 *   'pass' | 'retry' | 'escalate' | 'fallback' | 'circuit-open'
 * ('revise' / 'skip' / 'abort' are remapped server-side and never reach the client.)
 */

/** Severity level for a node execution flag. */
export type FlagSeverity = 'critical' | 'warning'

/**
 * A single quality-gate or execution failure attached to a canvas node at
 * runtime. Persists in the store until the next run clears it.
 */
export interface NodeFlag {
  /** Name of the quality gate that produced this flag, or 'execution' for
   *  top-level node errors not tied to a specific gate. */
  gateName: string
  /** Human-readable failure message, or null when none was supplied. */
  failureMessage: string | null
  /**
   * The action the gate runner took in response to the failure.
   * Confirmed values: 'retry' | 'escalate' | 'fallback' | 'circuit-open' | null.
   * null means the flag comes from a node-level error rather than a gate result.
   */
  actionTaken: string | null
  /** Derived severity: 'critical' for escalate/circuit-open, 'warning' otherwise. */
  severity: FlagSeverity
}

/**
 * Maps actionTaken to a display severity.
 *
 * 'escalate' and 'circuit-open' are critical: they represent unrecoverable
 * decisions (handed off to a human, or the circuit breaker tripped).
 * Everything else ('retry', 'fallback', null) is a warning.
 */
export function actionSeverity(actionTaken: string | null): FlagSeverity {
  if (actionTaken === 'escalate' || actionTaken === 'circuit-open') {
    return 'critical'
  }
  // 'pass' never reaches this function: call sites filter to !gr.passed gates only.
  // It falls through to 'warning' as a safe default for any unexpected value.
  return 'warning'
}

/**
 * Gate actions that colour an edge red in the flow visualization.
 *
 * Note: 'fallback' is included even though its flag severity is 'warning',
 * because fallback routing still represents a degraded data path on that edge.
 * This asymmetry is intentional per spec.
 */
export const EDGE_ERROR_ACTIONS: ReadonlySet<string> = new Set([
  'escalate',
  'circuit-open',
  'fallback',
])

/**
 * Canonical colour palette for execution-time visualizations.
 * Used by edge, node ring, and flag chip components.
 *
 * flow    : animated stroke while a node/edge is actively processing
 * success : node completed without failures
 * error   : node errored or a critical gate fired
 * warning : non-critical gate failure (retry, fallback)
 * idle    : default unexecuted state
 */
export const EXECUTION_FLAG_COLORS = {
  flow: '#60a5fa',
  success: '#4ade80',
  error: '#ef4444',
  warning: '#fbbf24',
  idle: '#565656',
} as const

/**
 * Resolves the execution-state colour for a node indicator (worst severity wins).
 * Shared by the sidebar output rows so they never disagree with the node rings:
 *
 *   error    : status 'error' OR any critical flag (escalate / circuit-open)
 *   warning  : any non-critical flag (retry / fallback) or a live gate failure
 *   flow     : status 'running'
 *   success  : status 'complete' with no flags
 *   null     : no execution state — caller falls back to the brand colour
 */
export function executionStateColor(
  status: string | undefined,
  flags: NodeFlag[] | undefined,
  hasLiveGateFailure: boolean
): string | null {
  const hasCritical = flags?.some((f) => f.severity === 'critical') ?? false
  if (status === 'error' || hasCritical) return EXECUTION_FLAG_COLORS.error
  if ((flags !== undefined && flags.length > 0) || hasLiveGateFailure) {
    return EXECUTION_FLAG_COLORS.warning
  }
  if (status === 'running') return EXECUTION_FLAG_COLORS.flow
  if (status === 'complete') return EXECUTION_FLAG_COLORS.success
  return null
}
