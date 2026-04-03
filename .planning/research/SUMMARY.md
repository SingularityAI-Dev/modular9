# Project Research Summary

**Project:** @logic-md/cli (Modular9 v1.2 milestone)
**Domain:** CLI developer tool for LOGIC.md agent configuration files
**Researched:** 2026-04-03
**Confidence:** HIGH

## Executive Summary

The v1.2 milestone adds a `packages/cli/` package to the Modular9 monorepo, shipping an npm binary (`logic-md`) that wraps the existing `@logic-md/core` library with a developer-facing command-line interface. The architecture is purely additive — the CLI is a consumer of core's exported pure functions (`parse`, `validate`, `resolve`, `compileWorkflow`, `resolveImports`, `evaluate`) and adds no new reasoning logic. This is the well-understood "CLI as DX layer over a pure function library" pattern used by Prettier, ESLint, Terraform, and Helm. Research found strong prior art and clear patterns for every command in scope. The 8-command surface (`validate`, `lint`, `compile`, `test`, `fmt`, `diff`, `watch`, `init`) maps directly to established CLI tool categories with low implementation risk, provided the ESM compatibility constraint is respected from the first commit.

The most important technical constraint is that `@logic-md/core` is ESM-only (`"type": "module"`), which forces the CLI package to be ESM-only as well. This is a hard constraint that cannot be retrofitted — it must be established in the very first commit of `packages/cli/` via correct `tsconfig.json` settings (`"module": "NodeNext"`, `"moduleResolution": "NodeNext"`) and `package.json` (`"type": "module"`, `"engines": { "node": ">=20.19.0" }`). Every library choice flows from this constraint: commander v14 (ESM-compatible), @clack/prompts v1.2 (ESM-native), chokidar v5 (ESM-only, Node 20+), picocolors v1 (dual CJS/ESM), tsdown v0.20.3 (replaces the now-abandoned tsup). All selected libraries are at their recommended stable versions with ESM compatibility verified via official sources.

The competitive analysis reveals that no existing tool for this domain offers both an interactive init wizard with domain-specific archetypes AND a dry-run DAG simulation command. `logic-md test` is the closest analog to `terraform plan` for AI agent config — a standout differentiator with no current competition. All table-stakes features (validate, lint, compile, fmt, correct exit codes, --json, NO_COLOR) are well-documented patterns with low implementation risk. The highest-complexity commands are `diff` (semantic structural comparison — a custom ~80-line recursive differ over `LogicSpec` is the correct approach; no npm library fits cleanly) and `watch` (long-lived process with SIGINT handling and a silent chokidar v5 glob-removal pitfall that must be actively avoided). Both have clear mitigation strategies.

## Key Findings

### Recommended Stack

The CLI package has a focused 8-dependency footprint added to the existing monorepo. Commander.js v14 is unambiguously correct for the command structure (zero deps, 18ms startup, 500M+ weekly downloads). tsdown v0.20.3 replaces tsup, which is now in maintenance mode with its maintainers recommending migration. The entire stack is ESM-only throughout — no CJS targets, no dual builds needed.

**Core technologies:**
- `commander@14.0.3`: CLI argument parsing and subcommand structure — zero dependencies, de facto standard, 18ms startup vs 85ms for oclif
- `@clack/prompts@1.2.0`: Interactive init wizard — ESM-native, 4KB, functional group API purpose-built for multi-step wizards; replaces inquirer
- `chokidar@5.0.x`: File watching for watch command — ESM-only, Node 20+, industry standard used by Vite/webpack/Vitest
- `fast-glob@3.3.3`: Glob resolution before passing to chokidar v5, which dropped built-in glob support in v4
- `picocolors@1.1.1`: Terminal colors — 7KB, dual CJS/ESM, identical API to chalk at 14x smaller footprint
- `ora@9.3.0`: Spinners for long operations (compilation, DAG resolution) — ESM-only since v6
- `omelette@0.4.17`: Shell tab completion for bash/zsh/fish — CJS, requires `createRequire` interop in ESM package
- `tsdown@0.20.3`: Build tool — Rolldown-based tsup successor, handles hashbang detection and chmod automatically

**Critical version note:** chokidar v5 requires Node 20+. The CLI must declare `"engines": { "node": ">=20.19.0" }`. Node 20.19.0 is the minimum where `require(esm)` is stable (stabilized December 2025). CI must test against both Node 20 and Node 22.

