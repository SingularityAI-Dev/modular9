# Requirements: Modular9 — v1.2 CLI Extension

**Defined:** 2026-04-03
**Core Value:** Developers can author, validate, test, and iterate on LOGIC.md files from the command line — fast, offline, and deterministic.

## v1.2 Requirements

Requirements for CLI developer experience milestone. Each maps to roadmap phases.

### Package Foundation

- [x] **PKG-01**: CLI package exists at packages/cli/ with ESM-only config, bin entry point, and monorepo integration
- [x] **PKG-02**: `logic-md --version` prints version from package.json
- [x] **PKG-03**: `logic-md --help` shows all subcommands with descriptions and examples
- [x] **PKG-04**: All commands use correct exit codes (0 success, 1 validation failure, 2 usage error)
- [x] **PKG-05**: All commands write errors to stderr and clean output to stdout
- [x] **PKG-06**: All commands respect NO_COLOR env and --no-color flag

### Validation & Linting

- [x] **VAL-01**: `logic-md validate <file|glob>` parses, validates schema, and resolves imports
- [x] **VAL-02**: Validation errors display as file:line:col with colorized severity
- [x] **VAL-03**: `logic-md validate --json` outputs machine-readable ValidationError array
- [x] **VAL-04**: `logic-md lint <file|glob>` reports advisory issues (missing descriptions, unreachable steps, unused imports)
- [x] **VAL-05**: `logic-md lint --json` outputs machine-readable LintIssue array
- [x] **VAL-06**: `logic-md validate --fix` and `logic-md lint --fix` auto-fix safe issues (missing descriptions, wrong spec_version)

### Compile

- [x] **CMP-01**: `logic-md compile <file>` outputs compiled workflow as JSON to stdout
- [x] **CMP-02**: Compile validates the file first and fails with exit 1 if invalid

### Init & Templates

- [x] **INIT-01**: `logic-md init` runs interactive wizard prompting agent type, reasoning strategy, contracts, quality gates
- [x] **INIT-02**: `logic-md init --template <name>` generates from named template non-interactively
- [x] **INIT-03**: `logic-md init` detects non-TTY and exits with usage message instead of hanging
- [x] **INIT-04**: 10+ built-in templates covering: analyst, researcher, reviewer, planner, classifier, generator, validator, summarizer, orchestrator, debugger, extractor, minimal
- [x] **INIT-05**: Templates stored as static .logic.md files in packages/cli/templates/
- [x] **INIT-06**: Generated files pass `logic-md validate` without errors

### Dry-Run Testing

- [x] **TEST-01**: `logic-md test <file>` parses, validates, resolves DAG, and simulates execution order
- [x] **TEST-02**: Test output shows step count, parallel groups (DAG levels), and estimated token budget per step
- [x] **TEST-03**: Test output shows contract compatibility check results
- [x] **TEST-04**: `logic-md test --step <name>` tests a single step in isolation
- [x] **TEST-05**: `logic-md test --input '{"key":"val"}'` injects sample context and evaluates branch conditions
- [x] **TEST-06**: `logic-md test --json` outputs machine-readable test results

### Format

- [x] **FMT-01**: `logic-md fmt <file|glob>` normalizes YAML key order to canonical sequence and 2-space indentation
- [x] **FMT-02**: `logic-md fmt --check` exits 1 if file is not in canonical format (for CI)
- [x] **FMT-03**: Formatted files pass `logic-md validate` without errors

### Semantic Diff

- [x] **DIFF-01**: `logic-md diff <file1> <file2>` shows structural differences grouped by section
- [x] **DIFF-02**: Diff reports added/removed/changed steps, contracts, gates, and reasoning config
- [x] **DIFF-03**: Diff output uses human-readable labels, not raw JSON paths

### Watch Mode

