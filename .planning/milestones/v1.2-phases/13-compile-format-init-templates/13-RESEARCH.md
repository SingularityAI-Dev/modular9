# Phase 13: Compile, Format, Init, and Templates - Research

**Researched:** 2026-04-03
**Domain:** CLI command implementation — compile, fmt, init with interactive wizard, static templates
**Confidence:** HIGH

## Summary

Phase 13 adds three new commands to the `logic-md` CLI: `compile`, `fmt`, and `init`. All three build directly on the patterns, dependencies, and architectural decisions established in Phase 12. No new external dependencies are required: `yaml` (already in use for lint --fix), `@logic-md/core` (already imported), `commander` (existing), `tinyglobby` (existing), and `node:readline/promises` (Node.js built-in) cover everything.

The compile command is the simplest — it chains the existing `parse` + `validate` + `compileWorkflow` pipeline and writes JSON to stdout. The fmt command reuses the YAML frontmatter parse/stringify pattern established in lint --fix, adds canonical key ordering, and adds a `--check` flag that exits 1 on mismatch. The init command is the most complex, requiring an interactive wizard via `node:readline/promises`, TTY detection, and 10+ static `.logic.md` template files.

One critical packaging concern: template files are static `.logic.md` files stored at `packages/cli/templates/`. The current `package.json` `"files"` field only includes `"dist"`. This must be updated to also include `"templates"` before the init command will work after `npm link` or install. Template paths resolve correctly from `dist/cli.js` using `import.meta.url` → `../templates/` (since tsup bundles everything to a single `dist/cli.js`).

**Primary recommendation:** Implement in three focused tasks — compile command, fmt command, init command + templates — following the `registerXxxCommand(program, colors)` pattern established in Phase 12.

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| CMP-01 | `logic-md compile <file>` outputs compiled workflow as JSON to stdout | `compileWorkflow()` from `@logic-md/core` returns a `CompiledWorkflow` object that `JSON.stringify` handles cleanly (quality gate validators are plain functions but JSON.stringify silently skips them — verified); pipe stdout to file or other tools |
| CMP-02 | Compile validates the file first and fails with exit 1 if invalid | Run `validate()` before `compileWorkflow()`; return errors as validate command does; use `process.exitCode = 1` pattern from validate command |
| FMT-01 | `logic-md fmt <file|glob>` normalizes YAML key order to canonical sequence and 2-space indentation | Verified: parse frontmatter YAML → reorder keys by canonical sequence → `yaml.stringify(doc, { lineWidth: 0, indent: 2 })` → reconstruct file preserving markdown body |
| FMT-02 | `logic-md fmt --check` exits 1 if file is not in canonical format | Verified: canonical transform is deterministic and idempotent; string comparison of canonical vs original triggers exit 1 |
| FMT-03 | Formatted files pass `logic-md validate` without errors | Canonical transform only reorders YAML keys and normalizes indentation — no semantic changes; validated experimentally |
| INIT-01 | `logic-md init` runs interactive wizard prompting agent type, reasoning strategy, contracts, quality gates | Use `node:readline/promises` createInterface; wizard collects: name, description, agent type (template picker), reasoning strategy, add contracts (y/n), add quality gates (y/n), output file path |
| INIT-02 | `logic-md init --template <name>` generates from named template non-interactively | Read matching `.logic.md` from `packages/cli/templates/<name>.logic.md`; substitute name if provided via `--name` flag; write to stdout or `--output` path |
| INIT-03 | `logic-md init` detects non-TTY and exits with usage message instead of hanging | `process.stdin.isTTY !== true` → write usage error to stderr + exit 2; verified `process.stdin.isTTY` is `undefined` (falsy) in piped/CI contexts |
| INIT-04 | 10+ built-in templates: analyst, researcher, reviewer, planner, classifier, generator, validator, summarizer, orchestrator, debugger, extractor, minimal | 12 templates covers the requirement with buffer; each is a complete, self-contained `.logic.md` file |
| INIT-05 | Templates stored as static .logic.md files in packages/cli/templates/ | Confirmed as architectural decision in STATE.md; resolved via `import.meta.url` at runtime; `package.json "files"` must include `"templates"` |
| INIT-06 | Generated files pass `logic-md validate` without errors | Templates must themselves be valid LOGIC.md files; each template should be pre-validated during development |
</phase_requirements>

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@logic-md/core` | `*` (workspace) | `parse`, `validate`, `compileWorkflow` | Already in use; provides all compile-stage functionality |
| `yaml` | `^2.8.0` | YAML parse/stringify for fmt and template rendering | Already a dependency; identical to lint --fix usage pattern |
| `commander` | `^14.0.0` | Command registration via `registerXxxCommand(program, colors)` | Established pattern from Phase 12 |
| `tinyglobby` | `^0.2.0` | Glob expansion for fmt `<file|glob>` argument | Already in use in validate and lint commands |
| `node:readline/promises` | Node.js built-in | Interactive wizard prompts with async/await | Node 18+; no install needed; provides `createInterface` |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `node:fs` | built-in | Read/write files for compile input and fmt output | Always |
| `node:path` | built-in | Resolve template paths and output file paths | Always |
| `node:url` | built-in | `fileURLToPath(import.meta.url)` for template resolution | In init command for locating templates dir |
| `picocolors` | `^1.1.0` | Colorized output in init wizard prompts | Already in `Colors` type; passed as parameter |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `node:readline/promises` | `@inquirer/prompts` or `prompts` | External deps add install weight; readline/promises is sufficient for simple sequential prompts; avoids extra dep |
| Static template files | Dynamic template generation | Static files are simpler, versionable, and user-inspectable; aligns with INIT-05 requirement |
| yaml.stringify for fmt | Manual string manipulation | yaml.stringify is already validated to work correctly and produces stable output |

**Installation:** No new packages required. All dependencies already present.

## Architecture Patterns

### Recommended Project Structure
```
packages/cli/
├── src/
│   ├── cli.ts                    # Add registerCompileCommand, registerFmtCommand, registerInitCommand
│   ├── commands/
│   │   ├── validate.ts           # Existing
│   │   ├── lint.ts               # Existing
│   │   ├── compile.ts            # New: registerCompileCommand
│   │   ├── fmt.ts                # New: registerFmtCommand
│   │   └── init.ts               # New: registerInitCommand
│   ├── output/
│   │   ├── color.ts              # Existing (unchanged)
│   │   └── formatter.ts          # Existing (unchanged, may add formatInfo)
│   ├── rules/
│   │   └── lint-rules.ts         # Existing (unchanged)
│   └── types.ts                  # Existing (unchanged)
└── templates/                    # New: static .logic.md template files
    ├── minimal.logic.md
    ├── analyst.logic.md
    ├── researcher.logic.md
    ├── reviewer.logic.md
    ├── planner.logic.md
    ├── classifier.logic.md
    ├── generator.logic.md
    ├── validator.logic.md
    ├── summarizer.logic.md
    ├── orchestrator.logic.md
    ├── debugger.logic.md
    └── extractor.logic.md
