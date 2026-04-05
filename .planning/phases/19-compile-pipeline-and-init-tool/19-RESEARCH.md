# Phase 19: Compile Pipeline and Init Tool - Research

**Researched:** 2026-04-05
**Domain:** @logic-md/core compiler API, MCP tool registration, path traversal security, template scaffolding
**Confidence:** HIGH

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| TOOL-04 | `logic_md_compile_step` accepts `{ file_path?, content?, step_name, context? }` and returns `{ systemPromptSegment, outputSchema?, qualityGates[], tokenEstimate }` | `@logic-md/core` exports `compileStep(spec, stepName, context): CompiledStep` — pure function, no I/O. The MCP tool must pipeline parse → validate → compile internally before calling it. |
| TOOL-05 | `logic_md_compile_workflow` accepts `{ file_path?, content?, context? }` and returns `{ executionPlan[], globalGates[], fallbackPolicy? }` | `@logic-md/core` exports `compileWorkflow(spec, context): CompiledWorkflow` — same pipeline pattern. Returns structured `CompiledWorkflow` with `steps[]`, `dagLevels[][]`, `globalQualityGates[]`, `fallbackPolicy`. |
| TOOL-06 | `logic_md_init` accepts `{ template, name?, description? }` and returns `{ content, template_used }` | Template loading already exists in `list-templates.ts` pattern. CLI `init.ts` has frontmatter parsing/reconstruction logic that can be adapted. No file writing — returns content string only. Path guard applies to template directory read. |
| TOOL-08 | All tools that accept `file_path` read files scoped to working directory only (path traversal prevention) | `guardPath()` already implemented in `src/security/path-guard.ts`. Compile tools use the same `content` / `file_path` dispatch pattern established by parse/validate/lint. |
| TOOL-11 | Compile tools internally pipeline parse → validate → compile (callers send raw content, not pre-parsed specs) | `parse()` then `validate()` then `compileStep()`/`compileWorkflow()` must be chained inside the tool handler. If parse fails, return `isError:true`. If validate fails, return `isError:true`. Only then call compile. |
| TEST-03 | Path traversal prevention tested with symlink and `../` attack vectors | `guardPath()` already handles both. Tests need: (1) `../` escape attempt, (2) symlink-to-outside-cwd attempt. Node.js `fs.symlink()` in test setup creates the symlink. Tests use `tmp` directory scoped to test run. |
</phase_requirements>

---

## Summary

Phase 19 adds three new MCP tools to `packages/mcp/src/tools/`: `compile_step`, `compile_workflow`, and `init`. All infrastructure already exists — the path guard, tool registration pattern, config module, and `@logic-md/core` compiler functions are fully implemented. This phase is purely additive: write three new tool files, register them in `tools/index.ts`, update the integration test count assertions, and add tests for the new tools plus TEST-03 path traversal tests.

The compile tools follow the exact same `content` / `file_path` dispatch pattern established in Phase 18. The internal pipeline is `parse()` → `validate()` → `compileStep()` or `compileWorkflow()`. The `@logic-md/core` compiler functions are pure — no I/O, no side effects. The only complexity is constructing the `ExecutionContext` / `WorkflowContext` objects from the optional `context` input parameter, applying sensible defaults for all fields.

The `init` tool is different in character — it accepts a `template` name (not file_path/content), reads a template from the configured `templatesDir`, optionally patches the frontmatter `name` and `description` fields, and returns the content string. No file is written to disk (MCP tools should not have side effects by default). The `guardPath()` check is not needed for `init` because the template directory is controlled by the server config, not user-supplied paths.

