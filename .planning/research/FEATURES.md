# Feature Research

**Domain:** CLI developer tool for LOGIC.md config/schema files
**Researched:** 2026-04-03
**Confidence:** HIGH — patterns verified against ESLint, Prettier, Terraform, Helm, jsonnet, docker compose CLIs; Node.js CLI guidelines from clig.dev; @logic-md/core type signatures inspected directly

---

## Context: What Already Exists

`@logic-md/core` exports these pure functions (no I/O, no CLI wrapper):

- `parse(fileContent: string): ParseResult` — extracts YAML frontmatter from LOGIC.md
- `validate(fileContent: string): ValidationResult` — JSON Schema validation with line numbers
- `resolve(steps: Record<string, Step>): DagResult` — DAG topological sort, cycle/missing-dep detection
- `resolveImports(spec: LogicSpec, basedir: string): ImportResult` — follows `imports:` refs, circular-import detection
- `evaluate(template: string, context: ExpressionContext): unknown` — evaluates `{{ }}` expressions
- `compileStep(spec, stepName, context): CompiledStep` — compiles a single step
- `compileWorkflow(spec, context): CompiledWorkflow` — compiles full workflow with DAG levels

The CLI's job is to wire these functions to files, user prompts, watch loops, and formatted output. The CLI adds no new reasoning logic — it is purely a developer experience layer.

---

## Feature Landscape

### Table Stakes (Users Expect These)

Features developers expect from any config-file CLI tool. Missing these makes the tool feel unfinished or untrustworthy.

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| `logic-md validate <file>` — basic file validation | Every schema-based tool (ESLint, Prettier, Helm, Terraform, jsonnet) has a validate/check command as the entry point. Without it there is no core usefulness. | LOW | Wraps `parse()` + `validate()` + `resolveImports()`. Exit 0 on success, exit 1 on any error. Errors to stderr with line:col. |
| Correct exit codes — 0 success / 1 error / 2 usage | Scripts and CI depend on exit codes. A CLI that exits 0 on validation failure is broken by definition. Terraform, ESLint, and Prettier all follow this pattern. | LOW | Map: 0 = valid, 1 = validation failure, 2 = bad args/usage. Document in `--help`. |
| Errors to stderr, clean output to stdout | Standard POSIX behavior. Tools that mix errors into stdout break pipes and CI log parsers. clig.dev lists this as mandatory. | LOW | Validation errors, warnings, debug logs → stderr. Machine-readable output (--json), compiled output → stdout. |
| `--help` on every command and subcommand | Developer instinct is to try `--help` before reading docs. Terraform, ESLint, and Helm all provide per-command help. | LOW | Commander.js auto-generates this; write good descriptions. Include one example per command. |
| `--version` flag | Standard for any installed CLI tool. Required for bug reports and dependency pinning. | LOW | Pull from `package.json` version field. |
| Colored, human-readable error output with file:line:col | ESLint, Prettier, TypeScript — all show `file:line:col message`. Developers have muscle memory for this format. | LOW | @logic-md/core `ValidationError` already has `path`, `line`, `column`. Format as `filename:line:col  ERROR  message`. Use chalk/kleur for color; respect NO_COLOR env. |
| `--json` flag for machine-readable output | Allows CI, editors, and other tools to consume output without text parsing. clig.dev recommends `--json` as standard. Redocly CLI, ESLint all support it. | LOW | Output `{ ok: boolean, errors: ValidationError[], file: string }` to stdout. |
| Glob pattern support for multi-file operations | `logic-md validate "**/*.logic.md"` is how developers think. ESLint and Prettier both accept globs. Single-file only feels incomplete. | LOW | Use `fast-glob` or `globby`. Works for validate, fmt, lint. |
| `logic-md lint <file>` — lint warnings beyond schema | ESLint has warnings vs errors. Prettier has --check. Terraform has tflint. A lint command reports advisory issues (missing `description`, empty steps, unused imports) without being fatal. | MEDIUM | Separate from validate (schema errors = fatal). Lint rules: missing step descriptions, unreachable steps, expressions referencing undefined variables. Uses `resolve()` + `evaluate()`. |
| `logic-md compile <file>` — output compiled form | Terraform plan, helm template, jsonnet — all have a "show me what this compiles to" command. Compile wraps `compileWorkflow()` and writes the result. | LOW | Output to stdout as JSON. Requires valid file first (validate before compile). |
| Non-interactive mode when stdin is not a TTY | CI environments, pipes, scripts. A CLI that prompts in a non-TTY context hangs forever. ESLint, Prettier, Terraform all detect TTY. | LOW | Check `process.stdin.isTTY`. Skip prompts, disable spinners, output plain text in non-TTY. |
| `--no-color` / `NO_COLOR` env variable respect | Standard across all developer tooling. clig.dev mandates it. Without this, CI logs have ANSI escape codes. | LOW | Check `process.env.NO_COLOR` and `--no-color` flag. Use chalk with `{level: 0}` when disabled. |
| Graceful Ctrl-C handling | Watch mode, long operations. Leaving zombie processes or corrupted temp files is a DX failure. Terraform and Docker compose both clean up on SIGINT. | LOW | Catch `SIGINT`/`SIGTERM`. Call chokidar `.close()` before exit in watch mode. |

