# Phase 16: Shell Completion, Packaging, and Release - Research

**Researched:** 2026-04-04
**Domain:** Shell completion scripts (bash/zsh/fish) + npm global packaging verification
**Confidence:** HIGH

## Summary

Phase 16 has two independent workstreams: (1) implementing `logic-md completion bash|zsh|fish` that outputs installable shell scripts, and (2) verifying the package installs cleanly via `npm install -g`. Both are achievable with the existing toolchain with no new runtime dependencies required.

For shell completion, the project already recorded a decision in STATE.md: "omelette ESM interop (createRequire) needs proof-of-concept before committing; fallback is static shell scripts (cobra pattern)." Research confirms that the **static script approach is the correct choice** — omelette is pure CJS with a CoffeeScript codebase (last published over a year ago, v0.4.17), has no `exports` field, and while it *can* be shimmed via `createRequire` (which is already used in the codebase for `package.json`), the library is abandoned and adds unnecessary complexity. The static approach produces fully self-contained scripts, has zero runtime dependencies, and is the pattern used by production CLIs (gh, cobra-based tools).

For packaging, `npm pack --dry-run --json` already confirms the package includes `dist/cli.js` + all 12 `templates/*.logic.md` files. Templates use no dotfiles (safe from npm's dotfile stripping). The only open concern is the **package name mismatch**: the package is named `@logic-md/cli` but the success criteria says `npm install -g logic-md`. This requires a name change to `logic-md` (unscoped) or a separate wrapper package. Based on existing architecture, the simplest fix is renaming the package from `@logic-md/cli` to `logic-md` in package.json.

**Primary recommendation:** Implement static shell completion scripts (bash/zsh/fish) as string literals emitted by a `completion` command, rename the npm package from `@logic-md/cli` to `logic-md`, and verify packaging with `npm pack --dry-run`.

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| COMP-01 | `logic-md completion bash\|zsh\|fish` outputs shell completion script | Static script strings generated per-shell; `completion` command registered like other commands |
| COMP-02 | Completion covers all commands, flags, and .logic.md file paths | Static scripts enumerate all 8 commands + per-command flags; file completion uses shell-native `_files` / `compgen -f` mechanisms |
</phase_requirements>

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| commander | ^14.0.0 (already installed) | Register `completion` subcommand | Already in use; no new dependency needed |
| Node.js built-ins | fs, path, url | Write completion command action | Zero overhead |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| omelette | 0.4.17 (CJS) | Dynamic shell completion | NOT recommended — see Architecture Patterns below |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Static shell scripts | omelette via createRequire | omelette is abandoned, CoffeeScript, CJS-only; static is zero-dep and fully auditable |
| Static shell scripts | tabtab 3.0.2 | tabtab has 6 dependencies including inquirer 6, dated, not ESM-compatible |
| Rename to `logic-md` | Keep `@logic-md/cli` + wrapper | Wrapper adds indirection; simple rename is cleaner |

**Installation:** No new packages needed.

## Architecture Patterns

### Recommended Project Structure
```
packages/cli/src/commands/
├── completion.ts         # new file — emits bash/zsh/fish scripts to stdout
packages/cli/src/
├── cli.ts               # add registerCompletionCommand call (existing pattern)
```

### Pattern 1: Static Shell Script Emission (Cobra Pattern)

**What:** `logic-md completion <shell>` prints a static completion script to stdout. The user pipes/sources it into their shell config. The script is a hardcoded string with shell-native completion machinery.

**When to use:** Always. All 8 commands and their flags are known at build time. No dynamic lookups needed. File-path completion uses shell-native mechanisms (not custom code).

**Bash completion script structure:**
```bash
# Source: gh CLI completion output (verified pattern)
# ~/.bash_completion.d/logic-md or sourced via ~/.bashrc
_logic_md_completion() {
  local cur prev words cword
  _init_completion || return

  local commands="validate lint fmt compile init test watch diff completion"

  case "${prev}" in
    validate|lint|fmt|watch)
      # file completion for .logic.md files
      COMPREPLY=($(compgen -f -- "${cur}"))
      return ;;
    compile|test|diff)
      COMPREPLY=($(compgen -f -- "${cur}"))
      return ;;
    completion)
      COMPREPLY=($(compgen -W "bash zsh fish" -- "${cur}"))
      return ;;
    --template)
      COMPREPLY=($(compgen -W "analyst classifier debugger extractor generator minimal orchestrator planner researcher reviewer summarizer validator" -- "${cur}"))
      return ;;
  esac

  if [[ "${cur}" == -* ]]; then
    case "${words[1]}" in
      validate) COMPREPLY=($(compgen -W "--json --fix --no-color" -- "${cur}")) ;;
      lint)     COMPREPLY=($(compgen -W "--json --fix --no-color" -- "${cur}")) ;;
      fmt)      COMPREPLY=($(compgen -W "--check --no-color" -- "${cur}")) ;;
      compile)  COMPREPLY=($(compgen -W "--no-color" -- "${cur}")) ;;
      init)     COMPREPLY=($(compgen -W "--template --output --name --list --no-color" -- "${cur}")) ;;
      test)     COMPREPLY=($(compgen -W "--step --input --json --no-color" -- "${cur}")) ;;
      watch)    COMPREPLY=($(compgen -W "--fix --no-color" -- "${cur}")) ;;
      diff)     COMPREPLY=($(compgen -W "--no-color" -- "${cur}")) ;;
      completion) COMPREPLY=() ;;
      *)        COMPREPLY=($(compgen -W "--help --version" -- "${cur}")) ;;
    esac
    return
  fi

  COMPREPLY=($(compgen -W "${commands}" -- "${cur}"))
}
complete -F _logic_md_completion logic-md
```

**Zsh completion script structure:**
```zsh
# #compdef logic-md
# Place in $fpath or source via: source <(logic-md completion zsh)
_logic_md() {
  local state
  _arguments \
    '1: :->command' \
    '*: :->args'

  case $state in
    command)
      _values 'command' \
        'validate[validate LOGIC.md files]' \
        'lint[lint for advisory issues]' \
        'fmt[format to canonical style]' \
        'compile[compile to JSON]' \
        'init[scaffold new file]' \
        'test[simulate execution]' \
        'watch[watch for changes]' \
        'diff[compare two files]' \
        'completion[output shell completion script]'
      ;;
    args)
      case ${words[2]} in
        validate|lint) _arguments '--json' '--fix' '--no-color' '*:file:_files' ;;
        fmt|watch)     _arguments '--check' '--no-color' '*:file:_files' ;;
        compile|test)  _arguments '--no-color' ':file:_files' ;;
        init)          _arguments '--template:template:(analyst classifier debugger extractor generator minimal orchestrator planner researcher reviewer summarizer validator)' '--output' '--name' '--list' '--no-color' ;;
        diff)          _arguments '--no-color' ':file1:_files' ':file2:_files' ;;
        completion)    _arguments ':shell:(bash zsh fish)' ;;
      esac
      ;;
  esac
}
_logic_md "$@"
```

**Fish completion script structure:**
```fish
# Place in ~/.config/fish/completions/logic-md.fish
# or source via: logic-md completion fish | source
set -l commands validate lint fmt compile init test watch diff completion

complete -c logic-md -f -n "__fish_use_subcommand" -a validate -d "Validate LOGIC.md files"
complete -c logic-md -f -n "__fish_use_subcommand" -a lint -d "Lint for advisory issues"
complete -c logic-md -f -n "__fish_use_subcommand" -a fmt -d "Format to canonical style"
complete -c logic-md -f -n "__fish_use_subcommand" -a compile -d "Compile to JSON"
complete -c logic-md -f -n "__fish_use_subcommand" -a init -d "Scaffold new file"
complete -c logic-md -f -n "__fish_use_subcommand" -a test -d "Simulate execution"
complete -c logic-md -f -n "__fish_use_subcommand" -a watch -d "Watch for changes"
complete -c logic-md -f -n "__fish_use_subcommand" -a diff -d "Compare two files"
complete -c logic-md -f -n "__fish_use_subcommand" -a completion -d "Output shell completion script"

# Per-command flags
complete -c logic-md -n "__fish_seen_subcommand_from validate lint" -l json -d "Machine-readable JSON output"
complete -c logic-md -n "__fish_seen_subcommand_from validate lint" -l fix -d "Auto-fix safe issues"
complete -c logic-md -n "__fish_seen_subcommand_from fmt" -l check -d "Check formatting without writing"
complete -c logic-md -n "__fish_seen_subcommand_from test" -l step -d "Test single step" -r
complete -c logic-md -n "__fish_seen_subcommand_from test" -l input -d "JSON input context" -r
complete -c logic-md -n "__fish_seen_subcommand_from test" -l json -d "Machine-readable JSON output"
complete -c logic-md -n "__fish_seen_subcommand_from init" -l template -d "Named template" -r -a "analyst classifier debugger extractor generator minimal orchestrator planner researcher reviewer summarizer validator"
complete -c logic-md -n "__fish_seen_subcommand_from init" -l output -d "Output file" -r -F
complete -c logic-md -n "__fish_seen_subcommand_from init" -l name -d "Agent name" -r
complete -c logic-md -n "__fish_seen_subcommand_from init" -l list -d "List available templates"
complete -c logic-md -n "__fish_seen_subcommand_from watch" -l fix -d "Auto-format on save"

# --no-color for all subcommands
for cmd in validate lint fmt compile init test watch diff
  complete -c logic-md -n "__fish_seen_subcommand_from $cmd" -l no-color -d "Disable colored output"
end
```

### Pattern 2: Completion Command Registration (Existing Pattern)

**What:** Register `completion` command following the exact same `registerXCommand(program, colors)` pattern used by all other commands.

**Example:**
```typescript
// src/commands/completion.ts
import type { Command } from 'commander'
import type { Colors } from '../output/color.js'

const BASH_SCRIPT = `...static bash script string...`
const ZSH_SCRIPT = `...static zsh script string...`
const FISH_SCRIPT = `...static fish script string...`

export function registerCompletionCommand(program: Command, _colors: Colors): void {
  program
    .command('completion')
    .description('Output shell completion script')
    .argument('<shell>', 'shell type: bash, zsh, or fish')
    .option('--no-color', 'disable colored output')
    .action((shell: string) => {
      const scripts: Record<string, string> = {
        bash: BASH_SCRIPT,
        zsh: ZSH_SCRIPT,
        fish: FISH_SCRIPT,
      }
      if (!scripts[shell]) {
        process.stderr.write(`error: unknown shell '${shell}'. Supported: bash, zsh, fish\n`)
        process.exit(2)
      }
      process.stdout.write(scripts[shell] + '\n')
    })
}
```

**Installation instructions (printed to stderr or documented):**
```
# bash
logic-md completion bash >> ~/.bash_completion
# or: source <(logic-md completion bash)

# zsh
logic-md completion zsh >> ~/.zshrc
# or add to $fpath: logic-md completion zsh > /usr/local/share/zsh/site-functions/_logic-md

# fish
logic-md completion fish > ~/.config/fish/completions/logic-md.fish
# or: logic-md completion fish | source
```

### Pattern 3: Package Name for Global Install

**What:** The npm package is named `@logic-md/cli`. The success criteria requires `npm install -g logic-md`. These are different install commands. The package name must change to `logic-md` (unscoped) for the success criteria to pass literally.

**Fix:** Change `"name": "@logic-md/cli"` to `"name": "logic-md"` in `packages/cli/package.json`. The `bin` entry `"logic-md"` stays the same. The workspace reference in root `package.json` must be updated from `@logic-md/cli` to `logic-md`. Internal imports from `@logic-md/core` are unaffected.

**Note on scoped packages:** `npm install -g @logic-md/cli` would also work if the name stays scoped, but scoped packages require `--access public` on first publish. If the success criteria specifically says `logic-md` (unscoped), rename is required.

### Pattern 4: Package Verification (Pre-Release Gate)

**What:** Run `npm pack --dry-run --json` and assert expected files are present.

**Current pack output (verified 2026-04-04):**
```
dist/cli.js          — ✅ 55,811 bytes (bundled, +x)
package.json         — ✅ included
templates/analyst.logic.md    — ✅
templates/classifier.logic.md — ✅
templates/debugger.logic.md   — ✅
templates/extractor.logic.md  — ✅
templates/generator.logic.md  — ✅
templates/minimal.logic.md    — ✅
templates/orchestrator.logic.md — ✅
templates/planner.logic.md    — ✅
templates/researcher.logic.md — ✅
templates/reviewer.logic.md   — ✅
templates/summarizer.logic.md — ✅
templates/validator.logic.md  — ✅
Total: 14 files, 79,092 bytes unpacked
```

No dotfiles in templates — the dotfile stripping pitfall (documented in PITFALLS.md) does not apply here. All templates use the `.logic.md` extension.

### Anti-Patterns to Avoid

- **Using omelette:** CoffeeScript CJS library, abandoned (published >1 year ago), adds 26KB dependency for functionality achievable with a 50-line TypeScript string template.
- **Using tabtab:** Has 6 dependencies (inquirer 6, mkdirp 0.5.1), heavily dated, not ESM-compatible natively.
- **Dynamic completion (cobra `__complete` subcommand):** Requires shell to invoke the binary on every tab press. For a validator CLI with static commands, the overhead is unnecessary and adds latency.
- **CJS require() for shell scripts:** No CJS needed for static string output.
- **Skipping `--no-color` on completion command:** All commands use this flag — add it even though completion output is plain text (for consistency with PKG-06 requirement already met).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Shell completion | Custom completion framework | Static script strings | All commands/flags are static; no dynamic lookups needed |
| Package verification | Custom publish script | `npm pack --dry-run --json` | Built-in npm feature, zero setup |
| Global install test | Manual test | `npm install -g <tarball>` from pack output | Reproducible local test |

**Key insight:** Shell completion for a static CLI with known commands is a solved problem — the scripts are essentially configuration files, not runtime code.

## Common Pitfalls

### Pitfall 1: Package Name / Scoped vs Unscoped
**What goes wrong:** Package published as `@logic-md/cli` but success criteria says `npm install -g logic-md` — these are different commands, test will fail.
**Why it happens:** Package was named with org scope (`@logic-md/`) for monorepo clarity during development, but the installable command should be unscoped for user ergonomics.
**How to avoid:** Rename `packages/cli/package.json` `name` field from `@logic-md/cli` to `logic-md` before publishing. Update workspace reference in root `package.json`.
**Warning signs:** `npm install -g logic-md` returns `404 Not Found` even after publish.

### Pitfall 2: Bash Completion Init Function Availability
**What goes wrong:** The bash completion script uses `_init_completion` from `bash-completion` package. On macOS with Bash 3 (default), this function may not be available.
**Why it happens:** macOS ships bash 3.2 with a minimal `bash-completion` package. `_init_completion` is part of `bash-completion 2.x` which requires bash 4+.
**How to avoid:** Include a fallback in the bash script (same pattern `gh` uses):
```bash
__logic_md_init_completion() {
  COMPREPLY=()
  _get_comp_words_by_ref "$@" cur prev words cword
}
# Use _init_completion if available, else fallback
_init_completion -s 2>/dev/null || __logic_md_init_completion
```
**Warning signs:** Completion works on Linux but not macOS with default bash.

### Pitfall 3: Zsh Completion Not Auto-Loaded
**What goes wrong:** User places script in `~/.zshrc` instead of `$fpath`, causing duplication on every shell start.
**Why it happens:** There are two installation methods for zsh: source-at-startup (`.zshrc`) and fpath autoloading (`.zsh/completions/`). The instructions must be explicit.
**How to avoid:** The completion script must include clear inline installation comments. Print install instructions to stderr when the completion command is run (not to stdout, which carries the script).
**Warning signs:** Zsh startup slows down, users report duplicate completion entries.

### Pitfall 4: Fish Completion `source` Behavior Difference
**What goes wrong:** `logic-md completion fish | source` works in fish 3.x but the pipe-to-source idiom varies by shell version.
**Why it happens:** Fish 3.x supports `source` from stdin. Earlier versions may not.
**How to avoid:** Recommend the file-based installation as primary (`> ~/.config/fish/completions/logic-md.fish`) and pipe-to-source as an alternative for testing.
**Warning signs:** Fish completion works when piped but not after restart.

### Pitfall 5: tsup Bundle + import.meta.url for Templates
**What goes wrong:** After renaming the package, the `TEMPLATES_DIR` path resolution must still work in global install context.
**Why it happens:** The init command uses `dirname(fileURLToPath(import.meta.url)) + '../templates'`. In the bundled `dist/cli.js`, `import.meta.url` points to `dist/cli.js`, so `../templates` resolves to `templates/` next to `dist/`. This is correct for global installs.
**How to avoid:** No change needed — the current resolution is already correct. `npm pack` confirms both `dist/` and `templates/` are included at the right relative paths.
**Warning signs:** `logic-md init` throws `ENOENT: no such file or directory, scandir '/usr/local/lib/node_modules/logic-md/templates'` after global install.

### Pitfall 6: Missing `publishConfig` for Scoped → Unscoped Rename
**What goes wrong:** If keeping the scoped name and using `publishConfig` to redirect, npm does not support name overrides via `publishConfig` — the package name in the registry is always the `name` field.
**Why it happens:** Common misunderstanding that `publishConfig.name` overrides the registry name. It does not — `publishConfig` only overrides `registry`, `access`, and `tag`.
**How to avoid:** Rename directly in `package.json`. No workarounds.

## Code Examples

Verified patterns from official sources and existing codebase:

### Completion Command Registration (follows existing registerXCommand pattern)
```typescript
// Source: codebase pattern — src/commands/validate.ts, lint.ts, etc.
// src/commands/completion.ts
import type { Command } from 'commander'
import type { Colors } from '../output/color.js'

export function registerCompletionCommand(program: Command, _colors: Colors): void {
  program
    .command('completion')
    .description('Output shell completion script for bash, zsh, or fish')
    .argument('<shell>', 'shell type: bash, zsh, or fish')
    .addHelpText('after', `
Examples:
  $ logic-md completion bash >> ~/.bash_completion
  $ logic-md completion zsh > ~/.zsh/completions/_logic-md
  $ logic-md completion fish > ~/.config/fish/completions/logic-md.fish`)
    .action((shell: string) => {
      const scripts: Record<string, string> = {
        bash: BASH_COMPLETION,
        zsh: ZSH_COMPLETION,
        fish: FISH_COMPLETION,
      }
      if (!(shell in scripts)) {
        process.stderr.write(`error: unsupported shell '${shell}'\nSupported shells: bash, zsh, fish\n`)
        process.exit(2)
      }
      process.stdout.write(scripts[shell])
    })
}
```

### Package Name Rename
```json
// packages/cli/package.json — change name field only
{
  "name": "logic-md",
  "version": "0.0.0",
  "type": "module",
  "bin": {
    "logic-md": "./dist/cli.js"
  },
  "files": ["dist", "templates"]
}
```

### Verify Package Contents
```bash
npm pack --dry-run --json 2>/dev/null | node -e "
  const data = require('fs').readFileSync('/dev/stdin', 'utf8');
  const pkg = JSON.parse(data)[0];
  const paths = pkg.files.map(f => f.path);
  console.log('Files:', paths.length);
  console.assert(paths.includes('dist/cli.js'), 'dist/cli.js missing');
  console.assert(paths.some(p => p.startsWith('templates/')), 'templates missing');
  console.log('OK');
"
```

### Test Global Install Locally
```bash
# Pack, install globally from tarball, verify binary works
npm pack && npm install -g ./logic-md-0.0.0.tgz
logic-md --help
logic-md --version
logic-md completion bash | head -5
npm uninstall -g logic-md
rm logic-md-*.tgz
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| omelette for Node CLI completion | Static scripts or cobra `__complete` pattern | 2020-2022 | omelette is unmaintained; static scripts are preferred for simple CLIs |
| tabtab (npm install-based completion) | Static scripts | 2021+ | tabtab v3 has heavy deps, unmaintained |
| Global install `npm install -g` | Still valid but users prefer `npx` | 2018+ | Both patterns are valid; `npm install -g` remains the standard for CLI tools |

**Deprecated/outdated:**
- omelette 0.4.17: Published 2023, no ESM exports, CoffeeScript source, no maintainer activity. Avoid.
- tabtab 3.0.2: Published 2019, inquirer 6 dependency, not ESM-compatible. Avoid.

## Open Questions

1. **Unscoped rename: `logic-md` vs `@logic-md/cli`**
   - What we know: Success criteria says `npm install -g logic-md` — this requires unscoped `logic-md` package name
   - What's unclear: Whether the project intends to keep the scoped name (ergonomic difference only)
   - Recommendation: Rename to `logic-md` unscoped; lower friction for users, directly matches success criteria

2. **Completion script installation instructions placement**
   - What we know: `logic-md completion bash` should print the script to stdout (for piping)
   - What's unclear: Whether to print install instructions to stderr after the script, or rely on docs/help text
   - Recommendation: Print the script to stdout only; add install instructions in the command's `--help` text via `addHelpText('after', ...)` — consistent with how other commands handle extended help

3. **File completion for .logic.md extension filtering**
   - What we know: `validate`, `lint`, etc. accept `<files...>` — ideally completion shows only `.logic.md` files
   - What's unclear: Whether to use shell-native extension filtering (complex, shell-specific) or just show all files
   - Recommendation: Show all files — simpler scripts, no shell-specific extension filter syntax to maintain. Users typing partial paths see relevant completions without added complexity.

## Sources

### Primary (HIGH confidence)
- Codebase inspection — `packages/cli/package.json`, `src/cli.ts`, `src/commands/*.ts`, `dist/cli.js` (verified 2026-04-04)
- `npm pack --dry-run --json` output — packages/cli (verified 2026-04-04, 14 files, 79KB)
- `gh completion --shell bash|zsh|fish` — verified cobra pattern output (verified 2026-04-04)
- omelette source (`src/omelette.js`) — extracted via `npm pack omelette` (verified 2026-04-04)
- omelette README via GitHub — ESM import support, shell list, setupShellInitFile API (verified 2026-04-04)

### Secondary (MEDIUM confidence)
- npm info omelette — version 0.4.17, CJS, "Proprietary" license, published >1 year ago
- npm info commander — version 14.0.3, no built-in completion (confirmed via changelog and typings)
- npm info tabtab — version 3.0.2, 6 dependencies including old inquirer 6

### Tertiary (LOW confidence)
- Knowledge of npm scoped package `--access public` requirement for first publish (training data — verify with `npm publish --help` at release time)

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — verified from codebase + package inspections
- Architecture: HIGH — static script pattern confirmed from `gh` reference + omelette source analysis
- Pitfalls: HIGH — package name pitfall confirmed by reading success criteria vs package.json; template resolution verified in dist/cli.js; dotfile concern confirmed not applicable (no dotfiles in templates)

**Research date:** 2026-04-04
**Valid until:** 2026-05-04 (stable domain — shell completion scripts don't change)