- [x] **WATCH-01**: `logic-md watch <file|dir>` watches .logic.md and LOGIC.md files for changes
- [x] **WATCH-02**: Watch re-runs validate + lint on each file change with debounce
- [x] **WATCH-03**: Watch uses clear/replace terminal output (not scrolling)
- [x] **WATCH-04**: `logic-md watch --fix` auto-formats files on save using fmt logic

### Shell Completion

- [x] **COMP-01**: `logic-md completion bash|zsh|fish` outputs shell completion script
- [x] **COMP-02**: Completion covers all commands, flags, and .logic.md file paths

## v2 Requirements

Deferred to future release. Tracked but not in current roadmap.

### Enhanced Testing

- **TEST-07**: `logic-md test --graph` shows ASCII DAG visualization of step dependencies
- **TEST-08**: `logic-md validate --strict` promotes lint warnings to errors

### Editor Integration

- **EDIT-01**: `logic-md validate --schema` prints JSON Schema for editor language server integration
- **EDIT-02**: VSCode extension using CLI as language server backend

### Migration

- **MIG-01**: `logic-md migrate` provides semi-automated spec version migration guidance

## Out of Scope

| Feature | Reason |
|---------|--------|
| `logic-md run` (actual execution) | Requires LLM keys, full execution engine — CLI is authoring tool only |
| LLM-based lint suggestions | Breaks offline/CI guarantee, adds latency, non-deterministic |
| Custom format config | Opinionated no-config is the right model (terraform fmt lesson) |
| Watch + re-execute | Re-running requires LLM calls — watch validates only |
| Plugin system for custom lint rules | Premature — stabilize built-in rules first |
| Interactive REPL | Visual editor + watch covers iterative authoring |
| Auto-migration between spec versions | Structural migrations need manual review — too risky to automate |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| PKG-01 | Phase 12 | Complete |
| PKG-02 | Phase 12 | Complete |
| PKG-03 | Phase 12 | Complete |
| PKG-04 | Phase 12 | Complete |
| PKG-05 | Phase 12 | Complete |
| PKG-06 | Phase 12 | Complete |
| VAL-01 | Phase 12 | Complete |
| VAL-02 | Phase 12 | Complete |
| VAL-03 | Phase 12 | Complete |
| VAL-04 | Phase 12 | Complete |
| VAL-05 | Phase 12 | Complete |
| VAL-06 | Phase 12 | Complete |
| CMP-01 | Phase 13 | Complete |
| CMP-02 | Phase 13 | Complete |
| FMT-01 | Phase 13 | Complete |
| FMT-02 | Phase 13 | Complete |
| FMT-03 | Phase 13 | Complete |
| INIT-01 | Phase 13 | Complete |
| INIT-02 | Phase 13 | Complete |
| INIT-03 | Phase 13 | Complete |
| INIT-04 | Phase 13 | Complete |
| INIT-05 | Phase 13 | Complete |
| INIT-06 | Phase 13 | Complete |
| TEST-01 | Phase 14 | Complete |
| TEST-02 | Phase 14 | Complete |
| TEST-03 | Phase 14 | Complete |
| TEST-04 | Phase 14 | Complete |
| TEST-05 | Phase 14 | Complete |
| TEST-06 | Phase 14 | Complete |
| DIFF-01 | Phase 15 | Complete |
| DIFF-02 | Phase 15 | Complete |
| DIFF-03 | Phase 15 | Complete |
| WATCH-01 | Phase 15 | Complete |
| WATCH-02 | Phase 15 | Complete |
| WATCH-03 | Phase 15 | Complete |
| WATCH-04 | Phase 15 | Complete |
| COMP-01 | Phase 16 | Complete |
| COMP-02 | Phase 16 | Complete |

**Coverage:**
- v1.2 requirements: 38 total
- Mapped to phases: 38 ✓
- Unmapped: 0

---
*Requirements defined: 2026-04-03*
*Last updated: 2026-04-03 — traceability filled after roadmap creation (Phases 12-16)*