### Differentiators (Competitive Advantage)

Features that make `logic-md` CLI meaningfully better than what developers would build themselves or expect from a generic YAML tool.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| `logic-md init` — interactive scaffolding with archetype templates | Competing tools (eslint --init, helm create, terraform init) provide init workflows. For LOGIC.md, an opinionated init with 10+ agent archetypes dramatically reduces cold-start friction. No other LOGIC.md tooling offers this. | MEDIUM | Use `@clack/prompts` (4KB, beautiful defaults, group wizard API). Prompt: archetype → name → strategy → features. Writes `agent.logic.md` to cwd. |
| 10+ built-in agent archetypes as init templates | Templates are what make init commands valuable. ESLint has rule presets; helm has chart types; terraform has module patterns. LOGIC.md needs "Analyst", "Researcher", "Reviewer", "Planner", "Classifier", etc. | MEDIUM | Templates are embedded YAML strings (no filesystem dependency). Each template uses the correct `ReasoningStrategy` type and correct section structure. See Template Archetypes section below. |
| `logic-md test` — dry-run DAG simulation | No other config CLI for this domain has a "simulate execution" command. Terraform plan is the closest analog. `logic-md test` runs `parse() → validate() → resolveImports() → resolve()` and prints the execution plan (DAG levels, step order, branch paths) without calling any LLM. | MEDIUM | Output: DAG levels table, step execution order, quality gate count, expression evaluation dry-run. Uses `compileWorkflow()` with synthetic context. |
| `logic-md watch` — validate-on-save with auto-format | ESLint and Prettier don't have watch modes built into their CLI (they rely on editor plugins). A dedicated watch mode that runs validate + optional auto-fmt on every save is a DX improvement for iterative LOGIC.md authoring. | MEDIUM | Use chokidar v5 (ESM-only, Node 20+). Debounce 300ms. Clear terminal on each run. Show pass/fail with timestamp. --fix flag runs fmt automatically. |
| `logic-md fmt` — format/normalize LOGIC.md files | Terraform fmt, jsonnetfmt, and prettier are all "opinionated, no-options formatters". A canonical format for LOGIC.md means diffs show logical changes only, not whitespace churn. | MEDIUM | Opinionated key ordering (spec_version, name, description, imports, reasoning, steps, contracts, quality_gates, decision_trees, fallback, global, visual, metadata). Canonical YAML serialization. `--check` flag for CI (exits 1 if not canonical). |
| `logic-md diff` — semantic structural comparison | git diff shows line changes. `logic-md diff` shows structural changes: "step 'analyze' added confidence threshold", "contract field 'output' type changed string→object". dyff and graphtage show this is a real category of developer tool. | HIGH | Parse both files with `parse()`. Structural diff on the `LogicSpec` object tree. Group by section (reasoning, steps, contracts, etc.). Show added/removed/changed keys with human labels, not JSON paths. |
| Shell completion — bash/zsh/fish | Tab completion for commands, flags, and file paths reduces friction for daily-use CLIs. Redocly CLI, oclif-based CLIs all ship completion commands. | MEDIUM | `logic-md completion bash|zsh|fish` command that outputs shell script. User adds to `.bashrc`/`.zshrc`/`config.fish`. Complete: commands, flags, `.logic.md` files in cwd. Use `tabtab` or Commander.js completion hooks. |
| `--fix` flag on validate/lint — auto-fix safe issues | ESLint's `--fix` flag is one of its most-used features. For LOGIC.md, auto-fixable issues are: missing `description` fields (add empty string), wrong spec_version (update to current). Only safe, lossless fixes. | MEDIUM | Track which validation errors are auto-fixable. Write repaired content back only when `--fix` is passed. Show diff of what was fixed. Never auto-fix structural issues (branches, schema changes). |
| Human-readable DAG visualization in test output | Terraform plan shows a resource graph. `logic-md test --graph` shows the step dependency tree as ASCII art. Makes it immediately obvious if a step has no path to completion. | MEDIUM | Use a simple ASCII tree renderer. Show DAG levels as columns. Mark parallel steps. Show expressions on branches. Uses `DagSuccess.levels` from `resolve()`. |
| `logic-md validate --strict` — fail on warnings | Lint warnings become errors. This is the pattern for CI gates in ESLint (`--max-warnings 0`) and Prettier (`--check`). Allows gradual strictness ratchet. | LOW | Pass `--strict` flag to promote all lint warnings to exit code 1. Simple flag on top of existing validate output. |

