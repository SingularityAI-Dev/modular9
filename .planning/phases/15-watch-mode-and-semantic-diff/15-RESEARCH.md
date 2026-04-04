# Phase 15: Watch Mode and Semantic Diff - Research

**Researched:** 2026-04-04
**Domain:** File watching (chokidar v5), structural object diffing (microdiff), terminal UX (ANSI clear), CLI command wiring (commander)
**Confidence:** HIGH

---

## Summary

Phase 15 adds two new top-level commands to the `packages/cli/` package: `logic-md watch` and `logic-md diff`. Both are self-contained and depend only on the validate/lint/fmt machinery already shipped in Phase 12 (the roadmap lists Phase 12 as the dependency, not 14, meaning watch and diff are independent of test).

**Watch mode** wraps an FSWatcher around the file system, debounces change events, runs the existing `validateFile` + `lintFile` logic in-process (no subprocess), and uses ANSI escape codes to clear and repaint the terminal on every save. The `--fix` variant calls the `toCanonical` formatter before re-running validation — matching the same pattern used by `logic-md fmt`.

**Semantic diff** parses both files into `LogicSpec` objects using the `@logic-md/core` `validate()` pipeline, then compares the parsed structures section-by-section (not the raw YAML text). This guarantees that YAML key-ordering differences produce zero output. The diff command does not need a general-purpose deep-differ — given the bounded `LogicSpec` schema, hand-iterating each section produces cleaner, more human-readable output than mapping raw `microdiff` paths. However, `microdiff` is useful as a helper inside each section to detect changes within nested objects (e.g., individual step fields).

**Primary recommendation:** Add chokidar v5 and microdiff as runtime dependencies; implement watch and diff as two new command files (`src/commands/watch.ts` and `src/commands/diff.ts`) following the identical `registerXCommand(program, colors)` pattern used by all prior commands.

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| WATCH-01 | `logic-md watch <file\|dir>` watches `.logic.md` and `LOGIC.md` files for changes | chokidar v5 `watch()` with `ignored` pattern; tinyglobby already available for initial expansion |
| WATCH-02 | Watch re-runs validate + lint on each file change with debounce | 100–200 ms `setTimeout` debounce per path; reuse `validateFile` and `lintFile` from existing commands |
| WATCH-03 | Watch uses clear/replace terminal output (not scrolling) | `\x1B[2J\x1B[H` + `\x1B[3J` ANSI escape codes via `process.stdout.write`; picocolors already in deps |
| WATCH-04 | `logic-md watch --fix` auto-formats files on save — formatting errors do not accumulate across saves | Call `toCanonical()` + `writeFileSync` before re-running validate; import from fmt module (or extract to shared util) |
| DIFF-01 | `logic-md diff <file1> <file2>` shows structural differences grouped by section | Parse both files with `validate()` from `@logic-md/core`; iterate `LogicSpec` sections |
| DIFF-02 | Diff reports added/removed/changed steps, contracts, gates, and reasoning config | Map over steps keys, contracts.inputs/outputs, quality_gates.pre_output/post_output, reasoning fields |
| DIFF-03 | Diff output uses human-readable labels, not raw JSON paths | Map section keys to display strings: `steps` → "Steps", `contracts.inputs` → "Contract Inputs", etc. |
</phase_requirements>

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| chokidar | 5.0.0 | Cross-platform file watching — FSWatcher with `change`, `add`, `unlink` events | Industry standard for Node.js CLI watch mode; ESM-only v5 matches project ESM-only constraint; Node 20 minimum aligns with project target |
| microdiff | 1.5.0 | Fast zero-dependency structural object diff returning typed `{type, path, value, oldValue}` array | Used inside diff sections where field-level comparison is needed; smaller/faster than deep-diff; full TS types |

