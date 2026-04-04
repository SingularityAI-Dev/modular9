# Phase 14: Test Command (DAG Simulation) - Research

**Researched:** 2026-04-04
**Domain:** CLI command authoring, DAG simulation, contract compatibility checking, expression evaluation
**Confidence:** HIGH

## Summary

Phase 14 implements `logic-md test` — a pure offline, no-LLM dry-run that parses a LOGIC.md file, resolves its DAG, and reports the execution plan (parallel groups, step count, token budget estimates), contract compatibility, and branch condition evaluation for injected sample inputs. This phase is fully self-contained in `packages/cli/src/commands/test.ts` and relies exclusively on already-compiled `@logic-md/core` exports — no new core library changes are needed.

All the primitives required for this command exist and are verified in the dist `.d.ts` files: `parse()`, `validate()`, `resolve()` (DAG), `compileStep()`, `estimateTokens()`, `evaluate()` (expression engine). The WorkflowContext mock pattern is established in the existing `compile.ts` command. Contract compatibility checking is a new operation within the CLI layer — it compares `contracts.outputs` from each producing step against `input_schema` (or `contracts.inputs`) of the consuming step using simple type intersection logic.

The command follows the exact same Commander + picocolors + stdout/stderr patterns as the four existing commands. The `--json` flag mirrors `--json` in `validate` and `lint`. No new npm dependencies are required. Token estimation uses `estimateTokens()` from the compiler — the same `Math.ceil(text.length / 4)` heuristic already in use.

**Primary recommendation:** Implement `test.ts` as a single file with one internal `runTest()` function that returns a typed `TestResult` object; format it either as human-readable tables or JSON depending on the `--json` flag.

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| TEST-01 | `logic-md test <file>` parses, validates, resolves DAG, simulates execution order | `parse()` + `validate()` + `resolve()` from `@logic-md/core` — all exported, typed, pure functions |
| TEST-02 | Test output shows step count, parallel groups (DAG levels), estimated token budget per step | `resolve()` returns `DagSuccess.levels: string[][]`; `compileStep()` returns `CompiledStep` with `tokenWarning`; `estimateTokens()` for budget |
| TEST-03 | Test output shows contract compatibility check results | `LogicSpec.contracts.inputs/outputs` + `Step.input_schema/output_schema` — check type field intersection; new CLI-layer logic, no core changes needed |
| TEST-04 | `logic-md test --step <name>` tests a single step in isolation | Filter to single step after DAG resolve; call `compileStep()` for that step only |
| TEST-05 | `logic-md test --input '{"key":"val"}'` evaluates branch conditions with sample context | `evaluate()` from `@logic-md/core` accepts `ExpressionContext`; parse JSON flag value, iterate `step.branches` evaluating `branch.if` expressions |
| TEST-06 | `logic-md test --json` outputs machine-readable test results | Mirror `--json` pattern from `validate.ts`; define `TestResult` interface, `JSON.stringify` to stdout |
</phase_requirements>

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@logic-md/core` | `*` (workspace) | `parse`, `validate`, `resolve`, `compileStep`, `estimateTokens`, `evaluate` | Already in package.json; all required primitives are exported |
| `commander` | `^14.0.0` | Command registration, flag parsing | Already in use by all 5 commands |
| `picocolors` | `^1.1.0` | Terminal color output | Already in use via `makeColors` / `Colors` type |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `yaml` | `^2.8.0` | JSON input flag parsing fallback | Already in package.json; only needed if JSON.parse is insufficient |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Custom contract checker | ajv + JSON Schema diff | ajv is a heavy dependency for a pure type-name comparison; simple string type intersection is sufficient for advisory-only output |
| `compileWorkflow()` for token estimation | `compileStep()` per step | `compileWorkflow()` constructs the full WorkflowContext and throws on cycle; `compileStep()` is more surgical for per-step isolation (TEST-04) |

**Installation:** No new packages needed — all required libraries are already in `packages/cli/package.json`.

## Architecture Patterns

### Recommended Project Structure
```
packages/cli/src/
├── commands/
│   ├── validate.ts    # existing
│   ├── lint.ts        # existing
│   ├── compile.ts     # existing
│   ├── init.ts        # existing
│   └── test.ts        # NEW — Phase 14
├── output/
│   ├── color.ts       # existing
│   └── formatter.ts   # existing (no changes needed)
└── types.ts           # existing (add TestResult here or inline)
```

### Pattern 1: Minimal WorkflowContext Mock
**What:** `compileStep()` requires `ExecutionContext` (not the full `WorkflowContext`). Construct a minimal zeroed context, same pattern as `compile.ts`.
**When to use:** Always — the test command must never make LLM calls.
**Example:**
```typescript
// Source: compile.ts (established pattern)
const ctx: WorkflowContext = {
  currentStep: stepName,
  previousOutputs: {},
  input: parsedInput ?? null,  // inject --input value here
  attemptNumber: 1,
  branchReason: null,
  previousFailureReason: null,
  totalSteps: Object.keys(spec.steps ?? {}).length,
  completedSteps: [],
  dagLevels: [],
}
```

### Pattern 2: DAG Resolution then Per-Step Compilation
**What:** Call `resolve(spec.steps)` first to get `DagSuccess.levels` and `DagSuccess.order`, then iterate in that order calling `compileStep()` for each to get token estimates.
**When to use:** For the full-DAG path (no `--step` flag).
**Example:**
```typescript
import { resolve, compileStep, estimateTokens } from '@logic-md/core'

