/**
 * Logic-MD middleware for Modular9 agent execution.
 *
 * Wraps the agent-runner's LLM calls with compiled reasoning scaffolds from
 * @logic-md/core, implementing the three-layer merge cascade:
 *   workflow-level config (base) -> plugin-level LOGIC.md -> node-level override (wins)
 *
 * When no LOGIC.md exists at any layer, `compile()` returns null and the
 * execution path is byte-for-byte identical to the no-middleware path — the
 * backward-compat guarantee from SDK-03.
 *
 * SERVER-SIDE ONLY — runs inside the BullMQ worker / inline executor.
 */

import { compileStep, type LogicSpec, type CompiledStep, type ExecutionContext, type OnFailAction, type Branch } from '@logic-md/core'
import { loadPluginLogicSpec } from '@/lib/plugins/registry'
import {
  validateOutputContract,
  buildJsonSchemaFromContractFields,
  type ContractValidationResult,
} from '@/lib/execution/contract-validator'
import { CircuitBreaker } from '@/lib/execution/circuit-breaker'
import type { QualityGateResult, QualityGateRunnerOpts } from '@/lib/execution/quality-gate-runner'
import type { ExecutionEvent } from '@/types/execution'

// ---------------------------------------------------------------------------
// Duration parsing helper
// ---------------------------------------------------------------------------

/**
 * Parses a simple duration string to milliseconds.
 * Supports: ms, s, m, h. Falls back to 30s on unrecognized format.
 */
function parseDurationToMs(duration: string): number {
  const match = duration.match(/^(\d+)(ms|s|m|h)$/)
  if (!match) return 30000 // default 30s
  const value = parseInt(match[1]!, 10)
  switch (match[2]) {
    case 'ms': return value
    case 's':  return value * 1000
    case 'm':  return value * 60 * 1000
    case 'h':  return value * 60 * 60 * 1000
    default:   return 30000
  }
}

// ---------------------------------------------------------------------------
// Deep merge helper
// ---------------------------------------------------------------------------

/**
 * Deep-merges two plain objects. Overlay wins on conflict.
 * Arrays are replaced in full (no concatenation — per user decision).
 * Primitives: overlay value wins if defined.
 */
function deepMerge(
  base: Record<string, unknown>,
  overlay: Record<string, unknown>
): Record<string, unknown> {
  const result: Record<string, unknown> = { ...base }

  for (const key of Object.keys(overlay)) {
    const baseVal = base[key]
    const overlayVal = overlay[key]

    if (
      overlayVal !== null &&
      typeof overlayVal === 'object' &&
      !Array.isArray(overlayVal) &&
      baseVal !== null &&
      typeof baseVal === 'object' &&
      !Array.isArray(baseVal)
    ) {
      // Both values are plain objects — recurse
      result[key] = deepMerge(
        baseVal as Record<string, unknown>,
        overlayVal as Record<string, unknown>
      )
    } else {
      // Array or primitive: overlay replaces entirely
      result[key] = overlayVal
    }
  }

  return result
}

// ---------------------------------------------------------------------------
// LogicMiddleware
// ---------------------------------------------------------------------------

/**
 * Instantiated once per workflow run. Carries the workflow-level LogicSpec
 * as the base layer for the three-layer merge cascade.
 *
 * Usage:
 *   const middleware = new LogicMiddleware(canvas.logicConfig)
 *   // ...for each node:
 *   const compiled = await middleware.compile(pluginId, nodeLogicConfig)
 *   if (compiled) systemPrompt += '\n\n' + compiled.systemPromptSegment
 */
// Canonical example scaffolds live at src/lib/logic/examples/ and are surfaced
// to users via LoadExampleDropdown in the Logic Configuration section of the
// node Advanced Settings dialog. Server pipeline below is independent of those
// examples — they produce identical LogicSpec objects.
export class LogicMiddleware {
  private readonly workflowLogicConfig: LogicSpec | undefined
  /** Cache of merged specs keyed by pluginId — avoids redundant merges within a run */
  private readonly mergedSpecCache = new Map<string, LogicSpec | null>()
  /** Per-node circuit breakers keyed by nodeId — instantiated lazily */
  private readonly circuitBreakers = new Map<string, CircuitBreaker>()

