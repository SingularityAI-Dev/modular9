# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-04-03)

**Core value:** Users can build sophisticated multi-agent AI workflows by wiring together specialist nodes on a visual canvas — each node is a complete AI agent with domain skills, commands, and tool connections — without touching code.
**Current focus:** v1.2 CLI Extension — Phase 16: Shell Completion, Packaging and Release

## Current Position

Phase: 16 of 16 (Shell Completion, Packaging and Release)
Plan: 2 of 3 in current phase
Status: Phase 16 Plan 02 complete
Last activity: 2026-04-04 — Phase 16 Plan 02 completed (package renamed to logic-md, @logic-md/core bundled, global install verified; gray-matter and ajv-formats added as runtime deps)

Progress: [█░░░░░░░░░] 5% (v1.2: Phase 12 Plan 03/TBD complete)

## Performance Metrics

**Velocity:**
- Total plans completed: 41 (v1.0: 31, M2: 1, v1.1: 9)
- Average duration: ~5.5 minutes
- Total execution time: ~3.5 hours

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| v1.0 (1-6) | 31 | ~2.8h | ~5.5 min |
| M2 (7) | 1 | ~5 min | ~5 min |
| v1.1 (8-11) | 9 | ~50 min | ~5.5 min |

**Recent Trend:**
- Last 5 plans: v1.1 Phase 11 (Execution Trace, 2 plans) — stable
- Trend: Stable
| Phase 12 P01 | 5 | 2 tasks | 8 files |
| Phase 12-package-scaffold-core-validation P03 | 3 | 2 tasks | 3 files |
| Phase 12 P02 | 5 | 2 tasks | 2 files |
| Phase 13-compile-format-init-templates P02 | 8 | 2 tasks | 2 files |
| Phase 13-compile-format-init-templates P01 | 4 | 2 tasks | 2 files |
| Phase 13 P03 | 8 | 2 tasks | 13 files |
| Phase 13-compile-format-init-templates P04 | 12 | 2 tasks | 3 files |
| Phase 14-test-command-dag-simulation P01 | 3 | 2 tasks | 3 files |
| Phase 14-test-command-dag-simulation P02 | 3 | 2 tasks | 1 file |
| Phase 15-watch-mode-and-semantic-diff P01 | 3 | 2 tasks | 3 files |
| Phase 15 P02 | 5 | 2 tasks | 3 files |
| Phase 16 P01 | 8 | 2 tasks | 2 files |
| Phase 16-shell-completion-packaging-and-release P02 | 15 | 2 tasks | 3 files |

## Accumulated Context

### Decisions

