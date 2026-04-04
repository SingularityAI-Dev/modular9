# Roadmap: Modular9

## Overview

Modular9 ships in six phases, ordered by architectural dependency. The foundation (auth, data layer, encrypted credential storage) comes first because every other feature is gated on user identity and durable storage. The visual canvas and plugin system come second because the plugin interface contract must be stable before the execution engine builds against it. The execution engine, LLM gateway, and triggers come third because they activate the canvas into a working product. The AI look-ahead layer comes fourth because it requires both the plugin system and execution engine beneath it. Docker self-host packaging comes fifth to formalize parity between hosted and self-host targets. Pre-launch hardening and security validation come last as a verification gate before any external user touches the system.

## Milestones

- ✅ **v1.0 Core Platform** — Phases 1-6 (shipped 2026-03-01)
- ✅ **M2 AI Orchestration & UI** — Phase 7 + ad-hoc (shipped 2026-03-31)
- ✅ **v1.1 Logic-MD Reasoning Middleware** — Phases 8-11 (shipped 2026-04-03)
- 🚧 **v1.2 CLI Extension — Developer Experience** — Phases 12-16 (in progress)

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

<details>
<summary>✅ v1.0 Core Platform (Phases 1-6) — SHIPPED 2026-03-01</summary>

- [x] **Phase 1: Foundation** — Auth, encrypted BYOK credential storage, data layer, and project scaffold (completed 2026-02-26)
- [x] **Phase 2: Canvas, Plugin System, and Workflow Manager** — Visual canvas with specialist nodes, plugin registry, 4 MVP plugins, plugin library sidebar, and workflow save/load (completed 2026-02-27)
- [x] **Phase 3: Execution Engine, LLM Gateway, and Triggers** — Queue-backed DAG execution, multi-provider LLM calls, all four trigger types, and live execution monitor (completed 2026-03-01)
- [x] **Phase 4: AI Look-Ahead System** — LLM-powered inter-node filter with token ceiling, caching, schema normalization, and per-edge cost visibility (completed 2026-03-01)
- [x] **Phase 5: Docker Self-Host Packaging and Deployment** — Production Docker Compose, first-run secret bootstrap, Traefik HTTPS, and SaaS/self-host parity verification (completed 2026-03-01)
- [x] **Phase 6: Launch Hardening and Validation** — Security audit, performance profiling, execution engine correctness tests, and human-readable error mapping (completed 2026-03-01)

</details>

<details>
<summary>✅ M2 AI Orchestration & UI (Phase 7) — SHIPPED 2026-03-31</summary>

- [x] **Phase 7: AI Orchestration** — AI-powered workflow building via chat, NVIDIA NIM precision routing, and visual trigger nodes (completed 2026-03-04)

**Post-M1 enhancements (ad-hoc):** Specialist node UI overhaul, 120+ plugins across 11 packs, Vercel inline executor, Knowledge Base RAG, Composer entry point, trigger rework, 20 connectors, 17 templates, canvas UX polish.

</details>

<details>
<summary>✅ v1.1 Logic-MD Reasoning Middleware (Phases 8-11) — SHIPPED 2026-04-03</summary>

- [x] **Phase 8: Plugin SDK and Middleware Engine Core** — Plugin manifest schema extension for LOGIC.md, LogicMiddleware class with three-layer merge cascade, agent-runner integration (completed 2026-04-02)
- [x] **Phase 9: Contract Validation, Quality Gates, and Circuit Breaker** — Post-call output validation, expression-based quality gate evaluation, retry/escalate/fallback loop with circuit breaker (completed 2026-04-02)
- [x] **Phase 10: Visual LOGIC.md Editor** — Logic tab in node config panel with strategy selector, contract editor, quality gate builder, raw YAML view, and file import/export (completed 2026-04-03)
- [x] **Phase 11: Execution Trace** — Per-run reasoning trace emitted as SSE events and surfaced in the run inspector with step-by-step breakdown (completed 2026-04-03)

</details>

### Known Gaps (Remaining)