### Anti-Features (Commonly Requested, Often Problematic)

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| LLM-based validation or lint suggestions | "Can the CLI suggest improvements using AI?" sounds useful | Requires API keys, internet access, adds latency. Violates the sub-50ms validation constraint established in PROJECT.md. Makes CI non-deterministic. A CLI tool should be fast, offline, and deterministic. | Static lint rules catch most real issues. Add LLM-powered suggestions to the visual editor (already exists) not the CLI. |
| `logic-md run` — actually execute the workflow | Developers will ask "can I just run it from CLI?" | Execution requires LLM API keys, the full Modular9 execution engine (BullMQ, agent-runner), and a running backend. The CLI is a developer tool for authoring — not an execution engine. Adding execution makes the CLI a separate product. | `logic-md test` shows the plan. Actual execution belongs to the Modular9 canvas or the @logic-md execution runtime (future package). |
| Custom formatting rules / `.logic-md-fmt.json` config | Prettier fought this battle and lost time to it initially. "I want 2-space indent but you use 4" | An opinionated formatter with no options is the lesson from terraform fmt and prettier. Per-project format configs create inconsistency across teams and packages. | Single canonical format, no configuration. Teams adopt it or fork. Consistency is the value, not flexibility. |
| Watch mode that auto-reloads a running execution | "Watch the workflow and re-run it when I save" | Re-running executions requires LLM calls, API keys, and the execution engine. Watch mode should be fast (50ms validate cycle) not slow (10s+ LLM roundtrip). | `watch` validates only. The Modular9 visual editor handles live execution with the actual engine. |
| Plugin/package system for CLI extensions | "Let me add my own lint rules via npm" | For a developer tool at this stage, a plugin system adds maintenance burden and version compatibility surface area before the core rules are even validated. ESLint regretted the plugin ecosystem complexity. | Ship opinionated built-in rules. Expose `@logic-md/core` for custom tooling. Revisit plugin architecture once core rules are stable. |
| Interactive REPL / `logic-md shell` | Sounds like a power feature | Most LOGIC.md operations are file-based — parse, validate, format. A REPL adds a full interactive runtime for marginal utility. The visual editor in Modular9 already serves iterative authoring. | The combination of watch + validate + test covers the interactive development loop better than a REPL. |
| `logic-md upgrade` — auto-migrate to new spec versions | Schema migrations are complex — what happens when spec v2 adds required fields? | Auto-migration that makes semantic choices (default values for new required fields) can corrupt agent configs silently. | Provide a migration guide. The fmt command handles cosmetic normalization safely. Structural migrations are manual with a documented changelog. |