### Supporting (already in project — no new installs needed for these)
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| yaml (already installed) | ^2.8.0 | Parse YAML frontmatter for `toCanonical` in `--fix` watch mode | Already used by `fmt.ts` |
| tinyglobby (already installed) | ^0.2.0 | Initial file expansion when watch target is a glob/dir | Already used by validate/lint/fmt |
| picocolors (already installed) | ^1.1.0 | Colored terminal output for diff labels and watch status | Already used project-wide |
| @logic-md/core (already installed) | * | Parse + validate both files in diff; reuse validateFile logic in watch | All commands already import this |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| chokidar v5 | node:fs `watch()` built-in | `node:fs.watch` has platform-dependent edge cases on macOS (uses FSEvents) and Linux (inotify limits); chokidar normalizes these; the 1-dependency footprint of chokidar v5 makes it the right call |
| chokidar v5 | chokidar v4 | v4 supports CJS+ESM; v5 is ESM-only. Project is already ESM-only (`"type":"module"` in package.json, NodeNext tsconfig, tsup ESM format). v5 is appropriate |
| microdiff | Hand-written recursive differ | For the bounded LogicSpec schema, a hybrid approach is better: hand-iterate sections for grouping/labels, use microdiff only for per-item field comparison within steps |
| microdiff | deep-object-diff | microdiff is 5x smaller, faster, full TS types; acceptable for this use case |

**Installation (new dependencies only):**
```bash
npm install chokidar microdiff --workspace packages/cli
```

---

## Architecture Patterns

### Recommended Project Structure
```
packages/cli/src/commands/
├── watch.ts        # New: registerWatchCommand
├── diff.ts         # New: registerDiffCommand
├── validate.ts     # Existing — reuse validateFile() (export it)
├── lint.ts         # Existing — reuse lintFile() (export it)
└── fmt.ts          # Existing — reuse toCanonical() (export it)
```

The key pattern is: **extract shared logic from existing commands into exportable functions** so watch can call validate + lint + fmt without duplicating code or spawning subprocesses.

### Pattern 1: Watch Command Structure
**What:** chokidar FSWatcher over matched files, debounced per-file, clears terminal and reprints on every change
**When to use:** WATCH-01 through WATCH-04

```typescript
// Source: chokidar v5 README + established CLI watch patterns
import { watch } from 'chokidar'

const LOGIC_MD_PATTERN = /\.(logic\.md|LOGIC\.md)$/i

const watcher = watch(targetPaths, {
  ignored: (path: string) => !LOGIC_MD_PATTERN.test(path) && !fs.statSync(path).isDirectory(),
  persistent: true,
  ignoreInitial: false,
  awaitWriteFinish: { stabilityThreshold: 100, pollInterval: 50 },
})

const debounceTimers = new Map<string, ReturnType<typeof setTimeout>>()

watcher.on('change', (filePath: string) => {
  const existing = debounceTimers.get(filePath)
  if (existing) clearTimeout(existing)
  debounceTimers.set(filePath, setTimeout(() => {
    debounceTimers.delete(filePath)
    runValidation(filePath, options)
  }, 150))
})
```

**awaitWriteFinish with stabilityThreshold: 100** is critical. Many editors write files atomically (write to tmp, then rename), which causes two rapid events. Without this, validation runs on a partially-written file and produces spurious errors.

### Pattern 2: Terminal Clear + Repaint
**What:** ANSI escape codes to clear screen and move cursor to top before reprinting results
**When to use:** WATCH-03 requirement

```typescript
// Source: verified ANSI standard — works on macOS, Linux, Windows Terminal
function clearScreen(): void {
  process.stdout.write('\x1B[3J\x1B[2J\x1B[H')
  // \x1B[3J — clear scrollback buffer
  // \x1B[2J — clear visible screen
  // \x1B[H  — cursor to top-left
}
```

The project already uses picocolors and respects `NO_COLOR`. The watch header should also respect `NO_COLOR` by checking the existing `detectColorSupport()` / `makeColors()` pattern.

### Pattern 3: Semantic Diff — Section-by-Section
**What:** Parse both files into `LogicSpec`, iterate each section, compare fields, emit human-readable change lines
**When to use:** DIFF-01, DIFF-02, DIFF-03

