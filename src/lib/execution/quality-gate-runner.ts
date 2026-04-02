/**
 * Quality gate evaluation loop with retry/escalate/fallback dispatch.
 *
 * Evaluates compiled quality gate validators from @logic-md/core against
 * LLM output text. Failed gates trigger the configured action:
 *   - retry: re-run the LLM call up to maxAttempts
 *   - escalate: emit escalation event and stop
 *   - fallback: use fallback strategy and stop
 *
 * Circuit breaker integration prevents infinite retry loops and enforces
 * cooldown when a node repeatedly fails quality checks (MW-06, MW-07, MW-08).
 *
 * SERVER-SIDE ONLY — runs inside the BullMQ worker / inline executor.
 */

import type { QualityGateValidator, RetryPolicy, OnFailAction } from '@logic-md/core'
import { CircuitBreaker } from '@/lib/execution/circuit-breaker'
import type { ExecutionEvent } from '@/types/execution'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** The action taken as a result of quality gate evaluation */
export type QualityGateAction = 'pass' | 'retry' | 'escalate' | 'fallback' | 'circuit-open'

/** A single gate failure record */
export interface GateFailure {
  gateName: string
  message: string
  action: QualityGateAction
}

/** Result of one quality gate evaluation pass */
export interface QualityGateResult {
  /** Whether all quality gates passed */
  passed: boolean
  /** Overall action taken */
  action: QualityGateAction
  /** Individual gate failures (empty on pass) */
  failures: GateFailure[]
  /** Which attempt number produced this result */
  attemptNumber: number
}