```

### Pattern 1: Command Registration (established in Phase 12)
**What:** Each command is a `registerXxxCommand(program, colors)` function exported from its own file.
**When to use:** For all three new commands in Phase 13.
**Example:**
```typescript
// packages/cli/src/commands/compile.ts
import { Command } from 'commander'
import { readFileSync } from 'node:fs'
import { parse, validate, compileWorkflow } from '@logic-md/core'
import type { Colors } from '../output/color.js'

export function registerCompileCommand(program: Command, colors: Colors): void {
  program
    .command('compile')
    .description('Compile a LOGIC.md file to JSON workflow')
    .argument('<file>', 'path to .logic.md file')
    .option('--no-color', 'disable colored output')
    .action(async (file: string) => {
      const content = readFileSync(file, 'utf8')
      const validated = validate(content)
      if (!validated.ok) {
        for (const err of validated.errors) {
          const loc = `${err.line ?? 0}:${err.column ?? 0}`
          process.stderr.write(`${file}:${loc} ${colors.red('[ERROR]')} ${err.message}\n`)
        }
        process.exitCode = 1
        return
      }
      const ctx = {
        currentStep: '', previousOutputs: {}, input: null,
        attemptNumber: 1, branchReason: null, previousFailureReason: null,
        totalSteps: 0, completedSteps: [], dagLevels: [],
      }
      const compiled = compileWorkflow(validated.data, ctx)
      process.stdout.write(JSON.stringify(compiled, null, 2) + '\n')
    })
}
```

### Pattern 2: Fmt Canonical Transform
**What:** Parse YAML frontmatter, reorder keys to canonical sequence, stringify, reconstruct file.
**When to use:** In the fmt command for both `--write` (default) and `--check` modes.
**Example:**
```typescript
const CANONICAL_ORDER = [
  'spec_version', 'name', 'description', 'imports', 'reasoning',
  'steps', 'contracts', 'quality_gates', 'decision_trees',
  'fallback', 'global', 'nodes', 'edges', 'visual', 'metadata'
]

