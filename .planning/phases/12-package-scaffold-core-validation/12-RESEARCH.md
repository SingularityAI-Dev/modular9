# Phase 12: Package Scaffold and Core Validation Commands - Research

**Researched:** 2026-04-03
**Domain:** Node.js ESM CLI tooling — package scaffold, validation output formatting, lint analysis
**Confidence:** HIGH

## Summary

Phase 12 creates `packages/cli/` from scratch as an ESM-only TypeScript package inside the existing monorepo. The package must expose a `logic-md` bin entry that delegates to `validate` and `lint` subcommands. The primary dependency is `@logic-md/core` (already compiled in `packages/logic-md-core/dist/`), which provides `validate()`, `parse()`, `resolveImports()`, and `resolve()` (DAG) — all the data-layer primitives needed for Phase 12. The CLI has zero execution-engine work; it is pure I/O formatting on top of core.

The standard stack is Commander.js v14 (subcommands, help, exit codes) + picocolors (NO_COLOR-friendly ANSI, CJS/ESM dual, tiny) + tinyglobby (ESM-native glob expansion for file arguments) + tsup (esbuild-powered build that compiles TypeScript to dist/ with shebang preservation). This combination is well-tested, minimal, and matches the project's ESM-only mandate from STATE.md.

The two hardest correctness concerns are: (1) exit code discipline — Commander's `program.error()` takes an explicit `exitCode` option, and `process.exitCode` must be set correctly before Commander's default process.exit triggers; (2) NO_COLOR/--no-color — picocolors respects `NO_COLOR` natively via `isColorSupported`, so the CLI only needs to detect `--no-color` flag and call `createColors(false)` early in main().

**Primary recommendation:** Commander v14 + picocolors + tinyglobby + tsup. Do not hand-roll argument parsing, color detection, or glob expansion.

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| PKG-01 | CLI package at packages/cli/ with ESM-only config, bin entry point, monorepo integration | tsup + `"type":"module"` + package.json bin field; workspace symlink via root `"workspaces":["packages/*"]` already present |
| PKG-02 | `logic-md --version` prints version from package.json | Commander `.version()` reads from package.json; tsup handles JSON import with `resolveJsonModule` |
| PKG-03 | `logic-md --help` shows all subcommands with descriptions and examples | Commander auto-generates help; `.description()` + `.addHelpText()` for examples |
| PKG-04 | All commands use correct exit codes (0 success, 1 validation failure, 2 usage error) | Commander `program.error(msg, {exitCode: 2})` for usage; `process.exitCode = 1` for validation failure before natural exit |
| PKG-05 | All commands write errors to stderr and clean output to stdout | Commander `configureOutput({writeErr: s => process.stderr.write(s)})` + explicit `process.stdout.write` / `process.stderr.write` in command handlers |
| PKG-06 | All commands respect NO_COLOR env and --no-color flag | picocolors `createColors(enabled)` — pass `!process.env.NO_COLOR && !flags['no-color']`; check once in main() and pass color instance through |
| VAL-01 | `logic-md validate <file\|glob>` parses, validates schema, resolves imports | `@logic-md/core` exports: `parse()` → `validate()` → `resolveImports()`. All three called in sequence. |
| VAL-02 | Validation errors display as file:line:col with colorized severity | `ValidationError` has `{message, path, line?, column?}`. Format: `${file}:${line ?? 0}:${col ?? 0} [ERROR] ${message}`. Color: picocolors `red('[ERROR]')` |
| VAL-03 | `logic-md validate --json` outputs machine-readable ValidationError array | JSON.stringify `ValidationError[]` to stdout; all other output routed to stderr when --json active |
| VAL-04 | `logic-md lint <file\|glob>` reports advisory issues (missing descriptions, unreachable steps, unused imports) | Built on DAG `resolve()` from core for unreachable detection; missing descriptions is a field-presence check on `LogicSpec.steps`; unused imports requires comparing `spec.imports` vs step `needs` references |
| VAL-05 | `logic-md lint --json` outputs machine-readable LintIssue array | Define `LintIssue` type `{rule, message, file, line?, column?, severity:"warning"\|"info"}`. JSON.stringify to stdout |
| VAL-06 | `logic-md validate --fix` and `logic-md lint --fix` auto-fix safe issues | --fix for validate: normalize `spec_version` to current. --fix for lint: inject missing descriptions as placeholder. Write patched YAML back to file using `yaml` (already in workspace deps). |
</phase_requirements>

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| commander | 14.0.3 | CLI argument parsing, subcommands, help, exit codes | 124k+ projects; native ESM import; `.error({exitCode})` API for exit code discipline |
| picocolors | latest (~1.1.x) | ANSI terminal color, NO_COLOR-native | Smallest (7kB), NO_COLOR friendly per spec, CJS+ESM dual, used by Vite/esbuild toolchain |
| tinyglobby | latest (~0.2.x) | Glob pattern expansion for `<file\|glob>` CLI args | ESM-native, minimal deps (2 vs 23), same API as globby |
| tsup | latest (~8.x) | Build TypeScript to dist/ with shebang preserved | Zero-config, esbuild-powered, handles ESM-only output, shebang passthrough |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| yaml | ^2.8.3 (already in workspace) | Parse and stringify LOGIC.md YAML for --fix | Already a root dep; import from workspace |
| @logic-md/core | * (workspace) | All validation, parsing, DAG, import resolution | Phase 12's entire data layer |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| picocolors | chalk v5 | Chalk v5 is ESM-only but larger; NO_COLOR docs are unclear about native support; picocolors is simpler |
| picocolors | kleur | kleur is 3x larger than picocolors; no clear advantage |
| tinyglobby | fast-glob | fast-glob has 17 sub-deps vs tinyglobby's 2; tinyglobby is a drop-in replacement with better ESM story |
| tsup | tsc only | tsc alone doesn't preserve shebangs or handle chmod +x; tsup handles this cleanly |
| commander | yargs | yargs is heavier; commander is the standard for simple subcommand CLIs |