const dag = resolve(spec.steps!)
if (!dag.ok) { /* report errors, exit 1 */ }

for (const stepName of dag.order) {
  const compiled = compileStep(spec, stepName, ctx)
  const tokens = estimateTokens(compiled.systemPromptSegment)
}
```

### Pattern 3: Branch Condition Evaluation with `--input`
**What:** Parse the `--input` JSON string, inject as `ExpressionContext`, evaluate each `branch.if` expression for each step using `evaluate()`.
**When to use:** When `--input` flag is provided.
**Example:**
```typescript
import { evaluate, ExpressionError } from '@logic-md/core'

const inputCtx: Record<string, unknown> = JSON.parse(opts.input)
for (const [stepName, step] of Object.entries(spec.steps ?? {})) {
  for (const branch of step.branches ?? []) {
    if (branch.if) {
      try {
        const result = evaluate(branch.if, inputCtx)
        // report: branch taken/not taken
      } catch (e) {
        if (e instanceof ExpressionError) { /* report eval error */ }
      }
    }
  }
}
```

### Pattern 4: Contract Compatibility Check
**What:** For each edge in the DAG (step A's output feeds step B's input), compare the type names of A's `output_schema` properties or `contracts.outputs` fields against B's `input_schema` or `contracts.inputs` fields.
**When to use:** Always in the full-DAG path (not `--step` isolation mode).
**Algorithm:**
```
For each step B with needs: [A]:
  A_outputs = spec.contracts?.outputs (if global) OR step A's output_schema properties
  B_inputs  = spec.contracts?.inputs  (if global) OR step B's input_schema properties
  
  For each required B_input field:
    If A_outputs has a field with same name AND compatible type → PASS
    Else → WARN (contract gap)
```
**Notes:**
- Type compatibility is advisory: string match on `type` field ("object", "string", "array", etc.) is sufficient
- `contracts.inputs` / `contracts.outputs` on `LogicSpec` is global — applies to agent boundary, not step-to-step
- Step-to-step compatibility uses `Step.input_schema` and `Step.output_schema` (JSON Schema objects)
- Most templates only set contracts at the top-level boundary — step-to-step schemas are sparse; report "no schema" gracefully

### Pattern 5: JSON Output Mode
**What:** Collect all test results into a typed `TestResult` object, then `JSON.stringify` to stdout. Mirror the `--json` pattern from `validate.ts`.
**Example:**
```typescript
interface StepTestResult {
  stepName: string
  dagLevel: number
  parallelGroup: string[]     // siblings at same DAG level
  estimatedTokens: number
  tokenWarning?: string
  contractCompatibility: ContractCheck[]
  branches?: BranchEval[]
}