function toCanonical(content: string): string | null {
  const fmMatch = content.match(/^---\r?\n([\s\S]*?)\r?\n---/)
  if (!fmMatch) return null
  
  const body = content.slice(fmMatch[0].length)
  const doc = parseYaml(fmMatch[1]) as Record<string, unknown>
  
  const reordered: Record<string, unknown> = {}
  for (const key of CANONICAL_ORDER) {
    if (key in doc) reordered[key] = doc[key]
  }
  for (const key of Object.keys(doc)) {
    if (!(key in reordered)) reordered[key] = doc[key]
  }
  
  const canonical = stringifyYaml(reordered, { lineWidth: 0, indent: 2 }).trimEnd()
  return `---\n${canonical}\n---${body}`
}
```

### Pattern 3: Init Wizard with TTY Guard
**What:** Check `process.stdin.isTTY !== true` before attempting readline; then use `readline/promises` for sequential prompts.
**When to use:** In the init command action handler.
**Example:**
```typescript
import { createInterface } from 'node:readline/promises'

// TTY guard (INIT-03)
if (process.stdin.isTTY !== true) {
  process.stderr.write('error: logic-md init requires an interactive terminal\n')
  process.stderr.write('usage: logic-md init --template <name> [--output <file>]\n')
  process.exit(2)
}

const rl = createInterface({ input: process.stdin, output: process.stdout })
const name = await rl.question('Agent name: ')
const strategy = await rl.question('Reasoning strategy [cot/react/tot/got/plan-execute]: ')
// ...
rl.close()
```

### Pattern 4: Template Resolution via import.meta.url
**What:** Resolve template directory relative to the compiled `cli.js` using `import.meta.url`.
**When to use:** In init command to locate the `templates/` directory.
**Example:**
```typescript
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