### Expected Features

All 8 commands are P1 for the v1.2 milestone. The feature dependency order is: `validate` (foundation — all others depend on it) → `lint`/`compile`/`fmt` (extend validate) → `test`/`diff` (sophisticated pipeline use) → `watch` (orchestrates the validate loop) → `init` (independent — no core function calls) → shell completion (must be last; reflects the finalized command surface).

**Must have (table stakes):**
- `logic-md validate <file|glob>` — entry point usefulness; wraps parse + validate + resolveImports
- `logic-md lint <file|glob>` — advisory warnings beyond schema (missing descriptions, unreachable steps)
- `logic-md compile <file>` — outputs compileWorkflow() result as JSON to stdout
- Correct exit codes (0 = success, 1 = validation failure, 2 = usage error) — CI pipelines depend on these
- Errors to stderr, clean output to stdout — POSIX standard; CI log parsers break otherwise
- `--json` flag on validate, lint, test — machine-readable output for editors and CI scripts
- `--help` and `--version` on every command — Commander.js generates these automatically
- Colored file:line:col error output — developers have muscle memory for TypeScript compiler format
- `NO_COLOR`/`--no-color` support — mandatory per clig.dev; CI logs accumulate ANSI codes otherwise
- Non-interactive mode when stdin is not a TTY — CI environments hang forever on interactive prompts
- Graceful Ctrl-C / SIGINT handling — watch mode must call `watcher.close()` before exit
- Glob pattern support (`"**/*.logic.md"`) — how developers think about multi-file operations

**Should have (differentiators):**
- `logic-md test` — dry-run DAG simulation ("terraform plan for AI agent config"); no competitor offers this
- `logic-md init` with 10+ archetype templates — interactive wizard; dramatically reduces cold-start friction
- `logic-md fmt` — opinionated canonical formatter with no config options (terraform fmt model), `--check` for CI
- `logic-md watch` — validate-on-save with chokidar; no competitor has built-in watch mode (only editor plugins)
- `logic-md diff` — semantic structural comparison of LogicSpec objects (not line-level text diff)
- Shell completion (bash/zsh/fish) — `logic-md completion` outputs an install script
- `--fix` flag on validate/lint — auto-fix safe issues (missing descriptions, wrong spec_version)

**Defer (v2+):**
- VSCode extension using the CLI as a language server backend
- `logic-md migrate` — semi-automated spec version migration
- Custom lint rule plugins via `@logic-md/lint-rules` package
- `logic-md bundle` — inline all imports into a single self-contained file
- `--strict` flag (promotes lint warnings to errors) and `--graph` flag on test (ASCII DAG) — P2, add after v1.2 ships

**Anti-features confirmed (do not build):**
- `logic-md run` — execution requires LLM keys and the full Modular9 engine; the CLI is an authoring tool, not an execution engine
- LLM-based validation or lint suggestions — violates the sub-50ms validation constraint; makes CI non-deterministic
- Custom formatting config options — opinionated formatter with no options is the lesson from terraform fmt and prettier
- Plugin/package system for CLI lint rule extensions — premature; expose `@logic-md/core` for custom tooling instead

### Architecture Approach

The CLI package is strictly layered: `src/commands/` (one Commander subcommand per file) → `src/lib/` (shared utilities: reporter, file-utils, template-loader) → `@logic-md/core` (read-only consumer). The CLI owns all file I/O and terminal output; core owns all parsing, validation, and compilation logic. No programmatic exports from the CLI package — `"exports": {}` is intentional. Templates live in `src/templates/` (shipped in npm via the `files` field) and are resolved at runtime via `import.meta.url` (the only pattern that works reliably across global install, local monorepo dev, and npx invocation).

**Major components:**
1. `bin/logic-md.js` — hashbang entry point compiled by tsdown with chmod+x applied automatically
2. `src/cli.ts` — Commander program root; assembles all subcommands via `.addCommand()`
3. `src/commands/` (8 files) — each command is an isolated Commander `Command` instance, independently testable without invoking the full CLI program
4. `src/lib/reporter.ts` — unified terminal output (colors, symbols, exit codes) via picocolors
5. `src/lib/file-utils.ts` — all file I/O and path resolution centralized here
6. `src/lib/template-loader.ts` — loads templates via `import.meta.url`-relative paths; lazy-loaded (only on `init` invocation)
7. `src/templates/` (12 .md files) — embedded LOGIC.md archetypes shipped in npm tarball
8. `src/completion.ts` — shell tab completion via omelette