- Phase 12: ESM-only package from first commit — NodeNext tsconfig + "type": "module" in package.json; no retrofitting possible
- Phase 13: Templates stored as static .logic.md files under packages/cli/templates/, resolved via import.meta.url at runtime (not __dirname)
- Phase 14: logic-md test requires a synthetic WorkflowContext — inspect packages/logic-md-core/dist/*.d.ts before implementation begins to map required fields
- Phase 16: omelette ESM interop (createRequire) needs proof-of-concept before committing; fallback is static shell scripts (cobra pattern)
- [Phase 12]: exitOverride() with code mapping: commander.help/version -> exit 0, usage error codes -> exit 2, else -> exit 1
- [Phase 12]: Pre-parse no-args check (process.argv.length <= 2) calls program.help() directly to guarantee exit 0 when Commander exitOverride is active
- [Phase 12]: commander.help (not commander.helpDisplayed) is the error code fired by program.help() when exitOverride is set
- [Phase 12]: Lint uses process.exit(2) directly for no-files-matched — program.error() routes through exitOverride and maps to exit 1
- [Phase 12]: checkUnreachableSteps returns [] when DAG resolve() fails — cycle errors are validate's responsibility, not lint's
- [Phase 12]: validate.ts uses direct YAML frontmatter line manipulation for --fix mode (not yaml.parse/stringify) — preserves formatting and avoids restructuring valid YAML
- [Phase 12]: commander.error exit code passthrough in exitOverride required for program.error({ exitCode: 2 }) to correctly exit 2 from command action handlers
- [Phase 13-compile-format-init-templates]: toCanonical() returns null for files with no YAML frontmatter — skipped with stderr warning, exit 0
- [Phase 13-compile-format-init-templates]: process.exitCode = 1 used in fmt --check mode rather than process.exit(1) to allow event loop cleanup
- [Phase 13-compile-format-init-templates P01]: compile uses process.exit(2) directly for missing file (not program.error()) — consistent with lint pattern for file-not-found
- [Phase 13-compile-format-init-templates P01]: compileWorkflow requires WorkflowContext — construct minimal mock with zeroed values; pure function so safe for structural compilation
- [Phase 13-compile-format-init-templates P03]: Templates stored as static .logic.md files — no runtime code generation, purely declarative YAML + markdown
- [Phase 13-compile-format-init-templates P03]: quality_gates.post_output array used for all gate definitions to match QualityGates schema structure (not a flat array)
- [Phase 13-compile-format-init-templates P03]: orchestrator uses got strategy with dispatch_a/dispatch_b both depending on plan step (DAG fan-out pattern)
- [Phase 13-compile-format-init-templates]: init command: process.exit(2) used directly for invalid template and non-TTY guard — consistent with lint/compile pattern
- [Phase 13-compile-format-init-templates]: init command: TEMPLATES_DIR resolved via import.meta.url dirname for correct dist/cli.js bundle resolution
- [Phase 13-compile-format-init-templates]: init command: loadTemplate is lazy (called in action handler) to avoid disk reads at module load time
- [Phase 14]: test.ts: ParseError cast to ValidationError via as unknown as ValidationError — safe since formatError only uses message/line/column fields shared by both types
- [Phase 14]: Token warning threshold 4000 tokens — steps above this show yellow warning in human-readable test output
- [Phase 14]: Contract failures are advisory — exit code 0 even if FAIL; only parse/validate/DAG errors exit 1
- [Phase 14]: runSingleStepMode() extracted as named async function — keeps action handler clean and avoids deep nesting
- [Phase 14]: {{ }} delimiters stripped before calling evaluate() — expressions authored as {{ expr }} in LOGIC.md YAML
- [Phase 14]: Agent boundary contracts (spec.contracts) reported informationally only — field counts, not pass/fail
- [Phase 15]: justFormatted Set used to suppress chokidar change event from own --fix writeFileSync, with 500ms safety-net auto-remove timeout
- [Phase 15]: Watch runValidation runs validate first, then lint only if validate passes — sequential gate pattern
- [Phase 15]: microdiff hybrid: hand-iterate sections for added/removed, microdiff for field-level changes within matched items
- [Phase 15]: diff exit codes: 0=identical, 1=differences, 2=error/validation — Unix diff convention; process.exitCode=1 for flush
- [Phase 16]: Static completion scripts chosen over omelette/dynamic generation — simpler, no new deps, avoids ESM interop risk (pre-identified in research)
- [Phase 16]: Bash macOS __logic_md_init_completion() fallback included for bash 3.x where bash-completion 2.x _init_completion is unavailable
- [Phase 16]: _colors accepted but unused in registerCompletionCommand — completion output is plain text (piped to files), colorization would corrupt scripts
- [Phase 16]: Bundle @logic-md/core via tsup noExternal for global install — private workspace package not on npm registry
- [Phase 16]: Add gray-matter and ajv-formats as explicit runtime dependencies — CJS createRequire interop in bundled core cannot be statically inlined by tsup

### Pending Todos

None.

### Blockers/Concerns

- @logic-md/core is compiled (dist/ only) — CLI will import from it; monorepo build order must be enforced in CI
- WorkflowContext mock structure for `logic-md test` — resolved: compileStep uses ExecutionContext (not WorkflowContext); minimal mock with zeroed values works correctly

## Session Continuity

Last session: 2026-04-04
Stopped at: Completed Phase 16 Plan 02 — package renamed to logic-md (unscoped), @logic-md/core bundled via tsup noExternal, gray-matter and ajv-formats added as runtime deps, global install end-to-end verified. Phase 16 Plan 02 complete.
Resume file: None
