# LOGIC.md — Milestones 4, 5 & 6: CLI Extension, MCP Server, Claude Code Plugin

These milestones follow M3 (Modular9 integration). Each is independent and can be executed sequentially.

---

## Milestone 4: CLI Extension — Developer Experience

```
/gsd:new-milestone

## What
Extend the logic-md CLI from a validation tool into a full developer workflow tool — init scaffolding, dry-run testing, watch mode, and template management.

## Context
M1 shipped the core CLI: `logic-md validate`, `lint`, `compile`. These are parser/validator tools. M4 turns the CLI into the primary developer interface for working with LOGIC.md files — the way `npm init`, `docker compose`, or `eslint --fix` feel native to their ecosystems. The CLI already lives in packages/cli/ with commands/ directory pattern (validate.ts, lint.ts, compile.ts). Extend this pattern.

## Success Criteria
- `logic-md init` — interactive scaffolding
  - Prompts: agent type (researcher, reviewer, writer, analyst, custom), reasoning strategy (react, cot, tot, got), include contracts (y/n), include quality gates (y/n)
  - Generates a valid LOGIC.md file from built-in templates
  - `logic-md init --template <name>` for non-interactive mode
  - Templates stored in packages/cli/templates/ as .logic.md files
- `logic-md test <file>` — dry-run a LOGIC.md against sample input
  - Parses, validates, compiles all steps
  - Simulates DAG execution order (no LLM calls)
  - Reports: step count, parallel groups, estimated token budget per step, contract compatibility check
  - `--step <name>` to test a single step
  - `--input '{"query": "test"}'` to inject sample input and evaluate branch conditions
  - Exit 0 if all steps compile cleanly, exit 1 if any issues
- `logic-md watch <file|dir>` — validate on save
  - Watches .logic.md and LOGIC.md files
  - Re-runs validate + lint on change
  - Colorized terminal output with clear/replace (not scrolling)
  - `--fix` flag to auto-fix common lint issues (missing default branch, empty descriptions)
- `logic-md fmt <file>` — format/normalize LOGIC.md
  - Sorts YAML keys to canonical order (spec_version, name, description, reasoning, steps, contracts, quality_gates, fallbacks)
  - Normalizes indentation (2 spaces)
  - Validates after formatting
- `logic-md diff <file1> <file2>` — compare two LOGIC.md files
  - Structural diff: added/removed/changed steps, contracts, gates
  - Not a text diff — semantic comparison of parsed specs
- 10+ built-in templates covering common agent archetypes:
  - research-synthesizer, code-reviewer, data-analyst, customer-support, content-writer, security-auditor, bug-triager, api-integrator, document-summarizer, decision-maker
- Tab completion for bash/zsh/fish
- `logic-md --help` with clear subcommand documentation
- All new commands have tests

## Constraints
- Extend existing packages/cli/commands/ pattern
- Use existing packages/core/ for all parsing/validation/compilation
- chokidar for file watching
- inquirer or prompts for interactive init
- No new core dependencies — CLI deps only in packages/cli/
- Templates are static .logic.md files, not generated code
- Keep CLI fast: validate + lint should complete in < 200ms for typical files
```

---

## Milestone 5: MCP Server

```
/gsd:new-milestone

## What
Build an MCP (Model Context Protocol) server that exposes logic-md's core capabilities as tools — enabling any MCP-compatible host (Claude Desktop, Cursor, Windsurf, VS Code, custom agents) to parse, validate, compile, and lint LOGIC.md files.

## Context
The @logic-md/core package already has all the functionality: parse(), validate(), compileStep(), compileWorkflow(), expression evaluate(), DAG resolve, import resolve. The MCP server is a thin transport layer wrapping these as MCP tools. This makes logic-md available to every AI agent and coding assistant that supports MCP, without requiring npm install. The server should be publishable as both an npm package (@logic-md/mcp) and a standalone executable.

Target MCP spec: latest stable (2025-11-25 revision). Use the official MCP SDK (@modelcontextprotocol/sdk).

## Success Criteria
- MCP server exposable via stdio (for Claude Desktop/Cursor config) and SSE (for remote hosts)
- Tools exposed:
  - `logic_md_parse` — parse a LOGIC.md file or raw content string, return typed LogicSpec
    - Input: { file_path?: string, content?: string } (one required)
    - Output: { success: boolean, spec?: LogicSpec, errors?: ParseError[] }
  - `logic_md_validate` — validate a LOGIC.md against the JSON Schema
    - Input: { file_path?: string, content?: string }
    - Output: { valid: boolean, errors?: ValidationError[], warnings?: string[] }
  - `logic_md_lint` — check best practices
    - Input: { file_path?: string, content?: string }
    - Output: { issues: LintIssue[], summary: string }
  - `logic_md_compile_step` — compile a single step with execution context
    - Input: { file_path?: string, content?: string, step_name: string, context?: ExecutionContext }
    - Output: { systemPromptSegment: string, outputSchema?: object, qualityGates: GateDescription[], tokenEstimate: number }
  - `logic_md_compile_workflow` — compile full workflow
    - Input: { file_path?: string, content?: string, context?: WorkflowContext }
    - Output: { executionPlan: ExecutionLevel[], globalGates: GateDescription[], fallbackPolicy?: object }
  - `logic_md_init` — generate a LOGIC.md from a template
    - Input: { template: string, name?: string, description?: string }
    - Output: { content: string, template_used: string }
  - `logic_md_list_templates` — list available templates
    - Output: { templates: { name: string, description: string, strategy: string }[] }
- Resources exposed:
  - `logic-md://schema` — the JSON Schema for validation
  - `logic-md://spec` — the LOGIC.md specification summary
