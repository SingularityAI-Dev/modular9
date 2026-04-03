# Architecture Research

**Domain:** CLI Developer Tool — packages/cli/ for @logic-md/core
**Researched:** 2026-04-03
**Confidence:** HIGH for package structure and build patterns (verified via official sources); MEDIUM for semantic diff and watch pipeline specifics (verified via multiple credible sources)

---

## Context: Subsequent Milestone

This document covers only the NEW `packages/cli/` package. The existing SaaS platform architecture (canvas, execution engine, BullMQ, etc.) is documented separately and is not modified by this milestone. The CLI is an additive package that consumes `@logic-md/core` as a dependency and ships as a standalone npm binary.

**Existing monorepo state:**
- `packages/logic-md-core/` — compiled ESM, exports parser/validator/compiler/dag/expression/imports. Pure functions, no I/O.
- Root workspace: npm workspaces (`"workspaces": ["packages/*"]`), Next.js 15, TypeScript 5.x.
- No existing `packages/cli/` — this is net new.

---

## System Overview

```
┌───────────────────────────────────────────────────────┐
│                  Developer's Shell                     │
│                                                        │
│  $ logic-md validate agent.logic.md                   │
│  $ logic-md watch ./agents/                            │
│  $ logic-md init --template cot-agent                 │
└──────────────────────┬────────────────────────────────┘
                       │ stdin/stdout/stderr
                       ▼
┌───────────────────────────────────────────────────────┐
│              packages/cli/                             │
│                                                        │
│  ┌─────────────────────────────────────────────────┐  │
│  │  bin/logic-md.js  (hashbang entry point)        │  │
│  └──────────────────────┬──────────────────────────┘  │
│                         │                              │
│  ┌──────────────────────▼──────────────────────────┐  │
│  │  src/cli.ts  (Commander program root)            │  │
│  │  registers: validate, lint, compile,             │  │
│  │             init, test, watch, fmt, diff         │  │
│  └──────────────────────┬──────────────────────────┘  │
│                         │                              │
│  ┌──────┬───────┬───────┴──┬───────┬─────┬──────────┐ │
│  │ cmd/ │ cmd/  │  cmd/    │ cmd/  │cmd/ │  cmd/    │ │
│  │valid │ init  │  watch   │  fmt  │diff │ compile  │ │
│  └──┬───┴───┬───┴───┬──────┴───┬───┴──┬──┴──┬───────┘ │
│     │       │       │          │      │     │          │
│  ┌──▼───────▼───────▼──────────▼──────▼─────▼───────┐ │
│  │  src/lib/  (shared CLI utilities)                 │ │
│  │  ┌──────────┐ ┌────────────┐ ┌─────────────────┐ │ │
│  │  │ reporter │ │ file-utils │ │ template-loader  │ │ │
│  │  └──────────┘ └────────────┘ └─────────────────┘ │ │
│  └───────────────────────────────────────────────────┘ │
└──────────────────────┬────────────────────────────────┘
                       │ import
                       ▼
┌───────────────────────────────────────────────────────┐
│              @logic-md/core  (read-only)               │
│                                                        │
│  parse()  validate()  compile()  compileWorkflow()    │
│  resolve() (DAG)      resolveImports()                 │
│  evaluate() (expr)    createValidator() getSchema()   │
└───────────────────────────────────────────────────────┘
```

### Component Responsibilities