**Installation:**
```bash
npm install commander picocolors tinyglobby --workspace packages/cli
npm install --save-dev tsup typescript @types/node --workspace packages/cli
```

## Architecture Patterns

### Recommended Project Structure
```
packages/cli/
├── package.json           # "type":"module", bin, exports, dependencies
├── tsconfig.json          # module: NodeNext, moduleResolution: NodeNext
├── tsup.config.ts         # entry: src/cli.ts, format: esm, shebang: true
├── src/
│   ├── cli.ts             # Entry: program setup, subcommand registration, parse()
│   ├── commands/
│   │   ├── validate.ts    # validate command handler
│   │   └── lint.ts        # lint command handler
│   ├── output/
│   │   ├── formatter.ts   # format errors as file:line:col [SEVERITY] message
│   │   └── color.ts       # createColor(enabled) wrapper, NO_COLOR detection
│   └── rules/
│       └── lint-rules.ts  # advisory lint rule implementations
└── dist/                  # built output (gitignored)
    └── cli.js             # compiled entry with shebang
```

### Pattern 1: ESM Package Setup
**What:** `"type":"module"` in package.json + `module: NodeNext` in tsconfig forces all imports to use `.js` extensions (which TypeScript resolves to `.ts` at compile time).
**When to use:** Always for this package — locked decision from STATE.md.
**Example:**
```json
// packages/cli/package.json
{
  "name": "@logic-md/cli",
  "version": "0.0.0",
  "type": "module",
  "bin": {
    "logic-md": "./dist/cli.js"
  },
  "exports": {
    ".": "./dist/cli.js"
  },
  "files": ["dist"],
  "scripts": {
    "build": "tsup",
    "dev": "tsup --watch"
  }
}
```
```json
// packages/cli/tsconfig.json
{
  "compilerOptions": {
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "target": "ES2022",
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "declaration": true,
    "resolveJsonModule": true
  },
  "include": ["src/**/*"]
}
```
```ts
// packages/cli/tsup.config.ts
import { defineConfig } from 'tsup'
export default defineConfig({
  entry: ['src/cli.ts'],
  format: ['esm'],
  clean: true,
  shims: false,
  banner: { js: '#!/usr/bin/env node' },
})
```