**Recommended build order (implementation dependency sequence):**
- Phase A (foundation): `reporter.ts` → `file-utils.ts` → `validate` → `lint` → `compile`
- Phase B (developer UX): `fmt` → `diff` → `test`
- Phase C (interactive): `template-loader.ts` → `init` + 12 templates
- Phase D (watch + completion): `watch` → `completion.ts` → `cli.ts` final assembly

### Critical Pitfalls

1. **ERR_REQUIRE_ESM — CLI in CJS context consuming ESM-only core** — Set `"type": "module"` in `packages/cli/package.json` and `"module": "NodeNext"` + `"moduleResolution": "NodeNext"` in `packages/cli/tsconfig.json` from the first commit. Use Vitest (not Jest) for testing. This is foundational — TypeScript compilation succeeds even when Node.js would fail at runtime, so the error only surfaces during actual execution.

2. **Chokidar v5 glob removal silently breaks watch mode** — Never pass glob strings to `chokidar.watch()`. Use `fast-glob` to resolve globs to explicit file paths first, then pass the array. The failure is completely silent (no error thrown, watcher just never fires). Requires an integration test that saves a file and asserts the change event fired.

3. **Template dotfiles stripped by npm publish** — npm strips files starting with `.` even when they appear in the `files` field. Name template dotfiles as `_gitignore`, `_npmrc`, `_env.example` and rename them in the `init` command during scaffolding. Verify with `npm pack --dry-run` before every release.

4. **Monorepo build order — CLI importing unbuilt core** — CI must build `packages/logic-md-core/` before testing `packages/cli/`. TypeScript project references mask this at compile time; it only fails at runtime. Add a `pretest` hook verifying `packages/logic-md-core/dist/index.js` exists before the CLI test suite runs.

5. **Bin executable permissions not set after install** — Add `"prepare": "chmod +x dist/cli.js || true"` to the CLI package.json. Test with `npm pack && npm install -g *.tgz` in CI on a fresh environment. The symptom is `permission denied` after global install, indistinguishable from a PATH issue.

6. **Semantic diff false positives from YAML key ordering** — `logic-md diff` must diff the parsed `LogicSpec` objects, not the raw YAML text. Two logically identical specs with different YAML key ordering must produce zero diff output. Normalize before comparing.

7. **`compileWorkflow()` requires a WorkflowContext** — `logic-md test` calls `compileWorkflow()` for dry-run simulation but has no real execution context. A synthetic `WorkflowContext` must be constructed that satisfies the type. The exact fields required are not fully documented — this is a design decision that needs explicit attention before Phase B implementation begins.

## Implications for Roadmap

Based on research, suggested 5-phase structure matching the architecture's explicit build order:

### Phase 1: Package Scaffold and Core Validation Commands

**Rationale:** ESM compatibility is the foundational constraint affecting every subsequent phase. Getting the package structure correct (tsconfig, package.json, build pipeline, CI build order) must come first and cannot be retrofitted. `validate` is the command that every other command depends on — lint, compile, test, fmt, diff, and watch all gate on validate passing first. Building validate end-to-end also proves the entire `@logic-md/core` integration contract before more complex commands are built on top of it.

**Delivers:** Working `packages/cli/` npm package. `logic-md validate` and `logic-md lint` commands. `--json`, `--help`, `--version`, exit codes (0/1/2), stderr/stdout separation, NO_COLOR support all verified. CI pipeline with Node 20 and Node 22 matrix.

**Addresses:** validate, lint, correct exit codes, errors to stderr, --json, --help/--version, --no-color, non-interactive TTY detection

**Avoids:** ERR_REQUIRE_ESM (NodeNext tsconfig from day one), shebang/Node version compatibility (engines field, CI matrix), monorepo build order (pretest hook + CI dependency), bin executable permissions (prepare script + global install CI test)

**Stack used:** commander@14, picocolors@1, tsdown@0.20.3, fast-glob@3.3.3

**Research flag:** Standard patterns — well-documented. No phase-level research needed.

### Phase 2: Compile, Fmt, Init, and Templates

