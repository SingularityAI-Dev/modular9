import type { CompiledStep, CompiledWorkflow, ExecutionContext, LogicSpec, WorkflowContext } from "./types.js";
/** Error thrown by compiler functions */
export declare class CompilerError extends Error {
    readonly name = "CompilerError";
}
/**
 * Compile a single named step from a LogicSpec into an executable form.
 *
 * Pure function -- no I/O, no side effects.
 */
export declare function compileStep(spec: LogicSpec, stepName: string, context: ExecutionContext): CompiledStep;
/**
 * Compile an entire workflow (all steps + DAG ordering) from a LogicSpec.
 *
 * Pure function -- no I/O, no side effects.
 */
export declare function compileWorkflow(spec: LogicSpec, context: WorkflowContext): CompiledWorkflow;
/**
 * Estimate token count for a text string.
 *
 * Pure function -- no I/O, no side effects.
 */
export declare function estimateTokens(text: string): number;
//# sourceMappingURL=compiler.d.ts.map