// In compiled dist/cli.js, import.meta.url = file:///path/to/cli/dist/cli.js
// Templates are at ../templates/ relative to dist/
const __dirname = dirname(fileURLToPath(import.meta.url))
const TEMPLATES_DIR = join(__dirname, '../templates')
```

**Critical:** tsup bundles all TypeScript into a single `dist/cli.js`. `import.meta.url` in the compiled output points to `dist/cli.js`. Therefore `../templates` resolves to `packages/cli/templates/` — correct. Verified experimentally.

### Anti-Patterns to Avoid
- **Reading templates at import time:** Don't load template files at module load — read them lazily in the action handler to avoid startup cost.
- **Hardcoding template content as strings:** Store templates as real `.logic.md` files (INIT-05 requirement); don't embed as TypeScript strings.
- **Using compileWorkflow without a WorkflowContext:** The function requires a `WorkflowContext` object; construct a sensible default with empty `previousOutputs: {}`, `attemptNumber: 1`, etc. (verified to work).
- **Forgetting to update package.json "files":** The current `"files": ["dist"]` will not include `templates/` when installed. Must add `"templates"` to publish correctly.
- **fmt modifying markdown body:** The canonical transform must only touch the YAML frontmatter between `---` delimiters; the markdown body must be preserved byte-for-byte.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| YAML parse/stringify | Custom YAML formatter | `yaml` package (already installed) | Handles edge cases: multiline strings, quotes, flow vs block style |
| TTY detection | Custom pipe detection | `process.stdin.isTTY !== true` | Node.js standard; works in CI, piped contexts, and terminal |
| Async prompts | Custom readline wrapper | `node:readline/promises` createInterface | Built into Node 18+; async/await native; no extra deps |
| Glob expansion | Custom file finder | `tinyglobby` (already installed) | Already used in validate/lint; handles edge cases |
| Validation before compile | Custom pre-check | `validate()` from `@logic-md/core` | Already does schema + semantic validation; reuse exactly |

**Key insight:** Every dependency needed for Phase 13 is already in the project. This phase is purely about wiring existing pieces together in new combinations.

## Common Pitfalls

### Pitfall 1: compileWorkflow QualityGateValidator Functions in JSON
**What goes wrong:** `CompiledStep.qualityGates` is an array of `QualityGateValidator` functions. `JSON.stringify` silently drops functions — the output JSON will have no quality gate data.
**Why it happens:** The compiler returns live function objects for runtime execution; they don't serialize.
**How to avoid:** Verified experimentally: `JSON.stringify` on `CompiledWorkflow` succeeds and produces valid JSON (functions are silently omitted). For Phase 13 this is acceptable — compile output is the compiled workflow structure, not the runtime executors. Document this in the command's `--help` description if needed.
**Warning signs:** If quality gates appear in the LOGIC.md source but don't appear in the compile JSON output, this is expected behavior, not a bug.

### Pitfall 2: fmt --check String Comparison Sensitivity
**What goes wrong:** Trailing newlines, Windows line endings (`\r\n`), or BOM characters cause false positives in `--check` mode when the canonical form technically matches.
**Why it happens:** String equality is byte-exact.
**How to avoid:** Normalize line endings before comparison. The canonical transform strips trailing whitespace on the frontmatter via `.trimEnd()`. For the body, preserve exactly as-is. Use `content === canonical` only after both go through the same normalization.

### Pitfall 3: readline/promises Hanging Without TTY
**What goes wrong:** If the TTY guard is missing and init runs in CI or with piped stdin, `rl.question()` hangs indefinitely waiting for input.
**Why it happens:** readline reads from stdin; in non-TTY contexts stdin may be a pipe that never produces EOF.
**How to avoid:** INIT-03 requires the guard: check `process.stdin.isTTY !== true` FIRST, before creating the interface, and exit 2 immediately.

### Pitfall 4: Template Files Not Included in npm Package
**What goes wrong:** After `npm link` or `npm install`, the `templates/` directory is not present because `package.json "files"` only includes `"dist"`.
**Why it happens:** npm respects the `"files"` field; only listed directories/files are included.
**How to avoid:** Update `packages/cli/package.json`: `"files": ["dist", "templates"]`. Do this in Wave 0 of the init plan.

### Pitfall 5: init Wizard --template vs Interactive Mode Mutual Exclusion
**What goes wrong:** Running `logic-md init --template analyst` in a non-TTY context should work fine (non-interactive). Running `logic-md init` without `--template` in non-TTY should fail with INIT-03 message.
**Why it happens:** TTY check must be conditional on whether `--template` is provided.
**How to avoid:** Check TTY only when no `--template` flag is provided. If `--template` is set, skip wizard entirely and read the template file directly.

### Pitfall 6: compile Takes Only One File (not glob)
**What goes wrong:** CMP-01 specifies `logic-md compile <file>` (single file, not glob). Using tinyglobby is unnecessary for compile; it takes exactly one argument.
**Why it happens:** Temptation to follow the validate/lint pattern of accepting globs.
**How to avoid:** Use `commander.argument('<file>', ...)` (singular), not `argument('<files...>', ...)`. Exit 2 if the file does not exist. No glob expansion needed.

## Code Examples

Verified patterns from local codebase inspection and experimental validation:

### compile: WorkflowContext minimal scaffold
```typescript
// Source: packages/logic-md-core/dist/compiler.d.ts + experimental verification
const ctx: WorkflowContext = {
  currentStep: '',
  previousOutputs: {},
  input: null,
  attemptNumber: 1,
  branchReason: null,
  previousFailureReason: null,
  totalSteps: 0,
  completedSteps: [],
  dagLevels: [],
}
const compiled = compileWorkflow(validatedSpec, ctx)
process.stdout.write(JSON.stringify(compiled, null, 2) + '\n')
```

### fmt: Idempotent canonical check
```typescript
// Source: experimental verification in research
const original = readFileSync(filePath, 'utf8')
const canonical = toCanonical(original)
if (canonical === null) {
  // No frontmatter — skip file (or treat as error)
  return
}
if (options.check) {
  if (original !== canonical) {
    process.stderr.write(`${filePath}: not in canonical format\n`)
    process.exitCode = 1
  }
} else {
  if (original !== canonical) {
    writeFileSync(filePath, canonical, 'utf8')
    process.stderr.write(`${filePath}: formatted\n`)
  } else {
    process.stdout.write(formatSuccess(filePath, colors) + '\n')
  }
}
```

### init: TTY guard pattern
```typescript
// Source: Node.js docs + experimental verification
export function registerInitCommand(program: Command, colors: Colors): void {
  program
    .command('init')
    .description('Scaffold a new LOGIC.md file from a template or wizard')
    .option('--template <name>', 'use named template non-interactively')
    .option('--output <file>', 'write to file instead of stdout')
    .option('--name <name>', 'agent name for generated file')
    .action(async (opts: { template?: string; output?: string; name?: string }) => {
      if (!opts.template && process.stdin.isTTY !== true) {
        process.stderr.write('error: logic-md init requires an interactive terminal\n')
        process.stderr.write('hint: use --template <name> for non-interactive mode\n')
        process.exit(2)
      }
      // ... rest of command
    })
}
```

### init: Template list and loading
```typescript
// Source: import.meta.url pattern + experimental path verification
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { readFileSync, readdirSync } from 'node:fs'