| Component | Responsibility | Implementation |
|-----------|----------------|----------------|
| `bin/logic-md.js` | Hashbang entry point; forwards to `src/cli.ts` compiled output | Single-line re-export, marked `+x` by tsup |
| `src/cli.ts` | Commander program root; registers all subcommands; handles version/help | Commander `program.addCommand()` for each cmd |
| `src/commands/validate.ts` | Runs `parse()` + `validate()` from core; formats errors with line/column | Commander subcommand, calls core pure fns |
| `src/commands/lint.ts` | Runs validate + additional opinionated rules (naming, complexity) | Wraps validate output with extra lint rules |
| `src/commands/compile.ts` | Runs `compileWorkflow()` from core; outputs compiled JSON | Prints or writes compiled artifact |
| `src/commands/init.ts` | Interactive scaffolding; prompts user; copies template files | `@clack/prompts` for UI, `fs.copyFile` for templates |
| `src/commands/test.ts` | Dry-run DAG simulation; calls `resolve()` + `compileWorkflow()`; no LLM | Core DAG + compiler, deterministic only |
| `src/commands/watch.ts` | Chokidar watcher on glob pattern; triggers validate + optional auto-fix on change | chokidar v5 + debounce + validate pipeline |
| `src/commands/fmt.ts` | Normalize LOGIC.md YAML formatting; parse + re-serialize with canonical style | `parse()` → pretty-print YAML via `yaml` package |
| `src/commands/diff.ts` | Compare two LogicSpec objects structurally; report added/removed/changed fields | Custom structural diff on parsed `LogicSpec` trees |
| `src/lib/reporter.ts` | Consistent terminal output: colors, success/error/warn symbols, exit codes | `picocolors` (zero-dep color lib) |
| `src/lib/file-utils.ts` | Resolve file paths, read `.logic.md` files, detect workspace root | Node.js `fs/promises`, `path` module |
| `src/lib/template-loader.ts` | Load built-in templates from `src/templates/`; list available archetypes | `fs.readdir` + embedded asset path resolution |
| `src/templates/` | 10+ LOGIC.md template files for common agent archetypes | Static `.md` files shipped with the package |
| `src/completion.ts` | Shell tab completion registration via omelette | omelette tree API; installs to `.bashrc`/`.zshrc`/fish config |

---

## Recommended Package Structure

```
packages/cli/
├── package.json              # name: @logic-md/cli, bin: logic-md
├── tsconfig.json             # extends ../../tsconfig.json, target: ES2022
├── tsup.config.ts            # entry: src/cli.ts, format: esm, shims: true
├── src/
│   ├── cli.ts                # Commander program root — registers all commands
│   ├── commands/
│   │   ├── validate.ts       # logic-md validate <file>
│   │   ├── lint.ts           # logic-md lint <file>
│   │   ├── compile.ts        # logic-md compile <file> [--output <out>]
│   │   ├── init.ts           # logic-md init [--template <name>]
│   │   ├── test.ts           # logic-md test <file> [--input <json>]
│   │   ├── watch.ts          # logic-md watch [glob] [--fix]
│   │   ├── fmt.ts            # logic-md fmt <file> [--write]
│   │   └── diff.ts           # logic-md diff <file-a> <file-b>
│   ├── lib/
│   │   ├── reporter.ts       # Terminal output helpers (colors, symbols, exit)
│   │   ├── file-utils.ts     # File I/O helpers (read, resolve, detect root)
│   │   └── template-loader.ts # Load built-in templates from src/templates/
│   ├── templates/
│   │   ├── cot-agent.md      # Chain-of-thought single agent
│   │   ├── react-agent.md    # ReAct reasoning loop
│   │   ├── tot-agent.md      # Tree-of-Thought
│   │   ├── plan-execute.md   # Plan-then-execute
│   │   ├── marketing.md      # Marketing specialist
│   │   ├── sales.md          # Sales qualifier
│   │   ├── data-analyst.md   # Data analysis pipeline
│   │   ├── code-reviewer.md  # Code review specialist
│   │   ├── summarizer.md     # Document summarizer
│   │   ├── classifier.md     # Classification/routing agent
│   │   ├── extractor.md      # Structured data extraction
│   │   └── workflow.md       # Multi-node workflow scaffold
│   └── completion.ts         # Shell tab completion (omelette)
└── dist/                     # tsup output (gitignored)
    └── cli.js                # Compiled, hashbang-marked executable
```

### Structure Rationale

- **`src/commands/` (one file per subcommand):** Each command is a standalone Commander subcommand exported as a named `Command` instance. `src/cli.ts` imports them all and calls `.addCommand()`. This allows commands to be tested in isolation without invoking the full CLI program.

- **`src/lib/` (shared utilities only):** Shared helpers that two or more commands use. Do NOT put command-specific logic here. Reporter, file-utils, and template-loader are the only justified shared modules for this CLI's scope.

- **`src/templates/` (static `.md` files):** Templates are plain LOGIC.md files committed to the repo and shipped in the npm package via the `files` field in `package.json`. They are read at runtime by `template-loader.ts` using `new URL('../templates', import.meta.url)` — the only pattern that reliably resolves asset paths in both `node_modules` installs and local development.