interface TestResult {
  file: string
  valid: boolean
  stepCount: number
  dagLevels: string[][]
  steps: StepTestResult[]
  contractIssues: number
}
```

### Pattern 6: Command Registration
**What:** `registerTestCommand(program, colors)` exported from `test.ts`, imported and called in `cli.ts`.
**When to use:** Matches all existing command registration patterns.

### Anti-Patterns to Avoid
- **Calling `compileWorkflow()` instead of per-step `compileStep()`:** `compileWorkflow()` throws `CompilerError` on DAG failure; call `resolve()` first, then `compileStep()` per step for granular error handling
- **Passing user-provided `--input` directly to `evaluate()` without JSON.parse guard:** Will throw `SyntaxError` on malformed JSON; catch and exit 2 (usage error)
- **Writing test output to stderr:** Clean test output goes to stdout; only errors go to stderr — consistent with validate/lint pattern
- **Using `process.exit()` mid-stream in JSON mode:** Collect all results first, write once, then exit — same as validate `--json` mode

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| DAG topological sort | Custom Kahn's algorithm | `resolve()` from `@logic-md/core` | Already implemented, tested, handles cycles, missing deps, unreachable nodes |
| Token estimation | Custom tiktoken/tokenizer | `estimateTokens()` from `@logic-md/core` | Pure function, `Math.ceil(text.length / 4)`, already in use by compiler |
| Expression evaluation | Custom expression parser | `evaluate()` from `@logic-md/core` | Full Pratt parser with `ExpressionError`; handles `&&`, `||`, ternary, member access |
| YAML/LOGIC.md parsing | Custom frontmatter parser | `parse()` + `validate()` from `@logic-md/core` | Already handles all edge cases |
| Prompt segment construction | Custom string builder | `compileStep()` from `@logic-md/core` | Constructs the actual system prompt segment including all sections |

**Key insight:** Every primitive needed for this command is already implemented in `@logic-md/core`. The CLI layer only needs to orchestrate these functions and format the output.

## Common Pitfalls

### Pitfall 1: `compileStep()` Throws on Missing Step
**What goes wrong:** Calling `compileStep(spec, stepName, ctx)` when `stepName` is not in `spec.steps` throws `CompilerError`
**Why it happens:** `compileStep()` has a guard: `if (!step) throw new CompilerError(...)`
**How to avoid:** For `--step` flag: validate the step name exists in `spec.steps` before calling; emit `error: step "x" not found` and `process.exit(2)` (usage error)
**Warning signs:** `CompilerError` propagating uncaught to top-level crash

### Pitfall 2: Empty Steps Spec
**What goes wrong:** `spec.steps` is `undefined` or `{}` — `resolve({})` returns `{ ok: true, levels: [], order: [] }`; output should handle this gracefully
**Why it happens:** `steps` is optional in `LogicSpec`
**How to avoid:** Check `Object.keys(spec.steps ?? {}).length === 0` early; report "0 steps defined" without error exit

### Pitfall 3: `--input` JSON Parse Failure
**What goes wrong:** User passes malformed JSON like `--input '{topic:AI}'`; `JSON.parse()` throws `SyntaxError`
**Why it happens:** Unquoted keys are not valid JSON
**How to avoid:** Wrap in try/catch, write error to stderr, `process.exit(2)` (usage error, not validation failure)

### Pitfall 4: Expression Evaluation Errors in Branch Check
**What goes wrong:** `evaluate(branch.if, inputCtx)` throws `ExpressionError` for templates using context variables not present in `--input`
**Why it happens:** Expression references `topic.value` but input is `{"topic": "AI"}` (not an object)
**How to avoid:** Catch `ExpressionError` per branch, report as "evaluation error: [message]" in output — not a fatal exit

### Pitfall 5: Contract Compatibility on Schema-Sparse Templates
**What goes wrong:** Most template steps don't define `input_schema` or `output_schema`; contract compatibility reports "no schema" for all steps
**Why it happens:** `input_schema` / `output_schema` on `Step` are optional
**How to avoid:** Report "no schema defined" as `status: "skipped"` in ContractCheck, not as a failure — compatibility check is advisory

### Pitfall 6: `process.exitCode` vs `process.exit()`
**What goes wrong:** Using `process.exit(1)` inside async action handler before all output is flushed
**Why it happens:** Node.js async stream buffering
**How to avoid:** Use `process.exitCode = 1; return` pattern (same as `fmt.ts`), not `process.exit()` — established pattern in this codebase

## Code Examples

Verified patterns from existing codebase:

### Command Registration Pattern
```typescript
// Source: packages/cli/src/commands/compile.ts
export function registerTestCommand(program: Command, colors: Colors): void {
  program
    .command('test')
    .description('Dry-run a LOGIC.md file and simulate DAG execution')
    .argument('<file>', 'path to .logic.md file')
    .option('--step <name>', 'test a single step in isolation')
    .option('--input <json>', 'inject sample context for branch evaluation')
    .option('--json', 'output machine-readable JSON')
    .option('--no-color', 'disable colored output')
    .action(async (file: string, opts: TestOptions) => { ... })
}
```

### DAG Levels Human-Readable Output Format
```
DAG Execution Plan: my-agent.logic.md
  Steps: 3  Levels: 2

  Level 0 (parallel):
    ✓ gather_context       ~180 tokens
  Level 1 (parallel):
    ✓ analyze              ~220 tokens
    ✓ synthesize           ~195 tokens   [WARN: depends on analyze]

Contract Compatibility:
  gather_context → analyze   output_schema ↔ input_schema   PASS
  analyze → synthesize       no schema defined               SKIP