---

## Template Archetypes (10+ Built-In Templates for `logic-md init`)

Each template maps to a `ReasoningStrategy` and pre-populates the most relevant sections of `LogicSpec`. Templates are embedded YAML strings — no filesystem fetching required.

| Archetype | Strategy | Pre-Populated Sections | Use Case |
|-----------|----------|------------------------|----------|
| `analyst` | `cot` | reasoning, steps (gather→analyze→synthesize), contracts, quality_gates | Data analysis, report generation |
| `researcher` | `react` | reasoning, steps (search→evaluate→summarize), contracts, quality_gates | Information gathering with tool use |
| `reviewer` | `reflection` / `cot` | reasoning, steps (read→critique→score), quality_gates (rubric), self_verification | Code review, document review |
| `planner` | `plan-execute` | reasoning, steps (decompose→plan→sequence), decision_trees | Task decomposition, project planning |
| `classifier` | `cot` | reasoning, steps (read→classify→justify), contracts (output: category field) | Content classification, routing |
| `generator` | `tot` | reasoning, steps (brainstorm→select→generate), quality_gates, fallback | Creative generation with selection |
| `validator` | `cot` | reasoning, steps (parse→check→report), contracts (strict), quality_gates | Input validation, compliance checking |
| `summarizer` | `cot` | reasoning, steps (read→extract→condense), contracts (output: summary field) | Summarization, TL;DR generation |
| `orchestrator` | `plan-execute` | reasoning, steps (assess→route→delegate), decision_trees, nodes, edges | Multi-agent workflow orchestration |
| `debugger` | `react` | reasoning, steps (observe→hypothesize→verify→fix), quality_gates (self_verification) | Debugging, root cause analysis |
| `extractor` | `cot` | reasoning, steps (parse→identify→extract→structure), contracts (output schema) | Structured data extraction |
| `minimal` | `cot` | reasoning only (spec_version, name, reasoning) | Blank slate with correct structure |

---

## Feature Dependencies

```
[validate command]
    └──requires──> [@logic-md/core: parse(), validate(), resolveImports()]
    └──enhances──> [lint command] (lint extends validate with advisory checks)

[lint command]
    └──requires──> [validate command] (must be schema-valid to run structural lint)
    └──requires──> [@logic-md/core: resolve(), evaluate()]

[compile command]
    └──requires──> [validate command] (validate must pass first)
    └──requires──> [@logic-md/core: compileWorkflow()]

[test command]
    └──requires──> [validate command]
    └──requires──> [@logic-md/core: resolve(), compileWorkflow()]
    └──enhances──> [--graph flag] (ASCII DAG visualization)

[fmt command]
    └──requires──> [@logic-md/core: parse()] (parse frontmatter to re-serialize)
    └──enhances──> [watch command] (--fix flag calls fmt automatically)

[diff command]
    └──requires──> [@logic-md/core: parse()] (parse both files)
    └──requires──> [validate command] (warn if either file is invalid)

[watch command]
    └──requires──> [validate command] (runs validate on each change)
    └──requires──> [chokidar v5] (file system watcher)
    └──enhances──> [fmt command] (--fix flag auto-formats on change)

[init command]
    └──requires──> [@clack/prompts] (interactive wizard)
    └──requires──> [template library] (10+ embedded YAML archetypes)
    └──independent──> [all other commands] (scaffolding only, no @logic-md/core)

[shell completion]
    └──requires──> [all commands finalized] (completion reflects command surface)
    └──requires──> [tabtab or Commander completion] (shell script generation)

[--fix flag on validate/lint]
    └──requires──> [fmt command] (reuses fmt formatting logic)
    └──enhances──> [watch command] (auto-fix in watch mode)

[--json flag]
    └──requires──> [any output-producing command] (orthogonal to all commands)
    └──independent──> [human-readable output] (two parallel output paths)
```

### Dependency Notes