- Gemini and OpenRouter LLM gateway support (user has keys saved but gateway doesn't route them)
- Filter card shows node IDs instead of human-readable names
- Custom/community plugin system (placeholders in advanced settings, not yet functional)
- Plugin skill system prompts are templates — not yet wired to actual MCP server tools
- OAuth flow implementation for social connectors

### 🚧 v1.2 CLI Extension — Developer Experience (In Progress)

**Milestone Goal:** Build `packages/cli/` as the primary developer interface for LOGIC.md files — init scaffolding, dry-run testing, watch mode, formatting, semantic diff, 10+ templates, and shell completion.

- [x] **Phase 12: Package Scaffold and Core Validation Commands** — ESM-only CLI package with `logic-md validate` and `logic-md lint` — the foundation all other commands build on (completed 2026-04-03)
- [x] **Phase 13: Compile, Format, Init, and Templates** — `logic-md compile`, `logic-md fmt`, `logic-md init` interactive wizard with 10+ archetype templates, and `--fix` flag (completed 2026-04-03)
- [x] **Phase 14: Test Command (DAG Simulation)** — `logic-md test` dry-run DAG execution simulation — the primary differentiator with no competitor analog (completed 2026-04-04)
- [x] **Phase 15: Watch Mode and Semantic Diff** — `logic-md watch` validate-on-save daemon and `logic-md diff` structural comparison between LOGIC.md files (completed 2026-04-04)
- [x] **Phase 16: Shell Completion, Packaging, and Release** — `logic-md completion` for bash/zsh/fish, verified npm packaging, and global install validation (completed 2026-04-04)

## Phase Details

### Phase 12: Package Scaffold and Core Validation Commands
**Goal**: Developers can install the `logic-md` CLI and run `validate` and `lint` against LOGIC.md files with correct exit codes, colored output, and machine-readable JSON mode
**Depends on**: Phase 11 (v1.1 ships @logic-md/core)
**Requirements**: PKG-01, PKG-02, PKG-03, PKG-04, PKG-05, PKG-06, VAL-01, VAL-02, VAL-03, VAL-04, VAL-05, VAL-06
**Success Criteria** (what must be TRUE):
  1. Developer runs `logic-md validate my-agent.logic.md` and sees errors formatted as `file:line:col [ERROR] message` with color, or a clean success message
  2. Developer runs `logic-md lint my-agent.logic.md` and sees advisory warnings (missing descriptions, unreachable steps) that do not cause a build failure
  3. Developer pipes `logic-md validate --json` into a script and receives a machine-readable `ValidationError[]` array on stdout with errors on stderr
  4. Running `logic-md validate` against a valid file exits 0, an invalid file exits 1, and a bad invocation exits 2 — CI pipelines can rely on these codes
  5. `logic-md --help` and `logic-md --version` work on every subcommand, and `NO_COLOR=1` suppresses all ANSI output
**Plans**: 3 plans
- [ ] 12-01-PLAN.md — Package scaffold, build pipeline, CLI entry point, types, and output utilities
- [ ] 12-02-PLAN.md — Validate command (parse-validate-resolveImports pipeline, --json, --fix)
- [ ] 12-03-PLAN.md — Lint command (advisory rules, --json, --fix)

### Phase 13: Compile, Format, Init, and Templates
**Goal**: Developers can compile LOGIC.md to JSON, format files to canonical style for CI checks, and scaffold new agent configs from 10+ archetype templates via an interactive wizard
**Depends on**: Phase 12
**Requirements**: CMP-01, CMP-02, FMT-01, FMT-02, FMT-03, INIT-01, INIT-02, INIT-03, INIT-04, INIT-05, INIT-06
**Success Criteria** (what must be TRUE):
  1. Developer runs `logic-md compile my-agent.logic.md` and receives a compiled JSON workflow on stdout, or exits 1 if the file is invalid
  2. Developer runs `logic-md fmt --check "**/*.logic.md"` in CI and it exits 1 for files not in canonical format — a pre-commit hook can enforce consistent style
  3. Developer runs `logic-md init` in a terminal and completes a wizard that prompts for agent type, reasoning strategy, contracts, and quality gates — the generated file passes `logic-md validate`
  4. Developer runs `logic-md init --template analyst` non-interactively and gets a valid analyst archetype LOGIC.md without any prompts
  5. Running `logic-md init` when stdin is not a TTY (e.g., piped in CI) exits with a clear usage error instead of hanging
**Plans**: 4 plans
- [ ] 13-01-PLAN.md — Compile command (validate-then-compile pipeline, JSON to stdout)
- [ ] 13-02-PLAN.md — Fmt command (canonical YAML key order, --check for CI)
- [ ] 13-03-PLAN.md — Templates (12 static .logic.md archetype files, package.json update)
- [ ] 13-04-PLAN.md — Init command (interactive wizard, --template non-interactive, TTY guard)

### Phase 14: Test Command (DAG Simulation)
**Goal**: Developers can dry-run a LOGIC.md file and see the execution plan — step count, parallel groups, token budget estimates, and contract compatibility — without making any LLM calls
**Depends on**: Phase 13
**Requirements**: TEST-01, TEST-02, TEST-03, TEST-04, TEST-05, TEST-06
**Success Criteria** (what must be TRUE):
  1. Developer runs `logic-md test my-agent.logic.md` and sees the resolved execution order with DAG levels (parallel groups), step count, and estimated token budget per step
  2. Developer runs `logic-md test my-agent.logic.md` and sees contract compatibility check results — which step outputs satisfy the next step's inputs
  3. Developer runs `logic-md test --step summarize my-agent.logic.md` and sees isolated validation of that single step without simulating the full DAG
  4. Developer runs `logic-md test --input '{"topic":"AI"}' my-agent.logic.md` and sees branch condition evaluation results for that sample input
  5. Developer pipes `logic-md test --json` into tooling and receives machine-readable test results with all plan data
**Plans**: 2 plans
Plans:
- [ ] 14-01-PLAN.md — Core test command with DAG simulation, token estimation, and JSON output
- [ ] 14-02-PLAN.md — Contract compatibility, --step isolation, and --input branch evaluation

### Phase 15: Watch Mode and Semantic Diff
**Goal**: Developers can keep a terminal pane open that validates LOGIC.md files on every save, and compare two versions of a file to understand structural changes between them
**Depends on**: Phase 12
**Requirements**: WATCH-01, WATCH-02, WATCH-03, WATCH-04, DIFF-01, DIFF-02, DIFF-03
**Success Criteria** (what must be TRUE):
  1. Developer runs `logic-md watch .` and the terminal clears and re-runs validate + lint automatically within one second of saving any `.logic.md` or `LOGIC.md` file in the directory
  2. Developer runs `logic-md watch --fix .` and files are auto-formatted on save — formatting errors do not accumulate across saves
  3. Developer runs `logic-md diff v1.logic.md v2.logic.md` and sees structural changes grouped by section (steps added/removed/changed, contract changes, gate changes, reasoning config changes) using human-readable labels
  4. Two logically identical LOGIC.md files with different YAML key ordering produce zero diff output — diff operates on parsed structure, not raw text
**Plans**: 2 plans
Plans:
- [ ] 15-01-PLAN.md — Watch command (chokidar watcher, debounced validate+lint, clear-repaint, --fix)
- [ ] 15-02-PLAN.md — Diff command (structural LogicSpec comparison, section grouping, human-readable labels)

### Phase 16: Shell Completion, Packaging, and Release
**Goal**: Developers can install `logic-md` globally via npm and get tab completion in their shell, and the package is verified to install cleanly with all template files included
**Depends on**: Phase 15
**Requirements**: COMP-01, COMP-02
**Success Criteria** (what must be TRUE):
  1. Developer runs `logic-md completion zsh` (or bash or fish) and gets an installable shell completion script — after sourcing it, tab-completing `logic-md <TAB>` shows all commands and flags
  2. Developer installs `logic-md` globally via `npm install -g logic-md` on a fresh Node 20 or Node 22 environment and can immediately run `logic-md --help` without any permission errors
**Plans**: TBD

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11 → 12 → 13 → 14 → 15 → 16

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 1. Foundation | v1.0 | 6/6 | Complete | 2026-02-26 |
| 2. Canvas, Plugin System, and Workflow Manager | v1.0 | 5/5 | Complete | 2026-02-27 |
| 3. Execution Engine, LLM Gateway, and Triggers | v1.0 | 8/8 | Complete | 2026-03-01 |
| 4. AI Look-Ahead System | v1.0 | 4/4 | Complete | 2026-03-01 |
| 5. Docker Self-Host Packaging and Deployment | v1.0 | 4/4 | Complete | 2026-03-01 |
| 6. Launch Hardening and Validation | v1.0 | 4/4 | Complete | 2026-03-01 |
| 7. AI Orchestration | M2 | 1/1 | Complete | 2026-03-04 |
| 8. Plugin SDK and Middleware Engine Core | v1.1 | 2/2 | Complete | 2026-04-02 |
| 9. Contract Validation, Quality Gates, and Circuit Breaker | v1.1 | 2/2 | Complete | 2026-04-02 |
| 10. Visual LOGIC.md Editor | v1.1 | 3/3 | Complete | 2026-04-03 |
| 11. Execution Trace | v1.1 | 2/2 | Complete | 2026-04-03 |
| 12. Package Scaffold and Core Validation Commands | 3/3 | Complete    | 2026-04-03 | - |
| 13. Compile, Format, Init, and Templates | 4/4 | Complete    | 2026-04-03 | - |
| 14. Test Command (DAG Simulation) | 2/2 | Complete    | 2026-04-04 | - |
| 15. Watch Mode and Semantic Diff | 2/2 | Complete    | 2026-04-04 | - |
| 16. Shell Completion, Packaging, and Release | 2/2 | Complete    | 2026-04-04 | - |

---
*Roadmap created: 2026-02-24*
*Last updated: 2026-04-04 — Phase 15 planned (2 plans)*