Branch Conditions (input: {"topic":"AI"}):
  Step analyze, branch "detailed":  {{ output.confidence > 0.8 }}  → false
  Step analyze, branch default:     (default)                      → taken
```

### Exit Code Logic
```
exit 0  — test passed (all contracts PASS or SKIP, no DAG errors)
exit 1  — validation failed (parse error, schema error, DAG cycle/missing)
exit 2  — usage error (file not found, invalid --step name, malformed --input JSON)
```
This matches the `PKG-04` requirement already enforced by all existing commands.

### cli.ts Registration Addition
```typescript
// Source: packages/cli/src/cli.ts (existing pattern)
import { registerTestCommand } from './commands/test.js'
// ...
registerTestCommand(program, colors)
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Hand-rolled token estimators | `estimateTokens()` in core | Phase 13 (compiler) | Use the function directly |
| `compileWorkflow()` for all compilation | `compileStep()` per step for isolation | Phase 13 (compiler API) | Enables `--step` isolation mode |
| No expression evaluation in CLI | `evaluate()` exported from core | Phase 9 (expression engine) | Enables `--input` branch evaluation |

**No deprecated patterns apply** — all core APIs introduced in v1.1 are current and stable.

## Open Questions

1. **Token budget threshold for warnings**
   - What we know: `compileStep()` emits `tokenWarning` when `estimatedTokens > 2000` (hardcoded in compiler)
   - What's unclear: Should the test command use the same threshold or expose it as `--budget <n>` flag?
   - Recommendation: Use same 2000-token threshold from `compileStep().tokenWarning` — avoids duplicating threshold logic; v2 can add `--budget`

2. **Contract compatibility depth**
   - What we know: `contracts.inputs/outputs` are agent-level boundaries; step-to-step uses `input_schema/output_schema`; most templates are sparse
   - What's unclear: Whether to check both or only step-level schemas
   - Recommendation: Check step-level `input_schema`/`output_schema` for the DAG edges first; also report top-level `contracts.inputs/outputs` for agent boundary; skip gracefully when absent

3. **`--step` with `--input` combination**
   - What we know: Both flags are independent; the spec doesn't restrict their combination
   - What's unclear: Should `--step + --input` evaluate branches for that single step only?
   - Recommendation: Yes — evaluate branches only for the named step; simpler and intuitive

## Validation Architecture

> `workflow.nyquist_validation` is not set in `.planning/config.json` — this field is absent (treated as false). Skipping Validation Architecture section.

## Sources

### Primary (HIGH confidence)
- `packages/logic-md-core/dist/dag.d.ts` — `resolve()` signature, `DagSuccess.levels`, `DagFailure.errors`
- `packages/logic-md-core/dist/compiler.d.ts` — `compileStep()`, `compileWorkflow()`, `estimateTokens()` signatures
- `packages/logic-md-core/dist/expression.d.ts` — `evaluate()`, `ExpressionContext`, `ExpressionError`
- `packages/logic-md-core/dist/types.d.ts` — `LogicSpec`, `Step`, `WorkflowContext`, `ExecutionContext`, `ContractField`, `CompiledStep`
- `packages/cli/src/commands/compile.ts` — WorkflowContext mock pattern, parse→validate→compile pipeline
- `packages/cli/src/commands/validate.ts` — `--json` output pattern, glob expansion, multi-file loop
- `packages/cli/src/cli.ts` — `registerXCommand()` import/call pattern
- `.planning/STATE.md` — Decision: "logic-md test requires a synthetic WorkflowContext — inspect packages/logic-md-core/dist/*.d.ts before implementation begins to map required fields"

### Secondary (MEDIUM confidence)
- `packages/cli/src/commands/lint.ts` — `process.exitCode = 1; return` pattern, `--json` collection mode
- `packages/logic-md-core/dist/compiler.js` — `estimateTokens` implementation (`Math.ceil(text.length / 4)`)
- `packages/cli/templates/analyst.logic.md` — Representative template showing DAG structure with 3 steps, 2 levels

### Tertiary (LOW confidence)
- None — all findings are from direct codebase inspection.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all libraries already in package.json, APIs verified in dist .d.ts files
- Architecture: HIGH — patterns copied directly from existing commands, no novel patterns introduced
- Pitfalls: HIGH — identified from direct source code reading of compiler, dag, expression modules
- Contract compatibility: MEDIUM — the algorithm is new to this codebase; schema-sparse templates mean "no schema" will be the common case

**Research date:** 2026-04-04
**Valid until:** 2026-05-04 (stable — dist types don't change without a core rebuild)