- Server metadata:
  - Name: "logic-md"
  - Version: from package.json
  - Description: "Parse, validate, compile, and lint LOGIC.md reasoning scaffold files"
- Configuration via environment variables:
  - LOGIC_MD_TEMPLATES_DIR — custom templates directory
  - LOGIC_MD_MAX_FILE_SIZE — max file size to parse (default 1MB)
- Claude Desktop config example in README:
  ```json
  {
    "mcpServers": {
      "logic-md": {
        "command": "npx",
        "args": ["@logic-md/mcp"]
      }
    }
  }
  ```
- Cursor/Windsurf config examples in README
- Integration tests: each tool called via MCP protocol, verified response format
- Published as @logic-md/mcp on npm

## Constraints
- Use @modelcontextprotocol/sdk (official TypeScript SDK)
- Server is a thin wrapper — all logic delegated to @logic-md/core
- No LLM calls — server is purely a tool provider
- File access scoped to working directory (security: no arbitrary path traversal)
- Stateless — each tool call is independent
- Keep server startup under 500ms
- Separate package: packages/mcp/ in the monorepo
- stdio transport as default, SSE as opt-in flag
```

---

## Milestone 6: Claude Code Plugin

```
/gsd:new-milestone

## What
Build a Claude Code custom slash command / skill that makes Claude Code LOGIC.md-aware — reading reasoning scaffolds from the project and applying them during coding tasks.

## Context
Claude Code reads CLAUDE.md for project context. A LOGIC.md plugin would let Claude Code also read LOGIC.md files and use the reasoning scaffolds when performing tasks. This is the highest-leverage distribution channel: every Claude Code user who adds a LOGIC.md to their project gets structured reasoning automatically.

The implementation is a Claude Code custom slash command that registers via the Claude Code extension system. When invoked (or auto-detected), it parses project LOGIC.md files and injects the compiled reasoning scaffold into Claude Code's context for the current task.

Research the current Claude Code extension/plugin system before implementing — the API may have evolved. Check https://docs.claude.com and https://code.claude.com/docs for the latest extension patterns.

## Success Criteria
- `/logic` slash command in Claude Code:
  - `/logic status` — show detected LOGIC.md files in project, validation status, strategy summary
  - `/logic apply <file>` — load a LOGIC.md and apply its reasoning scaffold to the current task
  - `/logic validate` — validate all LOGIC.md files in project
  - `/logic init` — scaffold a LOGIC.md for the current project (interactive)
  - `/logic compile <step>` — show what the compiled prompt segment looks like for a step
- Auto-detection:
  - When Claude Code opens a project with LOGIC.md at root, surface a notice: "LOGIC.md detected — reasoning scaffold available"
  - If LOGIC.md contains a step matching the current task type (code-review, debug, refactor), suggest applying it
- Reasoning scaffold injection:
  - When applied, the compiled systemPromptSegment from the relevant step is injected into Claude Code's working context
  - Quality gates are surfaced as checklist items Claude Code should verify before completing the task
  - Confidence thresholds are communicated: "This task requires confidence ≥ 0.8 before proceeding"
- Project-level LOGIC.md templates for common Claude Code workflows:
  - code-review.logic.md — structured PR review with security, bugs, style analysis
  - debug.logic.md — systematic debugging with hypothesis generation, evidence gathering, root cause analysis
  - refactor.logic.md — refactoring with impact analysis, test verification, rollback planning
  - architecture.logic.md — architecture decisions with trade-off analysis, constraint checking
- Integration with CLAUDE.md:
  - LOGIC.md referenced from CLAUDE.md via a `logic:` field or `@import`
  - Claude Code loads both: CLAUDE.md for project context, LOGIC.md for reasoning structure
- Documentation:
  - README with setup instructions
  - Example project showing CLAUDE.md + LOGIC.md working together
  - Blog post draft: "Give Claude Code a Thinking Framework with LOGIC.md"

## Constraints
- Research Claude Code's current extension/plugin API before implementation — the system may use custom slash commands, MCP integration, or CLAUDE.md @imports
- If Claude Code doesn't have a formal plugin system, fall back to: (a) MCP server integration (reuse M5), or (b) CLAUDE.md @import that references LOGIC.md files
- The plugin must not slow down Claude Code startup noticeably (< 100ms overhead)
- All parsing/compilation delegated to @logic-md/core
- Templates distributed as files in the npm package, not generated
- Must work offline (no network calls required)
- MIT licensed, published as @logic-md/claude-code or integrated into @logic-md/cli
```
