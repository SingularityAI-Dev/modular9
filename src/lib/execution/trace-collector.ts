/**
 * Trace collector for per-node execution traces.
 *
 * Accumulates structured reasoning metadata during node execution, including
 * step info, branch decisions, quality gate results, and retry attempts.
 * Produces a TraceEntry that is emitted as a `node:trace` SSE event.
 *
 * MW-09: Each run produces a structured execution trace with steps, branches,
 * confidence, gate results, and retry attempts.
 * TR-01: Trace events are emitted in real time as each node completes.
 * SDK-03: Nodes without LOGIC.md never instantiate TraceCollector — zero
 * behavioral change.
 *
 * SERVER-SIDE ONLY — runs inside the BullMQ worker / inline executor.
 */

import type { CompiledStep, Branch } from '@logic-md/core'

// ---------------------------------------------------------------------------
// Trace types
// ---------------------------------------------------------------------------

/** A branch decision made during step execution */
export interface TraceBranchDecision {
  /** The branch condition expression that was evaluated */
  condition: string
  /** The branch that was selected */
  selectedBranch: string
  /** Alternative branches that were available but not taken */
  alternativeBranches: string[]
  /** Why this branch was selected (expression evaluation result or "default") */
  reason: string
}

/** A quality gate evaluation result recorded in the trace */
export interface TraceGateResult {
  /** Gate name from the LogicSpec */
  gateName: string
  /** Whether the gate passed */
  passed: boolean
  /** Action taken on failure (retry, escalate, fallback) */
  actionTaken: string | null
  /** Attempt number when this gate was evaluated */
  attemptNumber: number
  /** Human-readable failure message (null on pass) */
  failureMessage: string | null
}

/** A single step's execution record within a node trace */
export interface TraceStepRecord {
  /** Step name from the LogicSpec */
  stepName: string
  /** Reasoning strategy used (cot, react, tot, etc.) */
  strategy: string | null
  /** DAG level this step sits at */
  dagLevel: number
  /** Confidence score from compiled metadata (null if not configured) */
  confidenceScore: number | null
  /** Branch decisions made during this step */
  branchDecisions: TraceBranchDecision[]
  /** Quality gate evaluation results */
  gateResults: TraceGateResult[]
  /** Total retry attempts for this step */
  retryAttempts: number
  /** Whether a reasoning scaffold was injected */
  scaffoldInjected: boolean
}

/** Complete trace for a single node execution */
export interface TraceEntry {
  /** Node ID this trace belongs to */
  nodeId: string
  /** Plugin ID for this node */
  pluginId: string
  /** Step records for this node (usually 1, but could be more with multi-step specs) */
  steps: TraceStepRecord[]
  /** Total duration of the node execution in ms */
  durationMs: number
  /** Timestamp when trace was emitted */
  timestamp: number
}

// ---------------------------------------------------------------------------
// TraceCollector
// ---------------------------------------------------------------------------

/**
 * Accumulates per-node trace data during execution.
 *
 * Instantiated once per node when a compiled step exists. Populated with
 * compiled step metadata, branch decisions, quality gate results, and retry
 * counts as the node executes. Call `build()` to produce the final TraceEntry.
 *
 * Usage:
 *   const collector = new TraceCollector(node.id, pluginId)
 *   collector.addStepFromCompiled(compiledStep, strategy)
 *   collector.recordAvailableBranches(stepName, branches)
 *   // ... after quality gates:
 *   collector.addGateResult({ ... })
 *   collector.setRetryAttempts(attempts)
 *   const trace = collector.build()
 */
export class TraceCollector {
  private readonly nodeId: string
  private readonly pluginId: string
  private steps: TraceStepRecord[] = []
  private readonly startTime: number

  constructor(nodeId: string, pluginId: string) {
    this.nodeId = nodeId
    this.pluginId = pluginId
    this.startTime = Date.now()
  }

  /**
   * Add a step record from a compiled step and the reasoning strategy.
   *
   * Extracts stepName, dagLevel, and branchTaken from compiled.metadata.
   * If branchTaken is non-null, a TraceBranchDecision is created with the
   * branch name and empty alternativeBranches (filled by recordAvailableBranches).
   *
   * @param compiled - CompiledStep from LogicMiddleware.compile()
   * @param strategy - Reasoning strategy string (e.g. "cot"), or null
   */
  addStepFromCompiled(compiled: CompiledStep, strategy: string | null): void {
    const { stepName, dagLevel, branchTaken } = compiled.metadata

    const branchDecisions: TraceBranchDecision[] = []

    if (branchTaken !== null) {
      branchDecisions.push({
        condition: '',          // Will be populated from spec if available
        selectedBranch: branchTaken,
        alternativeBranches: [], // Populated by recordAvailableBranches()
        reason: branchTaken,
      })
    }

    const step: TraceStepRecord = {
      stepName,
      strategy,
      dagLevel,
      confidenceScore: null, // Confidence scoring not yet supported at runtime
      branchDecisions,
      gateResults: [],
      retryAttempts: 0,
      scaffoldInjected: compiled.systemPromptSegment.length > 0,
    }

    this.steps.push(step)
  }

  /**
   * Record the full set of available branches for a step.
   *
   * Populates `alternativeBranches` on any branch decisions already recorded for
   * the given step. This gives a complete audit trail of what branches were
   * available but not taken.
   *
   * @param stepName - The step name to update
   * @param branches - All branches from the merged spec (from Branch[])
   */
  recordAvailableBranches(stepName: string, branches: Branch[]): void {
    const step = this.steps.find(s => s.stepName === stepName)
    if (!step) return

    for (const decision of step.branchDecisions) {
      // All branch targets excluding the selected one are "alternatives"
      decision.alternativeBranches = branches
        .map(b => b.then)
        .filter(target => target !== decision.selectedBranch)

      // Populate condition from matching branch if available
      const matchedBranch = branches.find(b => b.then === decision.selectedBranch)
      if (matchedBranch?.if) {
        decision.condition = matchedBranch.if
      }
    }
  }

  /**
   * Record a quality gate evaluation result.
   * Appended to the last step's gateResults array.
   *
   * @param result - The gate evaluation result to record
   */
  addGateResult(result: TraceGateResult): void {
    const lastStep = this.steps[this.steps.length - 1]
    if (lastStep) {
      lastStep.gateResults.push(result)
    }
  }

  /**
   * Set the total retry attempts count on the last step.
   *
   * @param attempts - Number of LLM call attempts made for this step
   */
  setRetryAttempts(attempts: number): void {
    const lastStep = this.steps[this.steps.length - 1]
    if (lastStep) {
      lastStep.retryAttempts = attempts
    }
  }

  /**
   * Build the final TraceEntry for SSE emission.
   * Calculates durationMs from the collector's start time.
   */
  build(): TraceEntry {
    return {
      nodeId: this.nodeId,
      pluginId: this.pluginId,
      steps: this.steps,
      durationMs: Date.now() - this.startTime,
      timestamp: Date.now(),
    }
  }
}