```typescript
// Source: LogicSpec type from @logic-md/core dist/types.d.ts
import diff from 'microdiff'
import { validate } from '@logic-md/core'

function diffLogicSpecs(a: LogicSpec, b: LogicSpec): DiffSection[] {
  const sections: DiffSection[] = []

  // Steps: compare keys present in a vs b
  const aSteps = Object.keys(a.steps ?? {})
  const bSteps = Object.keys(b.steps ?? {})
  const added = bSteps.filter(s => !aSteps.includes(s))
  const removed = aSteps.filter(s => !bSteps.includes(s))
  const changed = aSteps.filter(s => bSteps.includes(s) && diff(a.steps![s], b.steps![s]).length > 0)
  sections.push({ label: 'Steps', added, removed, changed })

  // Reasoning config
  const reasoningChanges = diff(a.reasoning ?? {}, b.reasoning ?? {})
  if (reasoningChanges.length > 0) {
    sections.push({ label: 'Reasoning Config', changes: reasoningChanges })
  }

  // Contracts
  // ... similar for contracts.inputs, contracts.outputs, quality_gates sections
}
```

Key invariant: both files are parsed through `validate()` before diffing. If either fails validation, the diff command exits 1 with the validation errors. This prevents diffing malformed specs.

### Pattern 4: Registering New Commands in cli.ts
**What:** Each command is a `registerXCommand(program, colors)` call
**When to use:** Wire watch.ts and diff.ts into existing cli.ts

```typescript
// Add to src/cli.ts (same pattern as all 6 existing commands)
import { registerWatchCommand } from './commands/watch.js'
import { registerDiffCommand } from './commands/diff.js'
// ...
registerWatchCommand(program, colors)
registerDiffCommand(program, colors)
```

### Anti-Patterns to Avoid
- **Spawning subprocesses for validate/lint in watch:** Adds ~300ms startup overhead per save. Run in-process by importing shared `validateFile()` and `lintFile()` functions directly.
- **No debounce on watch events:** Editors emit 2-4 change events per save. Without debounce, validation runs multiple times showing flickering output.
- **Diffing raw YAML text with a line differ:** Violates DIFF-03 (human-readable labels) and fails the key ordering test (DIFF-04 in success criteria). Always diff parsed `LogicSpec` objects.
- **Using `ignoreInitial: true` in chokidar:** Watch mode should show an initial validation pass when started (so developer sees current file state immediately on launch).

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Cross-platform file watching | Custom `fs.watch` wrapper | chokidar v5 | `fs.watch` on macOS sometimes emits `rename` instead of `change`; chokidar normalizes this across all platforms |
| Object deep comparison | Recursive differ | microdiff | Cycles, array index tracking, type changes — all handled; microdiff is <1kb and zero-dependency |
| ANSI screen clearing | Platform detection branch | `'\x1B[3J\x1B[2J\x1B[H'` directly | All modern terminals (macOS Terminal, iTerm2, Windows Terminal, VS Code integrated) support this sequence |

**Key insight:** The watch command's value comes from zero-latency in-process validation, not from the file watching itself. Keep validation logic in shared, importable functions — not locked inside commander action handlers.

---

## Common Pitfalls

### Pitfall 1: Atomic Writes Not Handled
**What goes wrong:** Many editors (VS Code, vim, neovim) write files atomically: write to a temp file, then rename over the original. This produces a `rename` + `add` event sequence rather than a `change` event. Without `awaitWriteFinish`, the watcher fires on the rename before the new content is flushed.
**Why it happens:** `fs.watch` races with editor write completion.
**How to avoid:** Set `awaitWriteFinish: { stabilityThreshold: 100, pollInterval: 50 }` in chokidar options. This holds the event until file size is stable for 100ms.
**Warning signs:** Validation errors on correct files immediately after save; errors disappear if you save a second time.

### Pitfall 2: Watch Does Not Terminate Cleanly
**What goes wrong:** `chokidar.watch({ persistent: true })` keeps the Node.js event loop alive forever — correct for watch mode, but SIGINT must be caught to close the watcher gracefully.
**Why it happens:** No cleanup handler installed.
**How to avoid:** `process.on('SIGINT', () => { watcher.close().then(() => process.exit(0)) })`

### Pitfall 3: Diff on Parse-Failed File Produces Misleading Output
**What goes wrong:** If one file fails `validate()`, comparing a partial/undefined spec object to a full one produces nonsensical diff output.
**Why it happens:** Not validating before diffing.
**How to avoid:** Always run `validate()` on both files first. If either returns `ok: false`, print the validation errors and exit 1 before running any diff logic.