**Primary recommendation:** Implement in this order: (1) `compile_step` tool, (2) `compile_workflow` tool, (3) `init` tool, (4) register all three in `tools/index.ts`, (5) extend `server.test.mjs` with new tool tests and TEST-03 path traversal tests. Update the `tools/list returns exactly 4 tools` assertion to `7 tools`.

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@logic-md/core` | workspace `*` (bundled) | `compileStep()`, `compileWorkflow()`, `estimateTokens()`, `parse()`, `validate()` | All compiler logic is already in core; no custom implementation needed |
| `@modelcontextprotocol/sdk` | 1.29.0 (already installed) | `McpServer.registerTool()` | Same registration API used in all Phase 18 tools |
| `zod` | ^4.3.6 (already installed) | Tool input schema validation | SDK v1.29.0 Zod v4 integration; already in deps |
| `node:fs/promises` | built-in | `readFile()` for `file_path` branch | Same pattern as parse/validate/lint |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `node:fs` | built-in | `readdirSync` / `readFileSync` for template list in `init` | Template directory is read synchronously at tool call time (same as `list-templates.ts`) |
| `node:test` + `node:assert` | built-in | Integration test runner | Existing test framework — `server.test.mjs` pattern; no new dep |
| `node:fs` (symlink creation) | built-in | `fs.symlinkSync()` for TEST-03 symlink attack vector | Only needed in test setup |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| parse → validate → compile pipeline in each tool | Expose a pre-parsed spec input | Requiring callers to pre-parse defeats MCP's self-contained tool design; raw content is simpler for LLM callers |
| Returning `QualityGateValidator` functions in `compile_step` | Serializing gate expressions as strings | Functions are not JSON-serializable; the MCP response must serialize to text. Gate validator functions must be summarized or omitted from the wire format — return `qualityGates: string[]` (the check expressions) instead |
| `init` writing to disk | Returning content only | Tools that write files have destructive side effects — violates `readOnlyHint`. Return content string; caller decides what to do with it |

**Installation:**
```bash
# No new npm packages required — all deps already in packages/mcp/package.json
```

---

## Architecture Patterns

### Recommended Project Structure (Phase 19 additions)
```
packages/mcp/src/
├── tools/
│   ├── index.ts              # Update: register compile_step, compile_workflow, init
│   ├── parse.ts              # existing
│   ├── validate.ts           # existing
│   ├── lint.ts               # existing
│   ├── list-templates.ts     # existing
│   ├── compile-step.ts       # NEW — logic_md_compile_step tool
│   ├── compile-workflow.ts   # NEW — logic_md_compile_workflow tool
│   └── init.ts               # NEW — logic_md_init tool
packages/mcp/tests/
└── server.test.mjs           # Update: tool count 4→7, new tool tests, TEST-03 path traversal
```

### Pattern 1: Content/file_path dispatch with parse→validate→compile pipeline

**What:** All compile tools use identical preamble: resolve source string from `content` or `file_path`, then pipe through `parse()` → `validate()` → compile function.

**When to use:** For any tool that accepts a LOGIC.md document and produces derived output.

**Example (compile_step):**
```typescript
// Source: inferred from packages/mcp/src/tools/lint.ts Phase 18 pattern
import { readFile } from 'node:fs/promises'
import { parse, validate, compileStep } from '@logic-md/core'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { guardPath } from '../security/path-guard.js'