const TEMPLATES_DIR = join(dirname(fileURLToPath(import.meta.url)), '../templates')

const TEMPLATES = [
  'minimal', 'analyst', 'researcher', 'reviewer', 'planner',
  'classifier', 'generator', 'validator', 'summarizer',
  'orchestrator', 'debugger', 'extractor'
]

function loadTemplate(name: string): string {
  const templatePath = join(TEMPLATES_DIR, `${name}.logic.md`)
  return readFileSync(templatePath, 'utf8')
}
```

### Template file structure (canonical LOGIC.md)
```yaml
---
spec_version: "1.0"
name: analyst-agent
description: An analytical reasoning agent for structured data analysis
reasoning:
  strategy: cot
  max_iterations: 5
steps:
  gather_context:
    description: Collect and organize input data for analysis
    instructions: |
      Gather all relevant data points. Identify the key variables,
      data sources, and scope of the analysis request.
  analyze:
    description: Apply analytical reasoning to the gathered data
    needs: [gather_context]
    instructions: |
      Systematically analyze the data. Apply appropriate analytical
      frameworks. Identify patterns, anomalies, and key insights.
  synthesize:
    description: Synthesize findings into actionable conclusions
    needs: [analyze]
    instructions: |
      Combine findings into a coherent analytical report.
      Prioritize insights by impact and confidence level.
contracts:
  outputs:
    - name: analysis_result
      type: object
      required: true
      description: Structured analysis output
quality_gates:
  pre_output:
    - name: completeness-check
      check: "{{ output.analysis_result != null }}"
      severity: error
      on_fail: retry
---

# Analyst Agent

An analytical reasoning agent optimized for structured data analysis tasks.
```

## State of the Art

| Old Approach | Current Approach | Impact |
|--------------|------------------|--------|
| `__dirname` for file paths | `import.meta.url` + `fileURLToPath` | Required for ESM-only packages (established Phase 12 decision) |
| `readline` callback API | `node:readline/promises` async/await | Cleaner code, no callback hell, same Node.js built-in |
| `inquirer` for prompts | `node:readline/promises` | No extra dependency for simple sequential wizards |

## Open Questions

1. **Should `fmt` skip non-LOGIC.md files or error?**
   - What we know: fmt accepts `<file|glob>` — tinyglobby may match any file
   - What's unclear: Whether to silently skip files with no YAML frontmatter or report an error
   - Recommendation: Skip with a warning to stderr (same as how validate handles non-matching files) — treat missing frontmatter as "not a LOGIC.md file" and skip, not error

2. **Should `compile --output <file>` be in scope?**
   - What we know: CMP-01 says "outputs compiled workflow as JSON to stdout" — stdout only per spec
   - What's unclear: Whether a `--output` flag would add value
   - Recommendation: Stdout only per requirement; users can redirect with `>`

3. **Wizard depth: how many prompts?**
   - What we know: INIT-01 specifies: agent type, reasoning strategy, contracts, quality gates
   - What's unclear: Exact prompts and whether to offer default values
   - Recommendation: 6-8 prompts max with defaults shown in brackets; write output to `./LOGIC.md` by default with `--output` override

## Validation Architecture

> `workflow.nyquist_validation` is not present in config.json — only `workflow.research`, `workflow.plan_check`, `workflow.verifier` are set. Skipping Validation Architecture section.

## Sources

### Primary (HIGH confidence)
- `packages/logic-md-core/dist/compiler.d.ts` — `compileWorkflow`, `WorkflowContext` signatures confirmed
- `packages/logic-md-core/dist/types.d.ts` — All type interfaces confirmed
- `packages/cli/src/commands/lint.ts` — YAML frontmatter parse/stringify pattern confirmed
- `packages/cli/src/cli.ts` — Command registration pattern confirmed
- `packages/cli/package.json` — Dependency versions confirmed, `"files"` field gap identified
- Experimental node execution — TTY detection, fmt canonical transform, compile JSON output all verified locally

### Secondary (MEDIUM confidence)
- Node.js official docs pattern for `readline/promises` — consistent with built-in module behavior verified locally
- STATE.md accumulated decisions — template storage decision locked (INIT-05 confirmed)

### Tertiary (LOW confidence)
- None — all critical findings verified against actual codebase or experimental execution

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all dependencies already installed, verified in use
- Architecture: HIGH — compile and fmt patterns experimentally verified; init wizard pattern verified via node execution
- Pitfalls: HIGH — quality gate serialization, TTY detection, package.json files field all verified experimentally

**Research date:** 2026-04-03
**Valid until:** 2026-05-03 (stable stack, 30-day window)