- **validate is the foundation:** Every other command (lint, compile, test, fmt, diff, watch) depends on parse + validate passing. Build and test validate first. All other commands gate on it.
- **test requires compile:** `logic-md test` uses `compileWorkflow()` which requires a valid, import-resolved spec. The test command must call validate → resolveImports → compileWorkflow in sequence before simulating.
- **init is independent:** The init command does not call any @logic-md/core functions. It only writes files. This means it can be built and tested in isolation, before validate works.
- **fmt is pure:** The fmt command does parse() → canonical serialization → write. It never calls validate. This is intentional — you should be able to format an invalid file to fix formatting issues before fixing schema errors.
- **watch orchestrates others:** Watch is not a feature itself — it runs a loop of validate (+ optionally fmt --fix). Build validate and fmt first; watch just calls them.
- **shell completion must be last:** Completion scripts reflect the final command surface. If commands change, completion scripts must be regenerated. Build completion after all commands are finalized.

---

## MVP Definition

### Launch With (v1.2 CLI)

Minimum viable for the CLI milestone. These commands are the stated goal in PROJECT.md.

- [ ] `logic-md validate <file|glob>` — core usefulness, wraps parse + validate + resolveImports
- [ ] `logic-md lint <file|glob>` — advisory checks beyond schema (missing descriptions, unreachable steps)
- [ ] `logic-md compile <file>` — outputs compileWorkflow() result as JSON
- [ ] `logic-md test <file>` — dry-run DAG simulation with execution plan output
- [ ] `logic-md fmt <file|glob>` — canonical format with `--check` for CI
- [ ] `logic-md watch <file|glob>` — validate-on-save with chokidar
- [ ] `logic-md init` — interactive wizard with 10+ archetype templates
- [ ] `logic-md diff <file-a> <file-b>` — semantic structural comparison
- [ ] `logic-md completion bash|zsh|fish` — shell tab completion script output
- [ ] Correct exit codes (0/1/2) on all commands
- [ ] `--json` flag on validate, lint, test
- [ ] `--fix` flag on validate, lint (auto-fix safe issues)
- [ ] `NO_COLOR`/`--no-color` support
- [ ] `--help` and `--version` on all commands

### Add After Validation (v1.2.x)

Add once core commands ship and developer feedback arrives.

- [ ] `--strict` flag — promotes lint warnings to errors (high request from CI users)
- [ ] `--graph` flag on test — ASCII DAG visualization (enhances test output)
- [ ] Watch mode auto-open in terminal (OS notification on fix)
- [ ] `logic-md validate --schema` — print the JSON Schema used for validation (useful for editor integrations)
- [ ] JSON Schema output for editor language server integration (enables VSCode extension)

### Future Consideration (v2+)

- [ ] VSCode extension using the CLI as its language server backend
- [ ] `logic-md migrate` — semi-automated spec version migration guide
- [ ] Custom lint rule plugins via `@logic-md/lint-rules` package
- [ ] `logic-md bundle` — inline all imports into a single self-contained file

---

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| validate | HIGH | LOW | P1 |
| lint | HIGH | MEDIUM | P1 |
| compile | MEDIUM | LOW | P1 |
| test (DAG simulation) | HIGH | MEDIUM | P1 |
| fmt | HIGH | MEDIUM | P1 |
| watch | HIGH | MEDIUM | P1 |
| init (with templates) | HIGH | MEDIUM | P1 |
| 10+ archetype templates | HIGH | MEDIUM | P1 |
| diff (semantic) | MEDIUM | HIGH | P1 |
| shell completion | MEDIUM | MEDIUM | P1 |
| --json flag | HIGH | LOW | P1 |
| --fix flag | MEDIUM | MEDIUM | P1 |
| correct exit codes | HIGH | LOW | P1 |
| --strict mode | MEDIUM | LOW | P2 |
| --graph flag (test) | MEDIUM | MEDIUM | P2 |
| JSON Schema print command | LOW | LOW | P2 |
| VSCode extension | HIGH | HIGH | P3 |
| logic-md migrate | MEDIUM | HIGH | P3 |
| plugin lint rules | LOW | HIGH | P3 |

**Priority key:**
- P1: Must have for v1.2 CLI milestone launch
- P2: Add after v1.2 ships if feedback requests it
- P3: Future consideration, post v1.2

---

## Competitor Feature Analysis

