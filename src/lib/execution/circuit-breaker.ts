/**
 * Circuit breaker for per-node execution protection.
 *
 * Tracks consecutive failures and enforces a cooldown period when the
 * failure threshold is exceeded. Prevents LLM calls from firing during
 * cooldown (MW-08).
 *
 * State machine:
 *   closed -> open  (when failureCount >= maxFailures)
 *   open -> half-open (when cooldown period has elapsed)
 *   half-open -> closed (on next success)
 *   half-open -> open  (on next failure)
 *
 * SERVER-SIDE ONLY — runs inside the BullMQ worker / inline executor.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Current circuit breaker state */
export type CircuitBreakerState = 'closed' | 'open' | 'half-open'

// ---------------------------------------------------------------------------
// CircuitBreaker class
// ---------------------------------------------------------------------------

/**
 * Per-node circuit breaker. Instantiated lazily by LogicMiddleware and keyed
 * by nodeId so each node has its own independent failure count and cooldown.
 *
 * Usage:
 *   const breaker = new CircuitBreaker({ maxFailures: 3, cooldownMs: 30000 })
 *   if (!breaker.canExecute()) throw new Error('Circuit open')
 *   // ... make LLM call ...
 *   breaker.recordSuccess() // or breaker.recordFailure()
 */
export class CircuitBreaker {
  private state: CircuitBreakerState = 'closed'
  private failureCount = 0
  private lastFailureTime = 0
  private readonly maxFailures: number
  private readonly cooldownMs: number

  constructor(opts: { maxFailures: number; cooldownMs: number }) {
    this.maxFailures = opts.maxFailures
    this.cooldownMs = opts.cooldownMs
  }

  /**
   * Check if the circuit allows execution.
   *
   * - closed: always allows
   * - open: blocks unless cooldown has elapsed (then transitions to half-open)
   * - half-open: allows one probe attempt
   */
  canExecute(): boolean {
    if (this.state === 'closed') return true
    if (this.state === 'open') {
      // Check if cooldown has elapsed
      if (Date.now() - this.lastFailureTime >= this.cooldownMs) {
        this.state = 'half-open'
        return true // allow one probe attempt
      }
      return false
    }
    // half-open: allow one attempt
    return true
  }

  /**
   * Record a successful execution — resets the breaker to closed.
   */
  recordSuccess(): void {
    this.failureCount = 0
    this.state = 'closed'
  }

  /**
   * Record a failure — may trip the breaker to open when maxFailures is reached.
   */
  recordFailure(): void {
    this.failureCount++
    this.lastFailureTime = Date.now()
    if (this.failureCount >= this.maxFailures) {
      this.state = 'open'
    }
  }

  /** Returns the current circuit breaker state. */
  getState(): CircuitBreakerState { return this.state }

  /** Returns the current consecutive failure count. */
  getFailureCount(): number { return this.failureCount }

  /**
   * Returns the remaining cooldown time in milliseconds.
   * Returns 0 when the circuit is closed or cooldown has elapsed.
   */
  getCooldownRemainingMs(): number {
    if (this.state !== 'open') return 0
    const elapsed = Date.now() - this.lastFailureTime
    return Math.max(0, this.cooldownMs - elapsed)
  }
}