### Pattern 2: Commander Subcommand with Exit Code Discipline
**What:** Register each command as a `.command()` with `.action()`. Set `process.exitCode` for validation failures (exit 1), use `program.error(msg, {exitCode: 2})` for usage errors.
**When to use:** All CLI entry points.
**Example:**
```ts
// Source: Commander.js README (github.com/tj/commander.js)
import { Command } from 'commander'

const program = new Command()
program
  .name('logic-md')
  .description('LOGIC.md authoring CLI')
  .version(VERSION)  // reads from package.json

program
  .command('validate')
  .description('Validate a LOGIC.md file against the schema')
  .argument('<file>', 'path or glob pattern')
  .option('--json', 'output machine-readable JSON')
  .option('--fix', 'auto-fix safe issues')
  .option('--no-color', 'disable ANSI output')
  .action(async (file, opts) => {
    const success = await runValidate(file, opts)
    if (!success) process.exitCode = 1  // exit 1 without calling process.exit()
  })

program.parseAsync(process.argv)
```

### Pattern 3: NO_COLOR Detection and Color Instance
**What:** Check `NO_COLOR` env and `--no-color` flag once at startup, pass a picocolors instance through to all formatters.
**When to use:** Always — must suppress all ANSI when either is set.
**Example:**
```ts
// Source: picocolors README (github.com/alexeyraspopov/picocolors)
import pc, { createColors } from 'picocolors'

export function makeColors(enabled: boolean) {
  return createColors(enabled)
}

// In cli.ts main():
const colorEnabled = !process.env.NO_COLOR && !options.noColor
const colors = makeColors(colorEnabled)
```

### Pattern 4: Validation Pipeline Using @logic-md/core
**What:** Chain `parse()` → `validate()` → `resolveImports()` for full validation. Short-circuit on parse failure.
**When to use:** `logic-md validate` command.
**Example:**
```ts
import { parse, validate, resolveImports } from '@logic-md/core'
import { readFileSync } from 'node:fs'
import { dirname } from 'node:path'

export async function validateFile(filePath: string): Promise<ValidationError[]> {
  const content = readFileSync(filePath, 'utf8')
  const parsed = parse(content)
  if (!parsed.ok) {
    return parsed.errors.map(e => ({ message: e.message, path: '', line: e.line, column: e.column }))
  }
  const validated = validate(content)
  if (!validated.ok) return validated.errors
  const imports = resolveImports(validated.data, dirname(filePath))
  if (!imports.ok) {
    return imports.errors.map(e => ({ message: e.message, path: '' }))
  }
  return []
}
```

### Pattern 5: Lint Rule — Unreachable Steps via DAG
**What:** Use `resolve()` from `@logic-md/core` to detect steps that are structurally unreachable (not in any DAG level and not the root).
**When to use:** `logic-md lint` advisory check.
**Example:**
```ts
import { resolve } from '@logic-md/core'
import type { LogicSpec, LintIssue } from '../types.js'

export function checkUnreachableSteps(spec: LogicSpec, file: string): LintIssue[] {
  if (!spec.steps) return []
  const dagResult = resolve(spec.steps)
  if (!dagResult.ok) return []  // cycle errors handled by validate, not lint
  const reachable = new Set(dagResult.order)
  return Object.keys(spec.steps)
    .filter(name => !reachable.has(name))
    .map(name => ({
      rule: 'no-unreachable-steps',
      message: `Step "${name}" is unreachable (no other step depends on it)`,
      file,
      severity: 'warning' as const,
    }))
}
```

### Pattern 6: file:line:col Error Formatting
**What:** Format errors with file path, line, column, severity label, and message. Color the severity label only.
**When to use:** All non-JSON output from validate and lint.
**Example:**
```ts
// Follows ESLint/tsc convention: file:line:col [SEVERITY] message
export function formatError(file: string, err: ValidationError, colors: Colors): string {
  const loc = `${err.line ?? 0}:${err.column ?? 0}`
  const label = colors.red('[ERROR]')
  return `${file}:${loc} ${label} ${err.message}`
}

export function formatWarning(file: string, issue: LintIssue, colors: Colors): string {
  const loc = `${issue.line ?? 0}:${issue.column ?? 0}`
  const label = colors.yellow('[WARN]')
  return `${file}:${loc} ${label} ${issue.message}`
}
```