### Pitfall 4: watch --fix Accumulating Formatting Errors
**What goes wrong:** If `--fix` re-formats a file, chokidar sees the `writeFileSync` as another `change` event, triggering another format cycle.
**Why it happens:** The formatter's own write triggers the watcher.
**How to avoid:** After `writeFileSync` in `--fix` mode, cancel the debounce timer for that file for a brief window (~500ms) to suppress the formatter-induced re-trigger. A simple `Set<string>` of "just-formatted" paths with a 500ms TTL is sufficient.

### Pitfall 5: chokidar v5 glob patterns removed
**What goes wrong:** chokidar v5 removed built-in glob pattern support. Passing `"**/*.logic.md"` directly to `watch()` will not work.
**Why it happens:** v5 breaking change — glob expansion removed from library.
**How to avoid:** Use tinyglobby (already in project) to expand glob patterns to absolute paths first, then pass the path array to `chokidar.watch()`. For directory targets, pass the directory path directly and filter in the `change` event handler using a regex test against the filename.

---

## Code Examples

Verified patterns from official sources and project conventions:

### Watch Command — Minimal Skeleton
```typescript
// src/commands/watch.ts
import { watch } from 'chokidar'
import { readFileSync, writeFileSync } from 'node:fs'
import type { Command } from 'commander'
import type { Colors } from '../output/color.js'
import { validateFile } from './validate.js'   // exported shared fn
import { lintFile } from './lint.js'            // exported shared fn
import { toCanonical } from './fmt.js'          // exported shared fn

const LOGIC_MD_RE = /(\.(logic\.md)$|^LOGIC\.md$)/i

export function registerWatchCommand(program: Command, colors: Colors): void {
  program
    .command('watch')
    .description('Watch LOGIC.md files and validate on change')
    .argument('<paths...>', 'files or directories to watch')
    .option('--fix', 'auto-format files on save')
    .option('--no-color', 'disable colored output')
    .action(async (paths: string[], options: { fix?: boolean }) => {
      // ... initial validation pass, then watcher setup
    })
}
```

### Diff Command — LogicSpec Section Iteration
```typescript
// src/commands/diff.ts
import diff from 'microdiff'
import { readFileSync } from 'node:fs'
import { validate } from '@logic-md/core'
import type { LogicSpec } from '@logic-md/core'

function diffSpecs(a: LogicSpec, b: LogicSpec): string[] {
  const lines: string[] = []

  // Steps section
  const aStepNames = Object.keys(a.steps ?? {})
  const bStepNames = Object.keys(b.steps ?? {})
  const added = bStepNames.filter(n => !aStepNames.includes(n))
  const removed = aStepNames.filter(n => !bStepNames.includes(n))
  const changed = aStepNames.filter(n =>
    bStepNames.includes(n) && diff(a.steps![n], b.steps![n]).length > 0
  )
  if (added.length || removed.length || changed.length) {
    lines.push('Steps:')
    added.forEach(n => lines.push(`  + added: ${n}`))
    removed.forEach(n => lines.push(`  - removed: ${n}`))
    changed.forEach(n => lines.push(`  ~ changed: ${n}`))
  }

  // Reasoning config
  const reasoningDiffs = diff(a.reasoning ?? {}, b.reasoning ?? {})
  if (reasoningDiffs.length > 0) {
    lines.push('Reasoning Config:')
    for (const d of reasoningDiffs) {
      const path = d.path.join('.')
      if (d.type === 'CREATE') lines.push(`  + ${path}: ${String(d.value)}`)
      else if (d.type === 'REMOVE') lines.push(`  - ${path}: ${String(d.oldValue)}`)
      else lines.push(`  ~ ${path}: ${String(d.oldValue)} → ${String(d.value)}`)
    }
  }

  // Contracts (inputs, outputs)
  // Quality gates (pre_output, post_output, invariants)
  // Fallback config
  // (same pattern)

  return lines
}
```