| Feature | ESLint CLI | Prettier CLI | Terraform CLI | Helm CLI | Our Approach |
|---------|------------|--------------|---------------|----------|--------------|
| Validate/check | `eslint .` | `prettier --check` | `terraform validate` | `helm lint` | `logic-md validate` (wraps @logic-md/core directly) |
| Format | `eslint --fix` (partial) | `prettier --write` | `terraform fmt` | N/A | `logic-md fmt` (opinionated, no config options, like terraform fmt) |
| Watch mode | Editor plugins only | Editor plugins only | N/A | N/A | `logic-md watch` (built-in, not editor-dependent) |
| Init scaffolding | `eslint --init` | N/A | `terraform init` | `helm create` | `logic-md init` (@clack/prompts wizard + 10+ archetypes) |
| Dry run / plan | N/A | N/A | `terraform plan` | `helm template` | `logic-md test` (DAG simulation, no LLM calls) |
| Semantic diff | N/A | N/A | N/A | N/A | `logic-md diff` (structural, not text-based) |
| Shell completion | Via --init | N/A | Built-in | Built-in | `logic-md completion` |
| Exit codes | 0/1 | 0/1/2 | 0/1 | 0/1 | 0/1/2 (POSIX standard) |
| --json output | Yes | N/A | `-json` | `-o json` | `--json` flag on all output commands |
| Machine-readable errors | Yes (via --format) | Partial | Yes | Partial | `--json` outputs `ValidationError[]` with path + line + col |

**Key insight from competitive analysis:** No existing tool in this space (YAML config/schema CLIs) has both an interactive init wizard with domain archetypes AND a dry-run execution simulation command. `logic-md test` is the closest thing to `terraform plan` for AI agent config — and nothing else offers this for LOGIC.md-style files.

---

## Sources

- [Command Line Interface Guidelines (clig.dev)](https://clig.dev/) — authoritative source for CLI table stakes: exit codes, stderr/stdout, --json, NO_COLOR, TTY detection (HIGH confidence)
- [The Complete Guide to Building Developer CLI Tools in 2026](https://dev.to/chengyixu/the-complete-guide-to-building-developer-cli-tools-in-2026-a96) — 12 rules of CLI UX, machine-readable output patterns (MEDIUM confidence)
- [terraform fmt command reference](https://developer.hashicorp.com/terraform/cli/commands/fmt) — opinionated, no-config formatting pattern (HIGH confidence, official docs)
- [docker compose config](https://docs.docker.com/reference/cli/docker/compose/config/) — canonicalization/normalization approach (HIGH confidence, official docs)
- [GitHub - homeport/dyff](https://github.com/homeport/dyff) — semantic YAML diff tool reference implementation (MEDIUM confidence)
- [GitHub - trailofbits/graphtage](https://github.com/trailofbits/graphtage) — semantic diff for tree-like structures (MEDIUM confidence)
- [GitHub - rich-harris/degit](https://github.com/rich-harris/degit) — git-based scaffolding; use embedded templates instead (tiged is the maintained fork) (MEDIUM confidence)
- [@clack/prompts on DEV](https://dev.to/chengyixu/clackprompts-the-modern-alternative-to-inquirerjs-1ohb) — modern alternative to inquirer, 4KB, group wizard API (MEDIUM confidence)
- [chokidar npm](https://www.npmjs.com/package/chokidar) — v5 ESM-only, Node 20+, 30M repos; debounce pattern for watch CLIs (HIGH confidence)
- [Commander vs Yargs vs Oclif comparison](https://www.pkgpulse.com/blog/how-to-build-cli-nodejs-commander-yargs-oclif) — Commander recommended for focused CLIs; 25ms startup vs 135ms for oclif (MEDIUM confidence)
- [oclif-plugin-completion npm](https://www.npmjs.com/package/oclif-plugin-completion) — shell completion generation reference (MEDIUM confidence)
- @logic-md/core type signatures — directly inspected from `/packages/logic-md-core/dist/*.d.ts` (HIGH confidence)

---

*Feature research for: CLI developer tool for LOGIC.md files (v1.2 milestone)*
*Researched: 2026-04-03*
