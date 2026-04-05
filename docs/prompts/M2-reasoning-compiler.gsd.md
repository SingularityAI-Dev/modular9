/gsd:new-milestone

## What
Build the reasoning compiler that transforms a parsed LOGIC.md into injectable prompt segments — the runtime middleware layer between system prompt and user message.

## Context
This is M2 for logic-md (https://github.com/SingleSourceStudios/logic-md, tagged v0.1.0). M1 delivered: parser (parser.ts → ParseSuccess/ParseFailure), validator (validator.ts → ajv), expression engine (expression.ts → Pratt parser, ~570 lines), DAG resolver (dag.ts → Kahn's algorithm with parallel groups via `_dagLevels`), import resolver (imports.ts → namespace merging), and CLI (validate/lint/compile). Types are in types.ts (583 lines, 30+ interfaces, LogicSpec as root type). Schema in schema.json (887 lines, draft-07).

The compiler's job: given a parsed LogicSpec + execution context (current step, previous step outputs, inputs), produce a structured text block ready for injection into an LLM prompt. This is the piece that makes LOGIC.md actually change agent behavior at runtime — everything in M1 was tooling, this is the engine.

New code lives in `packages/core/compiler.ts` with types extending `packages/core/types.ts`. Export from `packages/core/index.ts`. Tests in `packages/core/compiler.test.ts`.

## Success Criteria
- `compileStep(spec: LogicSpec, stepName: string, context: ExecutionContext)` → `CompiledStep`
- `CompiledStep` contains:
  - `systemPromptSegment: string` — formatted text block for injection between system prompt and user message
  - `outputSchema: object | null` — JSON Schema for structured output enforcement (extracted from step's output_schema)
  - `qualityGates: QualityGate[]` — post-processing validation functions compiled from step verification + global quality_gates
  - `selfReflection: { prompt: string, minimumScore: number } | null` — if self_reflection is enabled
  - `retryPolicy: RetryPolicy | null` — compiled from step retry config
  - `metadata: { stepName, dagLevel, branchTaken, attemptNumber, totalSteps }`
- `systemPromptSegment` compilation includes:
  - Reasoning strategy preamble ("You are using ReAct reasoning with max 8 iterations...")
  - Current step instructions (from step.instructions)
  - Branch context if applicable ("This step was reached because: {reason}. Alternative branches were: ...")
  - Retry context if applicable ("This is attempt 2/3. Previous attempt failed because: ...")
  - Output format instructions derived from output_schema ("Your response must be valid JSON matching this schema: ...")
  - Active quality gate descriptions ("Before responding, verify: ...")
  - Confidence requirements ("Target confidence: 0.85. Do not proceed below 0.7.")
- `compileWorkflow(spec: LogicSpec, context: WorkflowContext)` → `CompiledWorkflow`
  - Returns execution plan: ordered steps with parallel groups (reuse dag.ts `_dagLevels`)
  - Each step pre-compiled with `compileStep`
  - Global quality gates and fallback policies attached
- Quality gates compile to executable validator functions: `(output: unknown) => { passed: boolean, message?: string }`
  - Uses expression engine (expression.ts) to evaluate `check` expressions against output
- Token estimation utility: `estimateTokens(text: string) → number` (rough ~4 chars per token)
- Compiled prompt segments stay under 2000 tokens (warn if exceeded)
- All functions are pure — no side effects, no I/O, no LLM calls
- Model-agnostic output — works with any LLM that accepts text prompts
- 90%+ test coverage on compiler module
- Tests cover: linear workflows, branching workflows, retry context, quality gate compilation, self-reflection, parallel step groups, token estimation, edge cases (no steps, single step, missing optional fields)

## Constraints
- Pure functions only — compiler produces text and data structures, never calls LLMs
- Reuse existing modules: expression.ts for gate evaluation, dag.ts for execution ordering, types.ts for all type definitions
- Add new types to types.ts (ExecutionContext, CompiledStep, CompiledWorkflow, QualityGate, RetryPolicy, WorkflowContext)
- Output schema compilation must produce instructions compatible with both JSON mode ("respond with valid JSON") and function-calling mode (raw schema passthrough)
- Keep compiled systemPromptSegment human-readable — it's debugging surface area
- No new dependencies — everything builds on M1's foundation
- Maintain the existing test patterns (vitest, fixtures in __fixtures__/)
- Update packages/core/index.ts barrel exports
- Update CLI compile command to optionally use the new compiler (--step flag to compile a specific step with context)