export function registerCompileStepTool(server: McpServer): void {
  server.registerTool(
    'logic_md_compile_step',
    {
      description: 'Compile a single named step from a LOGIC.md spec into an executable form with system prompt segment, output schema, and quality gates.',
      inputSchema: {
        content: z.string().optional().describe('LOGIC.md content to compile directly'),
        file_path: z.string().optional().describe('Path to a LOGIC.md file (must be within working directory)'),
        step_name: z.string().describe('Name of the step to compile'),
        context: z.object({
          currentStep: z.string().optional(),
          previousOutputs: z.record(z.unknown()).optional(),
          input: z.unknown().optional(),
          attemptNumber: z.number().optional(),
          branchReason: z.string().nullable().optional(),
          previousFailureReason: z.string().nullable().optional(),
        }).optional().describe('Execution context for compilation'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ content, file_path, step_name, context }) => {
      // 1. Resolve source
      let source: string
      if (content !== undefined) {
        source = content
      } else if (file_path !== undefined) {
        const guard = await guardPath(file_path)
        if (!guard.allowed) {
          return { isError: true, content: [{ type: 'text' as const, text: guard.reason ?? 'Path not allowed' }] }
        }
        try {
          source = await readFile(guard.resolved, 'utf8')
        } catch (err) {
          return { isError: true, content: [{ type: 'text' as const, text: `Failed to read file: ${err instanceof Error ? err.message : String(err)}` }] }
        }
      } else {
        return { isError: true, content: [{ type: 'text' as const, text: 'Either content or file_path is required' }] }
      }

      // 2. Parse
      const parseResult = parse(source)
      if (!parseResult.ok) {
        return { isError: true, content: [{ type: 'text' as const, text: `Parse failed: ${parseResult.errors.map(e => e.message).join('; ')}` }] }
      }

      // 3. Validate
      const validateResult = validate(source)
      if (!validateResult.ok) {
        return { isError: true, content: [{ type: 'text' as const, text: `Validation failed: ${validateResult.errors.map(e => e.message).join('; ')}` }] }
      }

      // 4. Build ExecutionContext with defaults
      const execContext = {
        currentStep: context?.currentStep ?? step_name,
        previousOutputs: context?.previousOutputs ?? {},
        input: context?.input ?? null,
        attemptNumber: context?.attemptNumber ?? 1,
        branchReason: context?.branchReason ?? null,
        previousFailureReason: context?.previousFailureReason ?? null,
      }

      // 5. Compile — may throw CompilerError
      let compiled
      try {
        compiled = compileStep(parseResult.data, step_name, execContext)
      } catch (err) {
        return { isError: true, content: [{ type: 'text' as const, text: err instanceof Error ? err.message : String(err) }] }
      }

      // 6. Serialize (QualityGateValidator functions are NOT serializable — omit/summarize)
      return {
        content: [{
          type: 'text' as const,
          text: JSON.stringify({
            systemPromptSegment: compiled.systemPromptSegment,
            outputSchema: compiled.outputSchema,
            qualityGates: compiled.qualityGates.length, // count only — functions not serializable
            tokenEstimate: Math.ceil(compiled.systemPromptSegment.length / 4),
            tokenWarning: compiled.tokenWarning,
            metadata: compiled.metadata,
          }, null, 2),
        }],
      }
    }
  )
}
```

### Pattern 2: compile_workflow — same pipeline, different output shape

**What:** `compileWorkflow()` returns a `CompiledWorkflow` with `steps[]`, `dagLevels[][]`, `globalQualityGates[]`, `fallbackPolicy`. Steps contain `QualityGateValidator[]` which are not serializable — serialize as count, not array of functions.

**WorkflowContext required fields** (from `packages/logic-md-core/dist/types.d.ts`):
```typescript
interface WorkflowContext extends ExecutionContext {
  totalSteps: number      // set from spec.steps count after parse
  completedSteps: string[] // default: []
  dagLevels: string[][]   // default: [] (filled by compiler internally)
}
```

**Serialized output shape for `logic_md_compile_workflow`:**
```json
{
  "executionPlan": [
    {
      "stepName": "string",
      "dagLevel": 0,
      "systemPromptSegment": "string",
      "outputSchema": null,
      "qualityGates": 0,
      "tokenEstimate": 0
    }
  ],
  "dagLevels": [["step1"], ["step2", "step3"]],
  "globalGates": 0,
  "fallbackPolicy": null,
  "metadata": { "name": "...", "totalSteps": 2, "totalLevels": 2 }
}
```

### Pattern 3: init tool — template load + frontmatter patch

**What:** Load a template by name from `config.templatesDir`, optionally patch `name` and `description` in the YAML frontmatter, return content string.

**Key design:** No path traversal risk — template names are validated against the directory listing (same pattern as `list-templates.ts`). No user-supplied path. No `guardPath()` needed.

**Frontmatter patching:** Minimal approach — use `yaml` package (already a dep of `@logic-md/core`, externalized in tsup) or simple regex/string replacement. The CLI uses full `yaml` parse+stringify. For MCP, simpler approach: use `@logic-md/core`'s `parse()` to extract the spec, modify `spec.name` / `spec.description`, then re-serialize via the `yaml` package. BUT `yaml` is external — import via `createRequire` is not needed since `packages/mcp` already externalizes `yaml` in `tsup.config.ts`, meaning `import yaml from 'yaml'` works at runtime.

**Example skeleton for `logic_md_init`:**
```typescript
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { config } from '../config.js'

export function registerInitTool(server: McpServer): void {
  server.registerTool(
    'logic_md_init',
    {
      description: 'Generate a new LOGIC.md file from a template. Returns the file content as a string.',
      inputSchema: {
        template: z.string().describe('Template name (use logic_md_list_templates to see available templates)'),
        name: z.string().optional().describe('Agent name to substitute in the generated file'),
        description: z.string().optional().describe('Agent description to substitute in the generated file'),
      },
      // Note: NOT readOnlyHint — while this doesn't write files, it generates content
      // Actually: it IS read-only from the server's perspective (no writes), mark readOnlyHint: true
      annotations: { readOnlyHint: true },
    },
    async ({ template, name, description }) => {
      // 1. Validate template name against available templates
      let files: string[]
      try {
        files = readdirSync(config.templatesDir).filter(f => f.endsWith('.logic.md'))
      } catch {
        return { isError: true, content: [{ type: 'text' as const, text: 'Templates directory not found' }] }
      }
      const available = files.map(f => f.replace(/\.logic\.md$/, ''))
      if (!available.includes(template)) {
        return { isError: true, content: [{ type: 'text' as const, text: `Unknown template "${template}". Available: ${available.join(', ')}` }] }
      }

      // 2. Load template content
      let content: string
      try {
        content = readFileSync(join(config.templatesDir, `${template}.logic.md`), 'utf8')
      } catch (err) {
        return { isError: true, content: [{ type: 'text' as const, text: `Failed to read template: ${err instanceof Error ? err.message : String(err)}` }] }
      }

      // 3. Patch frontmatter if name or description provided
      if (name || description) {
        content = patchFrontmatter(content, { name, description })
      }

      return {
        content: [{ type: 'text' as const, text: JSON.stringify({ content, template_used: template }, null, 2) }],
      }
    }
  )
}
```

### Anti-Patterns to Avoid
- **Returning QualityGateValidator functions over the wire:** Functions are not JSON-serializable. Return the `qualityGates.length` count and/or the gate check expression strings instead.
- **Calling `validate()` twice (once in parse tool, once in compile tool):** The compile tools call both `parse()` and `validate()` internally as their own pipeline — they don't call each other's MCP tool. The TOOL-11 requirement means the pipeline is within the tool handler.
- **Path guard on template names in `init` tool:** Template names are validated against the directory listing, not resolved as file paths from user input. `guardPath()` is for user-supplied file paths, not server-controlled config paths.
- **Throwing from compile functions:** `compileStep()` throws `CompilerError` when step name not found or spec has no steps. Wrap in `try/catch` and return `isError: true`.
- **Using `validate()` result's `.data` (it doesn't have one):** `ValidationResult` is `{ ok: true, data: LogicSpec }` or `{ ok: false, errors }`. On success, `data` is the typed spec — but `parse()` already gives you the spec via `ParseResult`. In the pipeline: use `parseResult.data` (already the typed spec) and call `validate(source)` only to check for errors.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Compiler logic | Custom step-to-prompt converter | `@logic-md/core` `compileStep()` / `compileWorkflow()` | Already implements DAG resolution, branch context, retry context, quality gates, token estimation |
| Token counting | Custom tokenizer | `estimateTokens()` from `@logic-md/core` | Already used by `compileStep()` internally; exposes `tokenWarning` on result |
| YAML frontmatter parsing | Custom YAML parser | `yaml` package (already external dep, always available at runtime) | Same approach as CLI `init.ts` |
| Template discovery | Custom glob | `readdirSync(config.templatesDir)` filtering `.logic.md` | Same pattern as `list-templates.ts` — already proven |
| Path traversal guard | Custom string check | `guardPath()` from `src/security/path-guard.ts` | Already implements two-step realpath guard (CVE-2025-53109/53110) |

---

## Common Pitfalls

### Pitfall 1: QualityGateValidator functions not JSON-serializable
**What goes wrong:** `CompiledStep.qualityGates` is `QualityGateValidator[]` — an array of functions. Passing this to `JSON.stringify()` drops the array entries silently (functions become `undefined`).
**Why it happens:** The core compiler returns runtime-executable validators for use in actual agent execution, not for wire transmission.
**How to avoid:** Serialize `qualityGates` as the count (`compiled.qualityGates.length`) or as the raw check expression strings. The REQUIREMENTS spec says `qualityGates[]` in the return — treat this as an array of descriptive strings, not the actual validator functions. Check how the test verifies the shape to pick the right representation.
**Warning signs:** Test assertions on `parsed.qualityGates` being an array fail because the array is empty after JSON round-trip.

### Pitfall 2: WorkflowContext has more required fields than ExecutionContext
**What goes wrong:** `compileWorkflow()` requires `WorkflowContext` which extends `ExecutionContext` with `totalSteps`, `completedSteps`, `dagLevels`. If you only pass `ExecutionContext`, TypeScript will error.
**Why it happens:** `WorkflowContext` is needed for the workflow-level compilation context.
**How to avoid:** Build `WorkflowContext` with defaults: `totalSteps = Object.keys(parseResult.data.steps ?? {}).length`, `completedSteps = []`, `dagLevels = []`.
**Warning signs:** TypeScript compile error: "Argument of type '...' is not assignable to parameter of type 'WorkflowContext'".

### Pitfall 3: `compileStep()` throws on missing step name
**What goes wrong:** If the `step_name` input does not match any step in the parsed spec, `compileStep()` throws `CompilerError`. Without a try/catch, this becomes an unhandled exception in the async tool handler.
**Why it happens:** `compileStep()` is designed as a pure function with throw-on-invalid-input semantics.
**How to avoid:** Wrap the `compileStep()`/`compileWorkflow()` calls in `try { } catch (err) { return { isError: true, ... } }`.
**Warning signs:** Unhandled promise rejection in test output.

### Pitfall 4: `validate()` called with source string, not spec object
**What goes wrong:** `validate()` from `@logic-md/core` takes a source string (not a `LogicSpec` object). Looking at the type signature: `validate(source: string): ValidationResult`. If you pass `parseResult.data` instead of `source`, you get a type error.
**Why it happens:** `validate()` parses internally (re-parses the source), it doesn't accept a pre-parsed spec.
**How to avoid:** Keep `source` string in scope and pass it to both `parse(source)` and `validate(source)`.
**Warning signs:** TypeScript error on `validate()` argument type.

### Pitfall 5: `init` tool returning `content` field conflicts with MCP content array
**What goes wrong:** The `init` tool returns `{ content: string, template_used: string }` as the tool output payload — but MCP tool responses also use a `content` field (the array of content items). If you accidentally put the payload directly as the return value instead of wrapping it in the MCP response envelope, you get malformed responses.
**Why it happens:** Naming collision between the MCP protocol's `content` field and the TOOL-06 spec's return `content` field.
**How to avoid:** Always wrap: `return { content: [{ type: 'text', text: JSON.stringify({ content: templateContent, template_used: template }) }] }`. The inner `content` is the payload, the outer `content` is the MCP envelope.
**Warning signs:** Client receives `undefined` or malformed JSON from `logic_md_init`.

### Pitfall 6: Tool count assertion in existing tests
**What goes wrong:** `server.test.mjs` has `assert.strictEqual(result.tools.length, 4, 'should have 4 tools registered')`. Adding 3 new tools without updating this assertion makes tests fail.
**Why it happens:** Phase 18 hardcoded `4` — Phase 19 adds 3 more.
**How to avoid:** Update to `7` and add the three new tool names to the `names.includes()` assertions.
**Warning signs:** Test failure: "AssertionError: Expected 7 to equal 4".

---

## Code Examples

Verified patterns from existing codebase:

### ExecutionContext construction with defaults
```typescript
// Source: packages/logic-md-core/dist/types.d.ts (WorkflowContext interface)
const execContext: WorkflowContext = {
  currentStep: context?.currentStep ?? step_name,
  previousOutputs: context?.previousOutputs ?? {},
  input: context?.input ?? null,
  attemptNumber: context?.attemptNumber ?? 1,
  branchReason: context?.branchReason ?? null,
  previousFailureReason: context?.previousFailureReason ?? null,
  // WorkflowContext extras:
  totalSteps: Object.keys(parseResult.data.steps ?? {}).length,
  completedSteps: context?.completedSteps ?? [],
  dagLevels: context?.dagLevels ?? [],
}
```

### Serializing CompiledWorkflow for wire transport
```typescript
// Source: packages/logic-md-core/dist/types.d.ts (CompiledWorkflow, CompiledStep interfaces)
const executionPlan = compiled.steps.map(step => ({
  stepName: step.metadata.stepName,
  dagLevel: step.metadata.dagLevel,
  systemPromptSegment: step.systemPromptSegment,
  outputSchema: step.outputSchema,
  qualityGates: step.qualityGates.length,  // functions are not serializable
  selfReflection: step.selfReflection,
  retryPolicy: step.retryPolicy,
  tokenWarning: step.tokenWarning,
  metadata: step.metadata,
}))
return {
  content: [{ type: 'text' as const, text: JSON.stringify({
    executionPlan,
    dagLevels: compiled.dagLevels,
    globalGates: compiled.globalQualityGates.length,
    fallbackPolicy: compiled.fallbackPolicy,
    metadata: compiled.metadata,
  }, null, 2) }],
}
```

### TEST-03: Path traversal test with symlink attack
```javascript
// Source: Based on guardPath implementation in src/security/path-guard.ts
// and Node.js built-in test patterns from server.test.mjs
import { mkdirSync, symlinkSync, mkdtempSync, rmdirSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

describe('path traversal prevention', () => {
  it('rejects ../ escape attempt', async () => {
    const client = await createTestClient()
    const result = await client.callTool({
      name: 'logic_md_parse',
      arguments: { file_path: '../../../etc/passwd' }
    })
    assert.strictEqual(result.isError, true, 'should reject ../ traversal')
    assert.ok(result.content[0].text.includes('outside working directory'))
  })

  it('rejects symlink pointing outside cwd', async () => {
    // Create a symlink within cwd that points to /tmp (outside)
    const symlinkPath = join(process.cwd(), 'test-symlink-escape.logic.md')
    try {
      symlinkSync('/tmp', symlinkPath)
      const client = await createTestClient()
      const result = await client.callTool({
        name: 'logic_md_parse',
        arguments: { file_path: 'test-symlink-escape.logic.md' }
      })
      assert.strictEqual(result.isError, true, 'should reject symlink escape')
    } finally {
      try { unlinkSync(symlinkPath) } catch {}
    }
  })
})
```

### Registering all tools (updated index.ts)
```typescript
// Source: packages/mcp/src/tools/index.ts (existing pattern, Phase 19 update)
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { registerParseTool } from './parse.js'
import { registerValidateTool } from './validate.js'
import { registerLintTool } from './lint.js'
import { registerListTemplatesTool } from './list-templates.js'
import { registerCompileStepTool } from './compile-step.js'
import { registerCompileWorkflowTool } from './compile-workflow.js'
import { registerInitTool } from './init.js'

export function registerAllTools(server: McpServer): void {
  registerParseTool(server)
  registerValidateTool(server)
  registerLintTool(server)
  registerListTemplatesTool(server)
  registerCompileStepTool(server)
  registerCompileWorkflowTool(server)
  registerInitTool(server)
}
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `compileStep` / `compileWorkflow` did not exist | Implemented in `@logic-md/core` compiler (v1.1 Compiler) | Before this project started | Phase 19 is just wiring existing functions into MCP tools |
| Path guard used string normalization only | Two-step: `path.resolve` + `fs.realpath` | Phase 18 decision (CVE-2025-53109/53110) | Same guard used for all `file_path` inputs in compile tools |
| No init tool in MCP | Phase 19 adds `logic_md_init` | Phase 19 | Enables LLM hosts to scaffold LOGIC.md files without CLI |

---

## Open Questions

1. **`qualityGates` wire format for TOOL-04/TOOL-05**
   - What we know: REQUIREMENTS says `qualityGates[]` in the return type for `compile_step`. `CompiledStep.qualityGates` is `QualityGateValidator[]` (functions).
   - What's unclear: Should `qualityGates[]` be serialized as count, as check expression strings, or as validator metadata objects?
   - Recommendation: Return count + an array of descriptive objects `{ check: string, message?: string }` extracted from the spec's quality gate definitions. This is more useful to MCP callers than a bare count. If check expressions are not easily extractable from the compiled form, fall back to count only.

2. **`tokenEstimate` for TOOL-04 — use `estimateTokens()` or computed from compiled result?**
   - What we know: `CompiledStep` has `tokenWarning` (string, only set when > 2000 tokens). `estimateTokens()` is exported from core: `Math.ceil(text.length / 4)`.
   - What's unclear: REQUIREMENTS says `tokenEstimate` in the return — is this just `Math.ceil(systemPromptSegment.length / 4)` or something else?
   - Recommendation: Call `estimateTokens(compiled.systemPromptSegment)` directly and return as `tokenEstimate`. Also pass through `tokenWarning` from the compiled result.

---

## Sources

### Primary (HIGH confidence)
- `packages/logic-md-core/dist/compiler.d.ts` — `compileStep()`, `compileWorkflow()`, `CompilerError` signatures
- `packages/logic-md-core/dist/types.d.ts` — `ExecutionContext`, `WorkflowContext`, `CompiledStep`, `CompiledWorkflow` interfaces
- `packages/logic-md-core/dist/index.d.ts` — exported API surface
- `packages/mcp/src/tools/lint.ts` — parse→lint pipeline pattern (TOOL-11 analog)
- `packages/mcp/src/security/path-guard.ts` — `guardPath()` implementation
- `packages/mcp/src/tools/list-templates.ts` — template directory access pattern
- `packages/mcp/src/config.ts` — `config.templatesDir` access pattern
- `packages/mcp/tests/server.test.mjs` — InMemoryTransport test harness pattern
- `.planning/STATE.md` — Accumulated decisions including WorkflowContext pre-work note

### Secondary (MEDIUM confidence)
- `packages/cli/src/commands/init.ts` — frontmatter patch pattern (YAML parse + stringify)
- `packages/cli/templates/minimal.logic.md` — example template structure

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all deps already installed, compiler API verified from `.d.ts` and `.js` source
- Architecture: HIGH — follows exact Phase 18 patterns, compiler functions are pure with known signatures
- Pitfalls: HIGH — identified from actual source code inspection (not theoretical)
- TEST-03 approach: HIGH — `guardPath()` implementation inspected, Node.js `fs.symlinkSync` is standard

**Research date:** 2026-04-05
**Valid until:** 2026-05-05 (stable — `@logic-md/core` is a workspace package under our control)