### ANSI Screen Clear
```typescript
// Source: ANSI VT100 standard — verified working on macOS, Linux, Windows Terminal
function clearScreen(): void {
  if (process.stdout.isTTY) {
    process.stdout.write('\x1B[3J\x1B[2J\x1B[H')
  }
}
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| chokidar with 13 deps, CJS+ESM | chokidar v5: ESM-only, 1 dep | Nov 2025 | Drop-in for ESM projects; cannot use in CJS projects |
| Glob support in chokidar | Globs removed, use `node:fs/promises glob` or tinyglobby | Sep 2024 (v4) | Must expand globs before passing to watch() |
| `fs.watch` raw events | chokidar normalized events with platform abstraction | Ongoing | chokidar remains the standard despite fs improvements |

**Deprecated/outdated:**
- chokidar v3 (CJS-only, 13 deps): Do not use — old lock files may reference this, update to v5
- `node:fs.watch` for production watch CLIs: Technically works but has known macOS edge cases with atomic writes

---

## Open Questions

1. **Should `logic-md watch` accept glob patterns or only file/directory paths?**
   - What we know: chokidar v5 removed glob support; tinyglobby is already a project dependency
   - What's unclear: Whether users will expect `logic-md watch "**/*.logic.md"` or `logic-md watch .`
   - Recommendation: Accept directories (pass to chokidar directly) and explicit file paths; do not support glob patterns in watch to avoid the tinyglobby pre-expand complexity. The success criteria shows `logic-md watch .` — directory is the primary use case.

2. **Should diff exit 1 when differences exist, or only on error?**
   - What we know: `git diff` exits 1 when differences exist; `diff` on Unix exits 1 for differences; this is the standard convention
   - What's unclear: Not explicitly stated in DIFF-01/02/03 requirements
   - Recommendation: Follow Unix convention — exit 1 if there are differences, exit 0 if files are identical, exit 2 for usage errors (wrong number of args, file not found). This makes `logic-md diff` composable in CI scripts.

3. **How should watch output header look when NO_COLOR is set?**
   - What we know: All other commands respect `detectColorSupport()` / `--no-color`
   - Recommendation: Use the existing `colors` object passed to `registerWatchCommand`; same pattern used by all commands.

---

## Validation Architecture

> Skipped — `workflow.nyquist_validation` is not present in `.planning/config.json` (only `workflow.research`, `workflow.plan_check`, `workflow.verifier` are set; `nyquist_validation` is absent/false).

---

## Sources

### Primary (HIGH confidence)
- chokidar v5 jsDocs.io API reference (https://www.jsdocs.io/package/chokidar) — watch() signature, FSWatcher events, ChokidarOptions types
- chokidar README on GitHub (https://github.com/paulmillr/chokidar/blob/main/README.md) — awaitWriteFinish, ignored, persistent options
- microdiff GitHub (https://github.com/AsyncBanana/microdiff) — diff() signature, Difference type shape (type/path/value/oldValue), v1.5.0
- @logic-md/core dist/types.d.ts (local) — LogicSpec, all section interfaces (Step, Contracts, QualityGates, Reasoning, Fallback)
- packages/cli/src/commands/*.ts (local) — all existing command patterns, Colors type, formatError/formatSuccess, commander exit code conventions
- packages/cli/tsconfig.json + tsup.config.ts (local) — ESM-only constraint confirmed; NodeNext moduleResolution

### Secondary (MEDIUM confidence)
- Node.js docs (https://nodejs.org/docs/latest/api/fs.html) — fs.watch Stability 2; confirmed cross-platform caveats
- WebSearch results confirming chokidar v5 ESM-only, Node 20 minimum (Nov 2025)
- ANSI VT100 escape codes (`\x1B[3J\x1B[2J\x1B[H`) — cross-verified with multiple GitHub gists and npm ansi-escapes library documentation

### Tertiary (LOW confidence)
- None — all critical claims verified against official sources or local codebase

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — chokidar v5 and microdiff verified against official sources; project ESM constraint confirmed from tsconfig
- Architecture: HIGH — patterns derived directly from existing CLI commands in the codebase
- Pitfalls: MEDIUM-HIGH — atomic write pitfall verified from chokidar docs; fmt-induced re-trigger is a known watch pattern problem; diff-on-invalid verified from logic

**Research date:** 2026-04-04
**Valid until:** 2026-05-04 (chokidar and microdiff are stable; 30-day window)
