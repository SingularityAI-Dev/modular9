/**
 * Execution limit enforcement for workflow runs.
 *
 * EXEC-04: Deterministic execution limits enforced — max tokens per run.
 *
 * Token ceiling: Each workflow run has a configurable max token limit (default 100k).
 * When reached, execution stops with a clear human-readable message.
 * This prevents unbounded API charges from runaway executions.
 */

// ---------------------------------------------------------------------------
// Token limit error
// ---------------------------------------------------------------------------

/**
 * Thrown when a workflow run's cumulative token usage meets or exceeds
 * the configured ceiling. The error message is already human-readable
 * and safe to display directly in the monitor panel.
 */
export class TokenLimitExceededError extends Error {
  constructor(
    public readonly limit: number,
    public readonly actual: number
  ) {
    super(
      `Token limit reached: ${actual.toLocaleString()} of ${limit.toLocaleString()} tokens used. ` +
        `Execution stopped to prevent unbounded API charges.`
    )
    this.name = "TokenLimitExceededError"
  }
}

// ---------------------------------------------------------------------------
// Token ceiling check
// ---------------------------------------------------------------------------

/**
 * Checks whether the cumulative token usage for a run has reached the ceiling.
 *
 * Call this before each node execution to enforce the per-run token limit.
 * The check is >= (not >) so execution stops as soon as the ceiling is reached,
 * not after exceeding it.
 *
 * @param runTokensUsed - Total tokens consumed so far in this run (prompt + completion)
 * @param tokenCeiling - Maximum tokens allowed for this run
 * @throws {TokenLimitExceededError} if runTokensUsed >= tokenCeiling
 */
export function checkTokenLimit(
  runTokensUsed: number,
  tokenCeiling: number
): void {
  if (runTokensUsed >= tokenCeiling) {
    throw new TokenLimitExceededError(tokenCeiling, runTokensUsed)
  }
}