**Rationale:** `compile` and `fmt` are low-complexity commands that wrap core functions directly and extend the validate foundation. `init` is independent of all other commands (calls no core functions) and can be built in this phase because proving the `import.meta.url` asset resolution pattern and the npm `files` field configuration early de-risks the template distribution mechanism before more complex commands depend on stable tooling. The dotfile template naming convention (`_gitignore` not `.gitignore`) must be established before any template files are written.

**Delivers:** `logic-md compile`, `logic-md fmt` (with `--check` for CI), `logic-md init` with 12 archetype templates (analyst, researcher, reviewer, planner, classifier, generator, validator, summarizer, orchestrator, debugger, extractor, minimal). `--fix` flag on validate/lint.

**Addresses:** compile, fmt with --check, init wizard, 10+ archetype templates, --fix flag

**Avoids:** Template dotfile stripping (`_gitignore` convention established before any templates written), `__dirname` vs `import.meta.url` for asset paths, `logic-md fmt` silently rewriting files (require `--write` flag, show diff preview by default)

**Stack used:** @clack/prompts@1.2.0, template-loader.ts with import.meta.url

**Research flag:** @clack/prompts group wizard API is well-documented. import.meta.url resolution is well-documented. No phase-level research needed.

### Phase 3: Test Command (DAG Simulation)

**Rationale:** `logic-md test` is the primary differentiator — the "terraform plan for AI agent config" with no competitor analog. It requires validate + resolveImports + resolve (DAG) + compileWorkflow in sequence, and requires constructing a synthetic WorkflowContext for the dry-run. The mock context requirement is non-trivial and deserves isolation in its own phase to scope the design decision properly. The `--graph` ASCII DAG visualization is included here as it directly enhances the test output.

**Delivers:** `logic-md test <file>` with execution plan output (DAG levels, step order, quality gate count, expression dry-run). `--graph` flag for ASCII DAG visualization.

**Addresses:** test (DAG simulation), human-readable DAG visualization, dry-run without LLM calls

**Avoids:** compileWorkflow() WorkflowContext requirement (mock context designed explicitly before implementation), calling compileWorkflow() in watch mode (watch runs validate only, not compile — performance constraint)

**Stack used:** @logic-md/core (resolve, compileWorkflow), ora@9.3.0 for DAG resolution spinner

**Research flag:** Needs targeted inspection before implementation begins. Read `packages/logic-md-core/dist/*.d.ts` to map the exact `WorkflowContext`/`ExecutionContext` type shape and determine what fields a synthetic context must supply for a no-LLM dry-run.

### Phase 4: Watch Command and Semantic Diff

**Rationale:** `watch` is the most complex command — a long-lived process requiring SIGINT handling, debounce configuration, and the chokidar v5 glob-removal pitfall actively avoided via fast-glob pre-resolution. `diff` requires the most novel logic (custom structural differ over LogicSpec). Grouping them allows the watch integration test (file save triggers change event) and diff identity test (identical specs with different YAML key ordering produce zero diff) to be written as the phase acceptance criteria.

**Delivers:** `logic-md watch` with validate-on-save, optional `--fix` auto-format. `logic-md diff` with semantic structural comparison, human-readable output (not raw JSON paths).

**Addresses:** watch mode (validate-on-save, built-in not editor-dependent), semantic diff (structural not line-level), --fix flag in watch

**Avoids:** Chokidar v5 glob removal (fast-glob pre-resolution, never pass glob string directly), usePolling CPU trap (native fs.watch default, `--poll` as explicit opt-in), child_process spawn for validate in watch (in-process function call only — avoids 150ms spawn overhead per save), semantic diff false positives from YAML key ordering

**Stack used:** chokidar@5.0.x, fast-glob@3.3.3, picocolors@1 for diff output

**Research flag:** Chokidar v5 + fast-glob pre-resolution pattern is explicitly documented in the chokidar v4 migration guide. Standard patterns apply.

### Phase 5: Shell Completion, Packaging, and Release

**Rationale:** Shell completion must be the last feature built because it reflects the finalized command surface. Any command name or flag change after completion scripts are written requires regeneration. This phase also hardens the release pipeline (npm pack dry-run verification, bin permission checks, global install CI test on a fresh environment).

**Delivers:** `logic-md completion bash|zsh|fish` command outputs installable shell script. Verified npm publish pipeline. Global install verified on fresh Node 20 and Node 22 environments. `npm pack --dry-run` in release pipeline confirming template files are present.