### Anti-Patterns to Avoid
- **Hand-rolling argument parsing:** Never write your own argv parser. Commander handles edge cases (quoted strings, equals-sign flags, subcommand routing) correctly.
- **Using `process.exit(1)` in action handlers:** Prefer `process.exitCode = 1` and let the process exit naturally — allows async cleanup and avoids swallowed promise rejections.
- **Mixing stdout/stderr:** When `--json` is active, ALL diagnostic messages go to stderr and ONLY the JSON array goes to stdout. Never mix.
- **`__dirname` in ESM:** ESM has no `__dirname`. Use `import.meta.url` + `fileURLToPath` + `path.dirname()` for any path resolution relative to the CLI source.
- **Relative import paths without .js extension:** NodeNext module resolution requires explicit `.js` extensions on all relative imports in TypeScript source.
- **Building CJS alongside ESM:** The decision from STATE.md locks this as ESM-only. Do not add `format: ['cjs']` to tsup config.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Argument parsing | Custom argv scanner | commander | Quoted args, short flags, equals-sign values, subcommand dispatch — all edge cases |
| ANSI color | Direct ANSI escape strings | picocolors | Level detection, NO_COLOR, FORCE_COLOR, CI detection — picocolors handles all |
| Glob expansion | Custom readdir recursion | tinyglobby | Cross-platform path normalization, `.gitignore` edge cases, negation patterns |
| YAML parse/stringify for --fix | Custom YAML string manipulation | yaml (already dep) | Preserving comments, key ordering, quoting styles |
| Help generation | Manually written --help strings | commander | Auto-generated from registered commands; stays in sync as commands evolve |

**Key insight:** All the hard CLI plumbing is commodity. The unique value in Phase 12 is the lint rule logic and the output format — invest time there, not in infrastructure.

## Common Pitfalls

### Pitfall 1: Exit Code 0 on Validation Failure
**What goes wrong:** `process.exit()` called inside an async `.action()` handler before the Promise resolves, or natural exit defaults to 0 when errors were found.
**Why it happens:** Commander's `.parseAsync()` returns a Promise; `process.exit()` inside an async handler can fire before output is flushed.
**How to avoid:** Set `process.exitCode = 1` in the action handler and let the process exit naturally. Do not call `process.exit()` explicitly in action handlers.
**Warning signs:** CI pipelines that pass even when errors are found.

### Pitfall 2: Commander's `.error()` vs `process.exitCode`
**What goes wrong:** Confusing usage errors (exit 2) with validation failures (exit 1). Commander's default error behavior calls `process.exit(1)`, not exit 2.
**Why it happens:** Commander uses exit 1 for its own error() by default.
**How to avoid:** For usage errors (wrong file arg, unknown flag), call `program.error('message', { exitCode: 2 })`. For validation failures, set `process.exitCode = 1`.
**Warning signs:** Missing file argument exits 1 instead of 2.

### Pitfall 3: ESM Import Extension Omission
**What goes wrong:** TypeScript compiles but Node.js fails at runtime with `ERR_MODULE_NOT_FOUND`.
**Why it happens:** With `moduleResolution: NodeNext`, Node.js requires explicit `.js` extensions on relative imports. TypeScript maps `.js` → `.ts` at compile time, but if you write `.ts` or no extension in your import, tsc may not catch it and Node.js will fail.
**How to avoid:** All relative imports in `src/` must end in `.js`. e.g., `import { foo } from './commands/validate.js'`.
**Warning signs:** Works under ts-node but fails in `dist/` after build.

### Pitfall 4: NO_COLOR Checked Too Late
**What goes wrong:** Color is emitted before the `--no-color` flag is parsed.
**Why it happens:** Commander parses flags lazily; if you call picocolors functions before `program.parse()`, the flag hasn't been read yet.
**How to avoid:** Check `NO_COLOR` env (available before parse) immediately. Check `--no-color` flag after `program.parse()` by pre-parsing `process.argv` for `'--no-color'` before constructing the color instance, or pass a color factory that defers to the action handler.
**Warning signs:** `NO_COLOR=1 logic-md validate file.md` still emits color.