- **Single `tsup` entry point (`src/cli.ts`):** The CLI is one executable, not a library. One entry, one output file. No CJS dual build needed — Node 20+ with `"type": "module"` is the target.

- **No `src/index.ts` library export:** The CLI package is not meant to be imported programmatically. If programmatic access is needed in the future, that belongs in `@logic-md/core`, not the CLI. This boundary prevents the CLI from accidentally becoming a library.

---

## Architectural Patterns

### Pattern 1: Commander Subcommand Module Pattern

**What:** Each subcommand is defined in its own file as a `Command` instance and exported. The root `cli.ts` assembles them. This is the idiomatic Commander.js pattern for larger CLIs.

**When to use:** Any CLI with more than 3 commands. Keeps individual command files small (< 100 lines each).

**Trade-offs:** Requires explicit import and `.addCommand()` registration. There is no auto-discovery — which is intentional (explicit is better for a tool this size; oclif's auto-discovery adds startup cost and complexity for no benefit at this scope).

**Example:**
```typescript
// src/commands/validate.ts
import { Command } from 'commander';
import { parse, validate } from '@logic-md/core';
import { readLogicFile } from '../lib/file-utils.js';
import { reporter } from '../lib/reporter.js';

export const validateCommand = new Command('validate')
  .description('Validate a LOGIC.md file against the v1.0 schema')
  .argument('<file>', 'path to LOGIC.md file')
  .option('--strict', 'treat warnings as errors')
  .action(async (file: string, opts: { strict?: boolean }) => {
    const raw = await readLogicFile(file);
    const parsed = parse(raw);
    if (!parsed.ok) {
      reporter.errors(parsed.errors);
      process.exit(1);
    }
    const result = validate(parsed.data);
    if (!result.ok) {
      reporter.validationErrors(result.errors);
      process.exit(1);
    }
    reporter.success(`${file} is valid`);
  });

// src/cli.ts
import { Command } from 'commander';
import { validateCommand } from './commands/validate.js';
import { initCommand } from './commands/init.js';
// ... other imports

const program = new Command();
program
  .name('logic-md')
  .description('Developer tools for LOGIC.md files')
  .version('0.1.0');

program.addCommand(validateCommand);
program.addCommand(initCommand);
// ...

program.parse();
```

### Pattern 2: Hashbang Entry + tsup Shims for ESM CLI

**What:** The `src/cli.ts` file starts with `#!/usr/bin/env node`. When tsup bundles it, it detects the hashbang and automatically sets the output file as executable (`chmod +x`). The `package.json` `bin` field points to the compiled output.

**When to use:** Any npm-published CLI tool. This is the standard ESM CLI pattern for 2025+.

**Trade-offs:** tsup's `--shims` flag is required for ESM CLIs using `__dirname`, `__filename`, or `import.meta.url` for asset path resolution. Without shims, template loading breaks in older Node environments. Target Node 20+ to avoid ESM/CJS interop issues entirely.

**Example:**
```typescript
// src/cli.ts (top of file)
#!/usr/bin/env node
import { Command } from 'commander';
// ...

// tsup.config.ts
import { defineConfig } from 'tsup';
export default defineConfig({
  entry: ['src/cli.ts'],
  format: ['esm'],
  target: 'node20',
  shims: true,          // injects __dirname, __filename shims for ESM
  clean: true,
  outDir: 'dist',
});

// package.json (in packages/cli/)
{
  "name": "@logic-md/cli",
  "type": "module",
  "bin": { "logic-md": "./dist/cli.js" },
  "files": ["dist", "src/templates"],
  "exports": {}        // no library exports — CLI only
}
```

**Important:** The `files` field must include BOTH `dist` (compiled JS) AND `src/templates` (static `.md` files). Templates are not compiled — they are read at runtime from the file system. If `src/templates` is omitted from `files`, `logic-md init` will fail after install.

### Pattern 3: Asset Path Resolution with import.meta.url

**What:** Template files live at `src/templates/` and must be locatable at runtime whether the package is installed globally via npm, used locally in the monorepo, or run via `npx`. The only reliable cross-environment pattern for ESM is `new URL()` relative to `import.meta.url`.

**When to use:** Any CLI that ships non-JS files (templates, JSON schemas, config stubs).

**Trade-offs:** `import.meta.url` is ESM-only and requires Node 12.17+. Since the target is Node 20+, this is not a constraint. Do NOT use `__dirname` (CJS-only) or `path.resolve(process.cwd(), ...)` (resolves relative to the user's working directory, not the package install location).

**Example:**
```typescript
// src/lib/template-loader.ts
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const TEMPLATES_DIR = fileURLToPath(
  new URL('../templates', import.meta.url)
);

export async function listTemplates(): Promise<string[]> {
  const files = await readdir(TEMPLATES_DIR);
  return files
    .filter(f => f.endsWith('.md'))
    .map(f => f.replace('.md', ''));
}

export async function loadTemplate(name: string): Promise<string> {
  const filePath = join(TEMPLATES_DIR, `${name}.md`);
  return readFile(filePath, 'utf-8');
}
```

### Pattern 4: Watch Mode as a Validate Pipeline Loop

**What:** `logic-md watch` uses chokidar v5 to watch `.logic.md` / `.md` files. On each `change` event (debounced via `awaitWriteFinish`), it re-runs the validate pipeline. If `--fix` is passed, it also calls `logic-md fmt` auto-normalization. The watcher is a long-lived process that handles SIGINT/SIGTERM for clean shutdown.

**When to use:** The watch command only. Do not use chokidar in other commands.

**Trade-offs:** Chokidar v5 is ESM-only and requires Node 20+. This aligns with the CLI's target environment. The `awaitWriteFinish` option is critical — without it, watching fires on partial writes (especially with editors that write atomically by creating a temp file then renaming).

**Example:**
```typescript
// src/commands/watch.ts
import { watch } from 'chokidar';
import { validateCommand } from './validate.js';
import { reporter } from '../lib/reporter.js';

export const watchCommand = new Command('watch')
  .description('Watch LOGIC.md files and validate on save')
  .argument('[glob]', 'glob pattern to watch', '**/*.logic.md')
  .option('--fix', 'auto-format on save')
  .action(async (glob: string, opts: { fix?: boolean }) => {
    reporter.info(`Watching ${glob} ...`);

    const watcher = watch(glob, {
      ignoreInitial: false,
      awaitWriteFinish: {
        stabilityThreshold: 300,  // ms file size must be stable
        pollInterval: 100,
      },
    });

    watcher.on('add', (path) => runValidate(path, opts));
    watcher.on('change', (path) => runValidate(path, opts));

    process.on('SIGINT', () => {
      watcher.close();
      process.exit(0);
    });
  });

async function runValidate(file: string, opts: { fix?: boolean }) {
  // invoke validate pipeline directly (not via child_process)
  // to avoid spawn overhead on every save
}
```

### Pattern 5: Structural Diff on LogicSpec

**What:** `logic-md diff` parses both files into `LogicSpec` objects via `parse()` + `validate()` from core, then performs a recursive structural diff on the two plain TypeScript objects. It reports: added top-level sections, removed sections, changed scalar values, added/removed named steps, added/removed gates, added/removed contract fields. It does NOT do line-level text diff — it diffs the parsed data model.

**When to use:** The diff command only. No library needed — implement as a focused recursive comparator over `LogicSpec`'s known interface shape.

**Trade-offs:** A custom structural differ is ~80 lines of code and is exactly as deep as the `LogicSpec` interface requires. Using a general-purpose deep-diff library (e.g., `deep-diff`, `microdiff`) would work but adds a dependency for functionality that can be written concisely with knowledge of the schema. Use `microdiff` (600 bytes, zero deps) if the custom implementation becomes complex.

**Key diff sections to report:**
- `reasoning.strategy` changed
- `steps` added/removed/changed (by step name)
- `contracts.inputs/outputs` fields added/removed
- `quality_gates.pre_output/post_output` gates added/removed
- `fallback.strategy` changed
- `imports` refs added/removed

**Example:**
```typescript
// src/commands/diff.ts — structural diff outline
import { parse, validate } from '@logic-md/core';
import type { LogicSpec } from '@logic-md/core';

interface DiffResult {
  added: string[];    // e.g. "steps.analyze"
  removed: string[];
  changed: Array<{ path: string; from: unknown; to: unknown }>;
}

function diffSpecs(a: LogicSpec, b: LogicSpec): DiffResult {
  const result: DiffResult = { added: [], removed: [], changed: [] };

  // Compare reasoning strategy
  if (a.reasoning?.strategy !== b.reasoning?.strategy) {
    result.changed.push({
      path: 'reasoning.strategy',
      from: a.reasoning?.strategy,
      to: b.reasoning?.strategy,
    });
  }

  // Compare steps by name
  const aSteps = new Set(Object.keys(a.steps ?? {}));
  const bSteps = new Set(Object.keys(b.steps ?? {}));
  bSteps.forEach(s => !aSteps.has(s) && result.added.push(`steps.${s}`));
  aSteps.forEach(s => !bSteps.has(s) && result.removed.push(`steps.${s}`));

  // ... repeat pattern for contracts, quality_gates, imports, fallback
  return result;
}
```

---

## Data Flow

### validate Command Flow

```
User: $ logic-md validate agent.logic.md
    ↓
file-utils.ts: readFile(resolved path)
    ↓ raw string
@logic-md/core: parse(raw)
    ↓ ParseResult (ok | errors with line/col)
@logic-md/core: validate(parsed.data)
    ↓ ValidationResult (ok | errors with JSON pointer paths)
reporter.ts: format errors to stderr with colors + exit codes
    ↓
process.exit(0) on success, process.exit(1) on failure
```

### init Command Flow

```
User: $ logic-md init
    ↓
@clack/prompts: interactive wizard
    ├─ "What template?" → list from template-loader.ts
    ├─ "File name?" → default: agent.logic.md
    └─ "Target directory?" → default: .
    ↓
template-loader.ts: loadTemplate(selected)
    ↓ raw LOGIC.md string
Replace placeholder tokens ({{name}}, {{description}})
    ↓
fs.writeFile(resolved output path)
    ↓
reporter.success("Created agent.logic.md")
```

### watch Command Flow

```
User: $ logic-md watch ./agents/ --fix
    ↓
chokidar.watch('**/*.logic.md', { awaitWriteFinish: true })
    ↓ on 'change' event (debounced, write-stable)
[validate pipeline] — same as validate command, in-process
    ↓ if errors: reporter.errors() to stdout (no exit)
    ↓ if --fix and no parse errors: fmt pipeline (normalize YAML)
    ↓ loop — continue watching
```

### diff Command Flow

```
User: $ logic-md diff v1.logic.md v2.logic.md
    ↓
Parse both files: parse() + validate() each
    ↓ two LogicSpec objects
diffSpecs(specA, specB)
    ↓ DiffResult { added[], removed[], changed[] }
reporter.ts: format diff output (git-diff-style, color-coded)
    ↓
process.exit(0) if no diff, process.exit(1) if diff found
(allows use in CI: if logic-md diff old.md new.md; then ...)
```

---

## Integration Points

### New vs Modified Components

| Component | Status | Notes |
|-----------|--------|-------|
| `packages/cli/` | NEW — entire package | Does not exist today |
| `packages/logic-md-core/` | UNCHANGED | CLI imports as read-only consumer; no modifications to core |
| Root `package.json` | MINOR CHANGE | `packages/*` workspace already includes `packages/cli/` via glob; no change needed unless bin install is explicit |
| `tsconfig.json` (root) | NO CHANGE | CLI has its own `tsconfig.json` |

### Internal Boundaries

| Boundary | Communication | Notes |
|----------|---------------|-------|
| `packages/cli/` → `@logic-md/core` | Static ESM import | One-way dependency; core is pure functions with no I/O. CLI owns all file I/O and terminal output. |
| CLI commands → `src/lib/` | Direct in-process import | No events, no shared state between commands |
| CLI templates → file system | `import.meta.url`-relative path | Must work from `node_modules` install and monorepo local dev |
| `logic-md watch` → validate pipeline | In-process function call | Do NOT spawn `child_process` for watch — adds 50-200ms latency per save |
| Shell completion → omelette | Init on first `--setup-completion` flag | One-time user action; not part of normal command flow |

### External Dependencies for packages/cli/

| Package | Version | Purpose | Why |
|---------|---------|---------|-----|
| `commander` | ^14.x | CLI argument parsing + subcommands | 500M weekly downloads, zero deps, 18ms startup. oclif is 85-135ms and adds scaffolding overhead not needed here. |
| `@clack/prompts` | ^0.9.x | Interactive init wizard | Modern alternative to inquirer.js — simpler API, beautiful output, native TypeScript, ESM-first. Inquirer v9+ has ESM migration issues and plugin fragmentation. |
| `chokidar` | ^5.x | File watching for `watch` command | 30M+ repo usage, ESM-only v5 aligns with Node 20 target, `awaitWriteFinish` handles editor atomic writes correctly. |
| `picocolors` | ^1.x | Terminal colors | Zero dependencies, 3x faster than chalk, supports NO_COLOR env variable. |
| `omelette` | ^0.4.x | Shell tab completion (bash/zsh/fish) | Template literal API, automatic `~/.bashrc` and `~/.zshrc` installation, fish support. |
| `tsup` (devDep) | ^8.x | Build: TypeScript → single ESM executable | Handles hashbang detection + chmod automatically, no webpack config, esbuild-backed. |

**Dependency NOT needed:** `yaml` (already a dependency of `@logic-md/core`; do not re-add it in the CLI). The `fmt` command re-serializes by calling `parse()` (which uses gray-matter + yaml internally) and then calling `yaml.stringify()` — but since yaml is a transitive dependency of core, it can be imported without adding it explicitly if the monorepo shares `node_modules`. To be safe in production installs, add it as an explicit dependency.

---

## Build Order for packages/cli/

Commands have the following implementation dependencies:

```
1. src/lib/reporter.ts          — no deps beyond picocolors
        ↓ (used by all commands)
2. src/lib/file-utils.ts        — no deps beyond Node built-ins
        ↓ (used by validate, lint, compile, fmt, diff)
3. src/commands/validate.ts     — uses reporter + file-utils + @logic-md/core
        ↓ (watch, lint depend on validate logic)
4. src/commands/lint.ts         — extends validate with additional rules
5. src/commands/compile.ts      — uses file-utils + @logic-md/core compiler
6. src/commands/fmt.ts          — uses file-utils + @logic-md/core parse + yaml
7. src/commands/diff.ts         — uses file-utils + validate pipeline
        ↓ (diff uses validate internally)
8. src/lib/template-loader.ts   — uses import.meta.url resolution
        ↓
9. src/commands/init.ts         — uses template-loader + @clack/prompts
10. src/commands/test.ts        — uses file-utils + @logic-md/core dag/compiler
11. src/commands/watch.ts       — uses chokidar + validate pipeline inline
12. src/completion.ts           — uses omelette + command name list
13. src/cli.ts                  — assembles all commands
```

**Recommended phase sequencing:**
- **Phase A (foundation):** reporter + file-utils + validate + lint + compile — these are the "base" commands that wrap `@logic-md/core` directly. Lowest risk, highest utility.
- **Phase B (developer UX):** fmt + diff + test — these use the parse result in more sophisticated ways. diff has the most novel logic (structural comparison).
- **Phase C (interactive):** init + templates — requires @clack/prompts and template file distribution; validate the asset path resolution pattern works correctly in a fresh npm install.
- **Phase D (watch + completion):** watch + shell completion — watch is the most complex command (long-lived process, signal handling). Completion is standalone.

---

## Anti-Patterns

### Anti-Pattern 1: Spawning child_process for watch Pipeline

**What people do:** `child_process.exec('logic-md validate ' + file)` inside the chokidar event handler.

**Why it's wrong:** Each file save spawns a new Node.js process (~150ms startup) + tsup resolution overhead. At 10 saves/minute that adds 1.5 seconds of unnecessary latency per minute. Also duplicates error output handling.

**Do this instead:** Call the validate pipeline as an in-process function. The `validateCommand.action` handler is an async function — extract it to a shared `runValidate(file, options)` helper that both the `validate` command and `watch` command call directly.

### Anti-Pattern 2: Putting Template Files in dist/

**What people do:** Include templates in `src/templates/`, compile them into `dist/` via tsup asset copying, then reference them from `dist/templates/`.

**Why it's wrong:** tsup is a JS bundler, not a general asset copier. While tsup can copy files, it adds fragile config and the template files change independently of the compiled JS. The `dist/` directory is gitignored and regenerated on each build.

**Do this instead:** Keep templates in `src/templates/` and include `src/templates` (not `dist`) in the `files` field of `package.json`. Reference them via `import.meta.url` at runtime. This means templates ship exactly as authored and are human-readable in the npm tarball.

### Anti-Pattern 3: Using inquirer.js for the init Wizard

**What people do:** Add `inquirer` or `@inquirer/prompts` (v9+) because it's familiar.

**Why it's wrong:** Inquirer v9+ is ESM-only with a fragmented `@inquirer/prompts` package that broke plugin compatibility. The API requires manual ANSI codes for styling and doesn't have a native group/wizard flow. Its startup weight adds ~80ms to CLI startup.

**Do this instead:** Use `@clack/prompts`. It has a `group()` API purpose-built for multi-step wizards, ships beautiful opinionated styling without config, and is ESM-native with TypeScript types built in.

### Anti-Pattern 4: Library Exports from the CLI Package

**What people do:** Add an `exports` field to `packages/cli/package.json` exposing internal helpers for programmatic use.

**Why it's wrong:** The CLI's internal utilities (reporter, file-utils) are tightly coupled to terminal output and process.exit calls. Exposing them as a library creates an awkward API and muddies the boundary between "developer tool" and "library." If programmatic access to LOGIC.md processing is needed, it belongs in `@logic-md/core`.

**Do this instead:** Keep `"exports": {}` in the CLI package. All programmatic access goes through `@logic-md/core`.

### Anti-Pattern 5: Global State Between Commands

**What people do:** Use a module-level variable (e.g., `let currentConfig = {}`) in `cli.ts` or a shared lib module that watch, validate, and fmt all read and write.

**Why it's wrong:** Commands run independently. When `watch` calls validate inline, any global state that `validate` mutates (error counters, file caches) will bleed across successive file-change events, producing incorrect second-run results.

**Do this instead:** All pipeline functions are pure or accept their state as parameters. The `reporter` can track counts per-invocation if needed (pass a new instance per run). No module-level mutable state.

---

## Scaling Considerations

This is a CLI tool, not a server. "Scaling" means performance under realistic developer usage patterns:

| Concern | At 1 file | At 100 files (--all flag) | At 1000 files (large monorepo) |
|---------|-----------|--------------------------|-------------------------------|
| Validate speed | < 10ms (pure fns, no I/O delay) | ~200ms sequential | Use `Promise.all()` for parallel parse; core is pure and thread-safe |
| Watch mode memory | ~30MB baseline (Node + chokidar) | Same — chokidar watches are inode-based, not memory-proportional | Chokidar handles thousands of watches; OS inode limits are the ceiling |
| Init with templates | Instant (single file copy) | N/A (init creates one file) | N/A |
| Diff performance | < 20ms (object comparison) | N/A (two-file operation) | N/A |

---

## Sources

- Commander.js GitHub and npm: https://github.com/tj/commander.js — subcommand patterns, .addCommand() API (HIGH confidence — official source)
- tsup documentation: https://tsup.egoist.dev/ — hashbang handling, shims, ESM output (HIGH confidence — official source)
- @clack/prompts: https://dev.to/chengyixu/clackprompts-the-modern-alternative-to-inquirerjs-1ohb — comparison with inquirer, group API (MEDIUM confidence — community source, verified via npm)
- chokidar v5 README: https://github.com/paulmillr/chokidar — v5 ESM-only, awaitWriteFinish pattern (HIGH confidence — official source)
- omelette: https://github.com/f/omelette — bash/zsh/fish completion, template literal API (MEDIUM confidence — official source, last updated 2024)
- npm package.json files field: https://docs.npmjs.com/cli/v11/configuring-npm/package-json/ — files array behavior for non-JS assets (HIGH confidence — official npm docs)
- TypeScript ESM/CJS publishing: https://lirantal.com/blog/typescript-in-2025-with-esm-and-cjs-npm-publishing — ESM-only CLI pattern validation (MEDIUM confidence — single expert source)
- picocolors: https://github.com/alexeyraspopov/picocolors — zero-dep color library performance vs chalk (HIGH confidence — official benchmark)
- Structural diff approaches: https://github.com/JashT14/symtrace — AST-based structural diff patterns (LOW confidence — independent project, patterns applicable)

---

*Architecture research for: packages/cli/ — @logic-md/core CLI developer tools*
*Researched: 2026-04-03*