**Addresses:** Shell completion (bash/zsh/fish), packaging for npm distribution, release pipeline hardening

**Avoids:** Shell completion edge cases (paths with spaces and `$` characters — delegate to shell native file completion rather than echoing raw paths from Node.js), bin permission denied at global install, completion auto-modifying `~/.zshrc` without user confirmation

**Stack used:** omelette@0.4.17 (with createRequire interop for ESM package)

**Research flag:** omelette's maintenance cadence is unclear (last release 0.4.17, update timeline unknown). Before implementation, write a 10-line proof-of-concept importing omelette via `createRequire` in the ESM CLI package. If the CJS interop proves problematic, fall back to static shell script generation per shell (no npm dependency, trivially testable — the pattern used by the Go cobra library).

### Phase Ordering Rationale

- **Validate-first ordering** is forced by feature dependencies: lint, compile, test, fmt, diff, and watch all require validate to pass before they can run. Building validate first also proves the `@logic-md/core` integration contract before anything else is built on top of it.
- **Init is decoupled from the validation stack** — it calls no core functions and can be built in Phase 2 alongside compile and fmt. Establishing the asset path resolution pattern (`import.meta.url`) and npm `files` field configuration early de-risks template distribution before watch and diff depend on a working build.
- **Test is isolated in Phase 3** because the WorkflowContext mock requirement is a design decision that needs explicit attention. Conflating it with Phase 2's straightforward compile command would hide this complexity.
- **Watch and diff are paired in Phase 4** because both have integration tests with non-trivial acceptance criteria (file system events, semantic identity comparison). Writing them together as a milestone is more rigorous than splitting them.
- **Completion is last by necessity** — it reflects the finalized command surface and any command name change requires regeneration.
- **ESM pitfalls are front-loaded**: ERR_REQUIRE_ESM, monorepo build order, and bin permissions are all Phase 1 concerns. Every subsequent phase builds on a verified ESM foundation.

### Research Flags

Phases needing targeted inspection before implementation begins:
- **Phase 3 (test command):** The `WorkflowContext`/`ExecutionContext` type shape required by `compileWorkflow()` needs direct inspection of `packages/logic-md-core/dist/*.d.ts` before implementation. The mock context design is a key decision point.
- **Phase 5 (shell completion):** omelette CJS interop in an ESM package needs a proof-of-concept before committing to it. Write a 10-line test import via `createRequire` before building the completion command.

Phases with standard patterns (skip additional research):
- **Phase 1:** Commander.js subcommand pattern, ESM package setup, tsdown configuration — all documented via official sources.
- **Phase 2:** @clack/prompts group wizard API and `import.meta.url` asset resolution — both have clear official documentation and real-world examples.
- **Phase 4 (watch):** Chokidar v5 + fast-glob pre-resolution is explicitly documented in the chokidar v4 migration guide. SIGINT handling pattern is standard Node.js.

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | All versions verified via npm registry; ESM compatibility confirmed via official changelogs; tsdown recommendation backed by tsup maintainer's own statement |
| Features | HIGH | Patterns verified against ESLint, Prettier, Terraform, Helm CLIs; @logic-md/core type signatures inspected directly; clig.dev used as authoritative CLI UX reference |
| Architecture | HIGH | Commander.js subcommand pattern, import.meta.url asset resolution, chokidar awaitWriteFinish — all verified via official sources; structural diff approach is custom but well-scoped (~80 lines) |
| Pitfalls | HIGH | Multi-source verification; ERR_REQUIRE_ESM from Node.js core team blog post; chokidar glob removal from v4 migration guide author; template dotfile stripping from official npm issue tracker; bin permissions from openai/codex production incident |

**Overall confidence:** HIGH

### Gaps to Address

- **WorkflowContext mock structure for `logic-md test`:** Research confirmed `compileWorkflow()` requires an `ExecutionContext` / `WorkflowContext` parameter, but the exact type shape was not fully mapped. Before Phase 3 implementation begins, inspect `packages/logic-md-core/dist/*.d.ts` and map the minimum fields a synthetic context must supply for a no-LLM dry-run to succeed without type errors.