### Pitfall 5: JSON Mode Leaking Diagnostic Output to stdout
**What goes wrong:** When `--json` is passed, non-JSON text (e.g., "Validating...") goes to stdout alongside the JSON array, breaking JSON parsing by consumers.
**Why it happens:** Diagnostic messages default to `console.log()` which goes to stdout.
**How to avoid:** In `--json` mode, route ALL progress/status messages to `process.stderr.write()`. Only the final `JSON.stringify(result)` goes to `process.stdout.write()`.
**Warning signs:** `logic-md validate --json | jq .` throws a parse error.

### Pitfall 6: Workspace Symlink Not Resolved
**What goes wrong:** `import '@logic-md/core'` fails at runtime because npm workspace symlink isn't resolved.
**Why it happens:** The root workspace must have run `npm install` to create the symlink in `node_modules/@logic-md/core`.
**How to avoid:** Ensure `npm install` is run from the monorepo root after creating `packages/cli/package.json`. Add `@logic-md/core: "*"` to CLI package dependencies (not devDependencies).
**Warning signs:** `Cannot find module '@logic-md/core'` at runtime.

## Code Examples

Verified patterns from official sources and the existing codebase:

### @logic-md/core ValidationError Shape (from dist/types.d.ts)
```typescript
interface ValidationError {
  message: string
  path: string       // JSON Pointer e.g. "/steps/analyze/timeout"
  line?: number      // 1-indexed
  column?: number    // 1-indexed
}
// Returned by: validate(fileContent: string): ValidationResult
// ValidationResult = ValidationSuccess | ValidationFailure
```

### @logic-md/core DAG for Lint (from dist/dag.d.ts)
```typescript
// Source: packages/logic-md-core/dist/dag.d.ts
interface DagError {
  type: "cycle" | "unreachable" | "missing_dependency"
  message: string
  nodes: string[]
}
// resolve(steps: Record<string, Step>): DagResult
// DagSuccess.order = flat topological order
// DagFailure.errors = cycle/missing_dependency errors
```

### Commander Exit Code Pattern (from Commander.js README)
```typescript
// Source: github.com/tj/commander.js Readme.md
// Usage error (exit 2):
program.error('Missing required file argument', { exitCode: 2 })

// Validation failure (exit 1) — let process exit naturally:
if (errors.length > 0) {
  process.exitCode = 1
}
// process exits with code 1 after async action completes
```

### picocolors NO_COLOR Pattern (from picocolors README)
```typescript
// Source: github.com/alexeyraspopov/picocolors
import { createColors, isColorSupported } from 'picocolors'

// Respects NO_COLOR env automatically via isColorSupported
// To override (--no-color flag):
const colors = createColors(false)  // all methods become pass-through
```

### tsup with Shebang (tsup docs)
```typescript
// tsup.config.ts
import { defineConfig } from 'tsup'
export default defineConfig({
  entry: { cli: 'src/cli.ts' },
  format: ['esm'],
  clean: true,
  banner: {
    js: '#!/usr/bin/env node',
  },
  // tsup does NOT auto-chmod; add postbuild script:
  // "postbuild": "chmod +x dist/cli.js"
})
```

