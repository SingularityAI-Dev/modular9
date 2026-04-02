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

import { compileStep, type LogicSpec, type CompiledStep, type ExecutionContext } from '@logic-md/core'
import { loadPluginLogicSpec } from '@/lib/plugins/registry'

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
export class LogicMiddleware {
  private readonly workflowLogicConfig: LogicSpec | undefined

  constructor(workflowLogicConfig?: LogicSpec) {
    this.workflowLogicConfig = workflowLogicConfig
  }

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
      // Layer 2: Load plugin-level LOGIC.md from filesystem
      const pluginLogicSpec = await loadPluginLogicSpec(pluginId)

      // If all three layers are absent, skip entirely (SDK-03)
      if (!this.workflowLogicConfig && !pluginLogicSpec && !nodeLogicConfig) {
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
}