- **omelette ESM interop viability:** omelette is a CJS library. The `createRequire` import pattern is documented for this scenario and should work, but it has not been prototyped in this specific monorepo configuration. Before Phase 5 begins, write a 10-line proof-of-concept. If it fails or requires too much ceremony, switch to static shell script generation (per-shell output files, no runtime npm dependency — the cobra/Go pattern).

- **`yaml` as an explicit CLI dependency:** The fmt command re-serializes LOGIC.md using `yaml.stringify()`. Since `yaml` is a transitive dependency of `@logic-md/core`, it may be accessible in a shared `node_modules` environment during development, but this is fragile for production npm installs where hoisting behavior differs. Add `yaml` as an explicit direct dependency of `packages/cli/` with a version constraint that aligns with what core depends on.

## Sources

### Primary (HIGH confidence)
- [Node.js ESM documentation](https://nodejs.org/api/esm.html) — module system behavior, require(esm) stability timeline
- [require(esm) stability — Joyee Cheung, Node.js core team](https://joyeecheung.github.io/blog/2025/12/30/require-esm-in-node-js-from-experiment-to-stability/) — Node 20.19.0 minimum for stable require(esm)
- [Commander.js GitHub releases](https://github.com/tj/commander.js/releases) — v14 current, v15 ESM-only announced May 2026
- [@clack/prompts npm](https://www.npmjs.com/package/@clack/prompts) — v1.2.0 ESM-only, published 2026-04-01
- [chokidar npm](https://www.npmjs.com/package/chokidar) — v5 ESM-only, Node 20+
- [Migrating from chokidar 3.x to 4.x](https://dev.to/43081j/migrating-from-chokidar-3x-to-4x-5ab5) — glob removal from v4 migration guide author
- [tsdown introduction](https://tsdown.dev/guide/) — tsup successor, v0.20.3 current
- [tsup GitHub maintenance note](https://github.com/egoist/tsup) — maintainer recommendation to migrate to tsdown
- [picocolors GitHub](https://github.com/alexeyraspopov/picocolors) — 7KB, dual CJS/ESM, benchmark vs chalk
- [ora npm](https://www.npmjs.com/package/ora) — v9.3.0, ESM-only since v6
- [Command Line Interface Guidelines (clig.dev)](https://clig.dev/) — authoritative source for exit codes, stderr/stdout, --json, NO_COLOR, TTY detection
- [terraform fmt reference](https://developer.hashicorp.com/terraform/cli/commands/fmt) — opinionated no-config formatting pattern
- [npm/cli Issue #4149](https://github.com/npm/cli/issues/4149) — bin executable permissions bug
- [npm/npm Issue #13106](https://github.com/npm/npm/issues/13106) — files field + dotfile stripping behavior
- [Smuggling dotfiles in npm packages — johnnyreilly](https://johnnyreilly.com/smuggling-gitignore-npmrc-in-npm-packages) — `_gitignore` convention origin
- [bin/codex.js missing execute permission — openai/codex #9520](https://github.com/openai/codex/issues/9520) — real production case 2024
- @logic-md/core type signatures — inspected directly from `packages/logic-md-core/dist/*.d.ts`

### Secondary (MEDIUM confidence)
- [TypeScript in 2025 with ESM — Liran Tal](https://lirantal.com/blog/typescript-in-2025-with-esm-and-cjs-npm-publishing) — NodeNext tsconfig recommendation, practitioner analysis
- [npm trends: commander vs oclif vs yargs](https://npmtrends.com/commander-vs-oclif-vs-yargs) — download volumes and startup benchmarks
- [@clack/prompts vs Inquirer comparison](https://dev.to/chengyixu/clackprompts-the-modern-alternative-to-inquirerjs-1ohb) — size comparison, API ergonomics
- [omelette GitHub](https://github.com/f/omelette) — bash/zsh/fish completion API (last major release 0.4.17; maintenance cadence unclear)
- [dyff semantic YAML diff](https://github.com/homeport/dyff) — structural diff reference implementation and approach
- [The Complete Guide to Building Developer CLI Tools in 2026](https://dev.to/chengyixu/the-complete-guide-to-building-developer-cli-tools-in-2026-a96) — 12 rules of CLI UX

### Tertiary (LOW confidence)
- [Structural diff patterns — symtrace](https://github.com/JashT14/symtrace) — AST-based diff patterns; applicable to LogicSpec differ design but single low-confidence source

---
*Research completed: 2026-04-03*
*Ready for roadmap: yes*