### LintIssue Type Definition (to be created in Phase 12)
```typescript
// Define in packages/cli/src/types.ts
export interface LintIssue {
  rule: string
  message: string
  file: string
  line?: number
  column?: number
  severity: 'warning' | 'info'
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `require()` + `__dirname` in CLI tools | `import` + `import.meta.url` + ESM | Node 14+ / 2022+ | All path resolution must use fileURLToPath |
| chalk v4 (CJS+ESM) | picocolors or chalk v5 (ESM-only) | 2022 | Chalk v5 dropped CJS; picocolors became standard for toolchain |
| globby | tinyglobby | 2024 | tinyglobby is a drop-in globby replacement with 2 deps instead of 23 |
| tsc alone for CLI builds | tsup (esbuild) | 2022+ | tsup handles shebang, chmod, ESM output, sourcemaps out of the box |
| `process.exit(1)` in handlers | `process.exitCode = 1` | Node best practice | Avoids swallowed Promises and I/O truncation |

**Deprecated/outdated:**
- `__dirname` in ESM: Use `path.dirname(fileURLToPath(import.meta.url))`
- chalk v4 in ESM packages: Upgrade to chalk v5 or switch to picocolors
- CJS-style `require('@logic-md/core')`: Must use `import`; package is `"type":"module"`

## Open Questions

1. **chmod +x for dist/cli.js on publish**
   - What we know: tsup's `banner.js` inserts the shebang but does not chmod
   - What's unclear: Whether `npm publish` preserves the executable bit set locally, or if a postbuild script is needed
   - Recommendation: Add `"postbuild": "chmod +x dist/cli.js"` in package.json scripts; verify with `ls -la dist/cli.js` after build

2. **Package name: `logic-md` vs `@logic-md/cli`**
   - What we know: The bin command is `logic-md`. The package could be `logic-md` (unscoped, easier to `npm install -g`) or `@logic-md/cli` (scoped, consistent with `@logic-md/core`)
   - What's unclear: Target distribution model — Phase 16 will publish; Phase 12 only needs it to work in the monorepo
   - Recommendation: Use `@logic-md/cli` for the package name (consistent with core) and `logic-md` for the bin key. The unscoped publish name can be added in Phase 16.

3. **LintIssue line/column population**
   - What we know: `ValidationError` has `line` and `column` from the validator. Lint rules run on the parsed `LogicSpec` (typed objects), not raw text, so there's no source location available.
   - What's unclear: Whether to skip line/col on lint issues or add a second-pass source locator
   - Recommendation: Omit line/col from lint issues in Phase 12; add source locator in a future phase if needed. Document as known limitation.

## Sources

### Primary (HIGH confidence)
- `packages/logic-md-core/dist/index.d.ts` — complete API surface of @logic-md/core
- `packages/logic-md-core/dist/types.d.ts` — ValidationError, LogicSpec, WorkflowContext shapes
- `packages/logic-md-core/dist/validator.d.ts` — validate() signature
- `packages/logic-md-core/dist/parser.d.ts` — parse() signature and ParseResult
- `packages/logic-md-core/dist/imports.d.ts` — resolveImports() signature
- `packages/logic-md-core/dist/dag.d.ts` — resolve() signature, DagError types
- `packages/logic-md-core/package.json` — confirms `"type":"module"`, ESM-only
- `package.json` (root) — confirms `"workspaces":["packages/*"]`, yaml already a dep
- `.planning/STATE.md` — locked decision: ESM-only, NodeNext tsconfig, `import.meta.url` for path resolution
- github.com/tj/commander.js README — commander v14 API, exitCode option, configureOutput
- github.com/alexeyraspopov/picocolors README — NO_COLOR support, createColors API
- 2ality.com/2025/02/typescript-esm-packages — tsconfig NodeNext pattern, package.json exports for ESM CLI

### Secondary (MEDIUM confidence)
- npmjs.com/package/commander — version 14.0.3 confirmed
- WebSearch: tinyglobby ESM support, 2-dep count confirmed via multiple sources
- WebSearch: tsup shebang banner pattern confirmed via tsup.egoist.dev docs references
- WebSearch: picocolors is NO_COLOR friendly — confirmed by README and comparison articles

### Tertiary (LOW confidence)
- chmod +x behavior on npm publish — not verified from official npm docs; follow postbuild script recommendation

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all libraries verified against official READMEs and npm pages
- Architecture: HIGH — patterns derived directly from existing @logic-md/core API surface (read from dist/*.d.ts) and Commander/picocolors docs
- Pitfalls: HIGH for ESM/exit code/NO_COLOR (well-documented); MEDIUM for chmod behavior on publish

**Research date:** 2026-04-03
**Valid until:** 2026-07-03 (commander, picocolors, tinyglobby are stable; tsup moves faster but API is stable)