  constructor(workflowLogicConfig?: LogicSpec) {
    this.workflowLogicConfig = workflowLogicConfig
  }

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  /**
   * Performs the three-layer deep merge and returns the merged LogicSpec, or
   * null when all three layers are absent (SDK-03: no-op path).
   *
   * Results are cached by pluginId so compile() and validateOutput() share the
   * same merged spec without duplicating the filesystem load.
   *
   * NOTE: node-level config is NOT included in the cache key intentionally —
   * per-node overrides are uncommon and cache invalidation complexity is not
   * worth the marginal gain. When nodeLogicConfig is provided, the cache is
   * bypassed for that call.
   */
  async getMergedSpec(
    pluginId: string,
    nodeLogicConfig: LogicSpec | undefined
  ): Promise<LogicSpec | null> {
    // Bypass cache when a node-level override is present (rare path)
    const useCache = !nodeLogicConfig

    if (useCache && this.mergedSpecCache.has(pluginId)) {
      return this.mergedSpecCache.get(pluginId)!
    }

    // Layer 2: Load plugin-level LOGIC.md from filesystem
    const pluginLogicSpec = await loadPluginLogicSpec(pluginId)

    // If all three layers are absent, no merged spec (SDK-03)
    if (!this.workflowLogicConfig && !pluginLogicSpec && !nodeLogicConfig) {
      if (useCache) this.mergedSpecCache.set(pluginId, null)
      return null
    }

    // Three-layer deep merge: workflow <- plugin <- node
    let merged: Record<string, unknown> = {}

    if (this.workflowLogicConfig) {
      merged = deepMerge(merged, this.workflowLogicConfig as unknown as Record<string, unknown>)
    }
    if (pluginLogicSpec) {
      merged = deepMerge(merged, pluginLogicSpec as unknown as Record<string, unknown>)
    }
    if (nodeLogicConfig) {
      merged = deepMerge(merged, nodeLogicConfig as unknown as Record<string, unknown>)
    }

    const mergedSpec = merged as unknown as LogicSpec

    if (useCache) this.mergedSpecCache.set(pluginId, mergedSpec)
    return mergedSpec
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------

  /**
   * Compiles a reasoning scaffold for a single node execution.
   *
   * Performs the three-layer merge:
   *   1. Workflow-level config (this.workflowLogicConfig) — broadest
   *   2. Plugin-level LOGIC.md (loadPluginLogicSpec) — narrows
   *   3. Node-level config (nodeLogicConfig param) — most specific wins
   *
   * Returns null when NO layer has a LogicSpec — execution is unchanged.
   * Returns null on any compile error — middleware never crashes execution.
   *
   * @param pluginId      - The plugin ID for the executing node
   * @param nodeLogicConfig - Optional per-node LogicSpec override from SpecialistNodeData
   */
  async compile(
    pluginId: string,
    nodeLogicConfig?: LogicSpec
  ): Promise<CompiledStep | null> {
    try {
      const mergedSpec = await this.getMergedSpec(pluginId, nodeLogicConfig)

      if (!mergedSpec) {
        return null
      }

      // Determine step name to compile
      let stepName: string
      const stepKeys = mergedSpec.steps ? Object.keys(mergedSpec.steps) : []

      if (stepKeys.length > 0) {
        // Use the first step key from the merged spec
        stepName = stepKeys[0]!
      } else {
        // No steps defined — synthesize a single-step spec so we can still
        // compile the reasoning strategy preamble (e.g. "cot", "react").
        stepName = '__synthetic__'
        mergedSpec.steps = {
          [stepName]: {
            description: mergedSpec.description ?? mergedSpec.name,
            instructions: mergedSpec.reasoning
              ? `Apply ${mergedSpec.reasoning.strategy} reasoning strategy.`
              : undefined,
          },
        }
      }

      // Tell the model about the contract it will be judged against.
      //
      // @logic-md/core only renders the "your response must be valid JSON
      // matching this schema" section from steps.<name>.output_schema, but a
      // contract is declared at spec.contracts.outputs — which is what
      // validateOutput() enforces. Nothing bridged the two, so every node with
      // a declared contract asked the model for prose and then rejected that
      // prose with "Output contract violation: _root: Output is not valid
      // JSON". That failed deterministically on every model tried.
      //
      // Deriving output_schema from contracts.outputs with the SAME builder the
      // validator uses makes prompt and check agree by construction. Skipped
      // when the step already declares its own output_schema (explicit wins),
      // and idempotent, which matters because mergedSpec is cached per plugin.
      const outputs = mergedSpec.contracts?.outputs
      const compiledStepDef = mergedSpec.steps?.[stepName]
      if (compiledStepDef && !compiledStepDef.output_schema && outputs && outputs.length > 0) {
        compiledStepDef.output_schema = buildJsonSchemaFromContractFields(
          outputs
        ) as NonNullable<typeof compiledStepDef.output_schema>
      }

      // Build execution context
      const executionContext: ExecutionContext = {
        currentStep: stepName,
        previousOutputs: {},
        input: null,
        attemptNumber: 1,
        branchReason: null,
        previousFailureReason: null,
      }

      // Compile the step — pure function, no I/O
      return compileStep(mergedSpec, stepName, executionContext)
    } catch (err) {
      console.warn(
        `[logic-middleware] compile() failed for plugin "${pluginId}", proceeding without scaffold:`,
        err instanceof Error ? err.message : err
      )
      return null
    }
  }

  /**
   * Validates LLM output against the merged LogicSpec's contract output schema.
   * Returns null when no contract exists (no validation needed).
   * Returns ContractValidationResult when a contract is declared.
   *
   * Uses the same merged spec computed by getMergedSpec() — call after compile()
   * to benefit from the spec cache (no extra filesystem I/O).
   *
   * Performance: < 50ms — pure ajv schema comparison, no LLM call.
   *
   * @param pluginId        - The plugin ID for the executing node
   * @param nodeLogicConfig - Optional per-node LogicSpec override from SpecialistNodeData
   * @param output          - Raw LLM response text to validate
   */
  async validateOutput(
    pluginId: string,
    nodeLogicConfig: LogicSpec | undefined,
    output: string
  ): Promise<ContractValidationResult | null> {
    try {
      const mergedSpec = await this.getMergedSpec(pluginId, nodeLogicConfig)

      // No merged spec or no output contracts declared → null (no validation)
      if (!mergedSpec || !mergedSpec.contracts?.outputs || mergedSpec.contracts.outputs.length === 0) {
        return null
      }

      return validateOutputContract(output, mergedSpec)
    } catch (err) {
      console.warn(
        `[logic-middleware] validateOutput() failed for plugin "${pluginId}", skipping contract validation:`,
        err instanceof Error ? err.message : err
      )
      return null
    }
  }

  // ---------------------------------------------------------------------------
  // Quality gate and circuit breaker API
  // ---------------------------------------------------------------------------

  /**
   * Gets or creates a circuit breaker for the given nodeId.
   * Circuit breaker config is extracted from the merged spec's fallback section.
   * Defaults: maxFailures = 3, cooldownMs = 30000 (30s).
   */
  private getCircuitBreaker(nodeId: string, mergedSpec: LogicSpec): CircuitBreaker {
    if (this.circuitBreakers.has(nodeId)) {
      return this.circuitBreakers.get(nodeId)!
    }
    const cbConfig = (mergedSpec.fallback as unknown as Record<string, unknown>)?.circuit_breaker as Record<string, unknown> | undefined
    const maxFailures = (cbConfig?.max_failures as number | undefined) ?? 3
    const cooldownMs = parseDurationToMs((cbConfig?.cooldown as string | undefined) ?? '30s')
    const breaker = new CircuitBreaker({ maxFailures, cooldownMs })
    this.circuitBreakers.set(nodeId, breaker)
    return breaker
  }

  /**
   * Builds QualityGateRunnerOpts from a CompiledStep and merged LogicSpec.
   * Returns null when no quality gates exist (no enforcement needed).
   *
   * Call this after compile() — the merged spec is already cached, so
   * there is no extra filesystem I/O.
   *
   * @param nodeId      - Node ID for circuit breaker keying and event emission
   * @param compiled    - CompiledStep from compile()
   * @param mergedSpec  - Merged LogicSpec from getMergedSpec()
   * @param onEvent     - SSE event emission callback
   */
  getQualityGateOpts(
    nodeId: string,
    compiled: CompiledStep,
    mergedSpec: LogicSpec,
    onEvent: (event: ExecutionEvent) => Promise<void>
  ): QualityGateRunnerOpts | null {
    // Only enforce when there are actual gates to check
    if (compiled.qualityGates.length === 0) return null

    // Build gate metadata from the spec's quality_gates section.
    // The compiled validators are ordered: step verification first, then pre_output gates.
    const gateMeta: Array<{ name: string; onFail: OnFailAction }> = []

    // Step verification gate (first in compiled.qualityGates when present)
    const stepName = compiled.metadata.stepName
    const step = mergedSpec.steps?.[stepName]
    if (step?.verification) {
      gateMeta.push({
        name: step.verification.on_fail_message ?? 'step-verification',
        onFail: step.verification.on_fail,
      })
    }

    // Pre-output quality gates
    const specGates = mergedSpec.quality_gates
    if (specGates?.pre_output) {
      for (const gate of specGates.pre_output) {
        gateMeta.push({
          name: gate.name,
          onFail: gate.on_fail ?? 'retry',
        })
      }
    }

    // Pad gateMeta to match compiled.qualityGates length if needed (defensive)
    while (gateMeta.length < compiled.qualityGates.length) {
      gateMeta.push({ name: `gate-${gateMeta.length}`, onFail: 'retry' })
    }

    return {
      gates: compiled.qualityGates,
      gateMeta,
      retryPolicy: compiled.retryPolicy,
      circuitBreaker: this.getCircuitBreaker(nodeId, mergedSpec),
      nodeId,
      onEvent,
    }
  }

  /**
   * Extracts trace-relevant metadata from a compiled step and merged LogicSpec.
   *
   * Returns the reasoning strategy and available branches for the compiled step,
   * allowing the trace collector to record branch decisions with full context.
   *
   * Call this after compile() — the merged spec is served from cache (no extra I/O).
   *
   * @param compiled    - CompiledStep from compile()
   * @param mergedSpec  - Merged LogicSpec from getMergedSpec()
   */
  getTraceMetadata(
    compiled: CompiledStep,
    mergedSpec: LogicSpec
  ): {
    strategy: string | null
    availableBranches: Branch[]
  } {
    const strategy = mergedSpec.reasoning?.strategy ?? null
    const stepName = compiled.metadata.stepName
    const step = mergedSpec.steps?.[stepName]
    const availableBranches = step?.branches ?? []
    return { strategy, availableBranches }
  }
}

// Re-export QualityGateResult for consumers
export type { QualityGateResult, QualityGateRunnerOpts }