/** Options for the quality gate runner */
export interface QualityGateRunnerOpts {
  /** Compiled quality gate validators from CompiledStep.qualityGates */
  gates: QualityGateValidator[]
  /** Gate metadata from the LogicSpec (names, on_fail actions) — parallel array with gates */
  gateMeta: Array<{ name: string; onFail: OnFailAction }>
  /** Retry policy from CompiledStep.retryPolicy */
  retryPolicy: RetryPolicy | null
  /** Circuit breaker for this node */
  circuitBreaker: CircuitBreaker
  /** Node ID for event emission */
  nodeId: string
  /** Event emission callback */
  onEvent: (event: ExecutionEvent) => Promise<void>
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * Maps an OnFailAction to a QualityGateAction.
 * "revise" is semantically a retry — the agent revises its output.
 * "skip"/"abort" enter the fallback path.
 */
function mapOnFailToAction(onFail: OnFailAction): QualityGateAction {
  switch (onFail) {
    case 'retry':   return 'retry'
    case 'revise':  return 'retry'   // revise = retry with context
    case 'escalate': return 'escalate'
    case 'skip':    return 'fallback'
    case 'abort':   return 'fallback'
    default:        return 'retry'
  }
}

/**
 * Evaluates all gates against the LLM output.
 * Returns { passed: true, failures: [] } if all pass.
 * Returns { passed: false, failures } with each individual gate failure.
 */
function evaluateGates(
  gates: QualityGateValidator[],
  gateMeta: Array<{ name: string; onFail: OnFailAction }>,
  output: unknown
): { passed: boolean; failures: GateFailure[] } {
  const failures: GateFailure[] = []

  for (let i = 0; i < gates.length; i++) {
    const gate = gates[i]!
    const meta = gateMeta[i] ?? { name: `gate-${i}`, onFail: 'retry' as OnFailAction }

    const gateResult = gate(output)
    if (!gateResult.passed) {
      failures.push({
        gateName: meta.name,
        message: gateResult.message ?? `Quality gate "${meta.name}" failed`,
        action: mapOnFailToAction(meta.onFail),
      })
    }
  }

  return {
    passed: failures.length === 0,
    failures,
  }
}

/**
 * Determines the highest-priority action from a set of gate failures.
 * Priority: escalate > fallback > retry (escalate is most severe).
 */
function resolveOverallAction(failures: GateFailure[]): QualityGateAction {
  if (failures.some(f => f.action === 'escalate')) return 'escalate'
  if (failures.some(f => f.action === 'fallback')) return 'fallback'
  return 'retry'
}

// ---------------------------------------------------------------------------
// Main export
// ---------------------------------------------------------------------------

/**
 * Wraps an LLM call in a quality gate retry loop.
 *
 * Flow per attempt:
 *   1. Check circuit breaker — block if open (cooldown in effect)
 *   2. Call llmCall(attemptNumber) to get LLM output
 *   3. If no gates, record success and return pass
 *   4. Evaluate all gates against the output
 *   5. On pass: record success, emit event, return
 *   6. On fail: record failure, emit event, dispatch action
 *      - escalate/fallback: break immediately (no more retries)
 *      - retry: continue if attempts remain, else switch to fallback
 *
 * @param opts    - Gate config, circuit breaker, event callback
 * @param llmCall - Callback that makes the LLM call and returns output text
 */
export async function runWithQualityGates(
  opts: QualityGateRunnerOpts,
  llmCall: (attemptNumber: number) => Promise<string>
): Promise<QualityGateResult & { output: string }> {
  const maxAttempts = opts.retryPolicy?.maxAttempts ?? 1

  let lastOutput = ''
  let lastFailures: GateFailure[] = []

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    // --- Circuit breaker check ---
    if (!opts.circuitBreaker.canExecute()) {
      const circuitOpenResult: QualityGateResult & { output: string } = {
        passed: false,
        action: 'circuit-open',
        failures: [{
          gateName: 'circuit-breaker',
          message: 'Circuit breaker is open — cooldown in effect',
          action: 'circuit-open',
        }],
        attemptNumber: attempt,
        output: '',
      }

      await opts.onEvent({
        event: 'node:circuit-breaker',
        nodeId: opts.nodeId,
        state: opts.circuitBreaker.getState(),
        failureCount: opts.circuitBreaker.getFailureCount(),
        cooldownRemainingMs: opts.circuitBreaker.getCooldownRemainingMs(),
      })

      await opts.onEvent({
        event: 'node:quality-gate',
        nodeId: opts.nodeId,
        passed: false,
        attemptNumber: attempt,
        action: 'circuit-open',
        failures: circuitOpenResult.failures,
      })

      return circuitOpenResult
    }

    // --- LLM call ---
    const output = await llmCall(attempt)
    lastOutput = output

    // --- No gates: immediate pass ---
    if (opts.gates.length === 0) {
      opts.circuitBreaker.recordSuccess()
      return {
        passed: true,
        action: 'pass',
        failures: [],
        attemptNumber: attempt,
        output,
      }
    }

    // --- Evaluate gates ---
    const evalResult = evaluateGates(opts.gates, opts.gateMeta, output)

    if (evalResult.passed) {
      opts.circuitBreaker.recordSuccess()

      await opts.onEvent({
        event: 'node:quality-gate',
        nodeId: opts.nodeId,
        passed: true,
        attemptNumber: attempt,
        action: 'pass',
        failures: [],
      })

      return {
        passed: true,
        action: 'pass',
        failures: [],
        attemptNumber: attempt,
        output,
      }
    }

    // --- Gate(s) failed ---
    opts.circuitBreaker.recordFailure()
    lastFailures = evalResult.failures

    const overallAction = resolveOverallAction(evalResult.failures)

    await opts.onEvent({
      event: 'node:quality-gate',
      nodeId: opts.nodeId,
      passed: false,
      attemptNumber: attempt,
      action: overallAction,
      failures: evalResult.failures,
    })

    // Emit circuit breaker state change if it tripped
    if (opts.circuitBreaker.getState() !== 'closed') {
      await opts.onEvent({
        event: 'node:circuit-breaker',
        nodeId: opts.nodeId,
        state: opts.circuitBreaker.getState(),
        failureCount: opts.circuitBreaker.getFailureCount(),
        cooldownRemainingMs: opts.circuitBreaker.getCooldownRemainingMs(),
      })
    }

    // Escalate/fallback: stop immediately — no more retries
    if (overallAction === 'escalate' || overallAction === 'fallback') {
      return {
        passed: false,
        action: overallAction,
        failures: evalResult.failures,
        attemptNumber: attempt,
        output,
      }
    }

    // Retry: continue if attempts remain
    if (attempt < maxAttempts) {
      continue
    }

    // Retry but all attempts exhausted — switch to fallback
    return {
      passed: false,
      action: 'fallback',
      failures: lastFailures,
      attemptNumber: attempt,
      output: lastOutput,
    }
  }

  // Loop exhausted (all retries used) — return fallback
  return {
    passed: false,
    action: 'fallback',
    failures: lastFailures,
    attemptNumber: maxAttempts,
    output: lastOutput,
  }
}
