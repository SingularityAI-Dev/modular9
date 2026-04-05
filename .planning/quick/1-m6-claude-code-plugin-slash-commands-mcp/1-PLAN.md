---
phase: m6-claude-code-plugin
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
  - .claude/commands/logic/status.md
  - .claude/commands/logic/apply.md
  - .claude/commands/logic/validate.md
  - .claude/commands/logic/init.md
  - .claude/commands/logic/compile.md
  - .claude/settings.json
  - packages/cli/templates/code-review.logic.md
  - packages/cli/templates/debug-workflow.logic.md
  - packages/cli/templates/refactor.logic.md
  - packages/cli/templates/architecture.logic.md
  - docs/claude-code-plugin.md
autonomous: true
requirements: [M6-SLASH, M6-MCP-CONFIG, M6-TEMPLATES, M6-DOCS]

must_haves:
  truths:
    - "User can run /logic:status and see LOGIC.md files in their project with validation summary"
    - "User can run /logic:apply with a LOGIC.md path and get its reasoning scaffold compiled for the current task"
    - "User can run /logic:validate and get validation results for all LOGIC.md files"
    - "User can run /logic:init to scaffold a new LOGIC.md interactively"
    - "User can run /logic:compile to see the compiled prompt segment for a specific step"
    - "MCP server config snippet in .claude/settings.json is valid and functional"
    - "4 Claude Code-specific templates exist alongside the 12 existing templates"
  artifacts:
    - path: ".claude/commands/logic/status.md"
      provides: "Slash command for /logic:status"
    - path: ".claude/commands/logic/apply.md"
      provides: "Slash command for /logic:apply"
    - path: ".claude/commands/logic/validate.md"
      provides: "Slash command for /logic:validate"
    - path: ".claude/commands/logic/init.md"
      provides: "Slash command for /logic:init"
    - path: ".claude/commands/logic/compile.md"
      provides: "Slash command for /logic:compile"
    - path: "packages/cli/templates/code-review.logic.md"
      provides: "Code review workflow template"
    - path: "packages/cli/templates/refactor.logic.md"
      provides: "Refactoring workflow template"
    - path: "packages/cli/templates/architecture.logic.md"
      provides: "Architecture decision template"
    - path: "packages/cli/templates/debug-workflow.logic.md"
      provides: "Debug workflow template (Claude Code specific)"
  key_links:
    - from: ".claude/commands/logic/*.md"
      to: "packages/mcp/ tools"
      via: "MCP tool references in slash command instructions"
      pattern: "logic_md_(parse|validate|lint|init|compile)"
    - from: ".claude/settings.json"
      to: "packages/mcp/dist/index.js"
      via: "mcpServers config pointing to logic-md-mcp binary"
      pattern: "logic-md-mcp"
---

<objective>
Create the M6 Claude Code Plugin: 5 slash commands in `.claude/commands/logic/`, MCP server configuration, 4 Claude Code-specific LOGIC.md workflow templates, and setup documentation.

Purpose: Give Claude Code users a first-class LOGIC.md experience via slash commands that orchestrate the existing MCP server tools, plus ready-made templates for common Claude Code workflows (code review, debugging, refactoring, architecture decisions).

Output: Slash commands, MCP config, 4 new templates, plugin README.
</objective>

<execution_context>
@/Users/rainierpotgieter/.claude/get-shit-done/workflows/execute-plan.md
@/Users/rainierpotgieter/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@packages/mcp/src/tools/index.ts
@packages/mcp/src/tools/parse.ts
@packages/mcp/src/tools/validate.ts
@packages/mcp/src/tools/lint.ts
@packages/mcp/src/tools/init.ts
@packages/mcp/src/tools/compile-step.ts
@packages/mcp/src/tools/compile-workflow.ts
@packages/mcp/src/tools/list-templates.ts
@packages/cli/templates/debugger.logic.md
@packages/cli/templates/reviewer.logic.md
</context>

<tasks>

<task type="auto">
  <name>Task 1: Create slash commands and MCP config</name>
  <files>
    .claude/commands/logic/status.md
    .claude/commands/logic/apply.md
    .claude/commands/logic/validate.md
    .claude/commands/logic/init.md
    .claude/commands/logic/compile.md
    .claude/settings.json
  </files>
  <action>
Create `.claude/commands/logic/` directory with 5 slash command markdown files. Each file is a prompt that tells Claude Code what to do — they reference the MCP tools by name.

**status.md** (`/logic:status`):
- Instructions: Find all `*.logic.md` files in the project (use `find` or glob). For each file, call the `logic_md_validate` MCP tool with the file's content. Summarize results as a table: filename, valid/invalid, strategy name, step count. If no LOGIC.md files found, say so and suggest `/logic:init`.

**apply.md** (`/logic:apply`):
- Accept argument: `$ARGUMENTS` (path to a LOGIC.md file).
- Instructions: Read the specified LOGIC.md file. Call `logic_md_parse` to extract the spec. Call `logic_md_compile_workflow` with the file content to get the full compiled reasoning scaffold. Present the compiled scaffold clearly, then offer to apply it to the current task context.

**validate.md** (`/logic:validate`):
- Instructions: Find all `*.logic.md` files in the project. For each, read its content, call `logic_md_validate`, and if valid also call `logic_md_lint`. Present results: file path, validation status, any lint warnings. Summarize total valid/invalid/warnings at the end.

**init.md** (`/logic:init`):
- Accept argument: `$ARGUMENTS` (optional template name).
- Instructions: First call `logic_md_list_templates` to show available templates. If a template name was provided in arguments, call `logic_md_init` with that template name. If no template specified, ask the user to pick one. After init, show the generated content and ask where to save it.

**compile.md** (`/logic:compile`):
- Accept arguments: `$ARGUMENTS` (format: `<file_path> <step_name>`).
- Instructions: Read the LOGIC.md file. Call `logic_md_compile_step` with the file content and the specified step name. Display the compiled prompt segment with clear formatting. If no step specified, call `logic_md_parse` first to list available steps and ask which one.

**MCP config** — If `.claude/settings.json` exists, read it first and merge. Add or update the `mcpServers` key:
```json
{
  "mcpServers": {
    "logic-md": {
      "command": "npx",
      "args": ["-y", "logic-md-mcp"]
    }
  }
}
```
Note: Also add a comment-style note in the README (not the JSON) that for local dev, users can use `"command": "node", "args": ["./packages/mcp/dist/index.js"]`.
  </action>
  <verify>
    ls -la .claude/commands/logic/ && wc -l .claude/commands/logic/*.md && cat .claude/settings.json | node -e "process.stdin.resume(); let d=''; process.stdin.on('data',c=>d+=c); process.stdin.on('end',()=>{const j=JSON.parse(d); console.log('mcpServers' in j ? 'PASS: mcpServers present' : 'FAIL'); })"
  </verify>
  <done>5 slash command files exist in .claude/commands/logic/, each with clear MCP tool orchestration instructions. .claude/settings.json contains valid mcpServers config for logic-md.</done>
</task>

<task type="auto">
  <name>Task 2: Create 4 Claude Code workflow templates</name>
  <files>
    packages/cli/templates/code-review.logic.md
    packages/cli/templates/debug-workflow.logic.md
    packages/cli/templates/refactor.logic.md
    packages/cli/templates/architecture.logic.md
  </files>
  <action>
Create 4 new LOGIC.md templates following the exact format of existing templates (see `debugger.logic.md` for reference). Each has YAML frontmatter with `spec_version: "1.0"`, `name`, `description`, `reasoning` (strategy + max_iterations), `steps` (with description, needs, instructions), `contracts`, then a markdown body with usage notes.

**code-review.logic.md** — Structured PR/code review:
- Strategy: `cot` (chain-of-thought, methodical review)
- Steps: `understand` (read PR description, changed files, context), `analyze` (check correctness, edge cases, error handling, security), `assess_style` (coding standards, naming, patterns — needs: analyze), `summarize` (overall assessment with approve/request-changes/comment — needs: assess_style)
- Output contract: `review_result` object with verdict, issues list, suggestions

**debug-workflow.logic.md** — Claude Code debugging (distinct from existing `debugger.logic.md` which is a generic agent template):
- Strategy: `react` with max_iterations: 8
- Steps: `gather_context` (read error messages, stack traces, reproduction steps from user), `reproduce` (use tools to find and read relevant source files, attempt reproduction — needs: gather_context), `diagnose` (form hypotheses, use grep/read to trace code paths — needs: reproduce), `fix_and_verify` (implement fix, run tests — needs: diagnose)
- Output contract: `fix_report` object with root_cause, fix_description, files_changed, tests_passed

**refactor.logic.md** — Refactoring with impact analysis:
- Strategy: `cot`
- Steps: `scope` (identify target code, understand current structure and callers), `impact` (find all usages, downstream effects, test coverage — needs: scope), `plan` (design refactored structure, migration steps — needs: impact), `execute` (apply changes incrementally, run tests after each change — needs: plan)
- Output contract: `refactor_result` object with changes_made, tests_status, breaking_changes

**architecture.logic.md** — Architecture decision records:
- Strategy: `tot` (tree-of-thought for exploring alternatives)
- Steps: `context` (understand problem, constraints, requirements), `explore` (generate 2-3 architectural options with tradeoffs — needs: context), `evaluate` (compare options against constraints using decision matrix — needs: explore), `decide` (select option, document ADR with rationale — needs: evaluate)
- Output contract: `adr` object with decision, rationale, alternatives_considered, consequences

Each template must have valid LOGIC.md frontmatter that passes `logic_md_validate`. Use the exact YAML structure from existing templates — no extra keys, no missing required fields.
  </action>
  <verify>
    ls packages/cli/templates/*.logic.md | wc -l | xargs -I{} test {} -eq 16 && echo "PASS: 16 templates (12 existing + 4 new)" || echo "FAIL: expected 16 templates"; for f in packages/cli/templates/code-review.logic.md packages/cli/templates/debug-workflow.logic.md packages/cli/templates/refactor.logic.md packages/cli/templates/architecture.logic.md; do echo "--- $f ---"; head -3 "$f"; done
  </verify>
  <done>4 new templates exist in packages/cli/templates/ with valid LOGIC.md frontmatter. Total template count is 16. Each follows the established pattern from existing templates.</done>
</task>

<task type="auto">
  <name>Task 3: Create plugin documentation</name>
  <files>
    docs/claude-code-plugin.md
  </files>
  <action>
Create `docs/claude-code-plugin.md` with comprehensive setup and usage documentation:

**Sections:**

1. **Overview** — What the Claude Code plugin provides (slash commands + MCP integration for LOGIC.md)

2. **Quick Setup** — Two steps:
   - Copy `.claude/commands/logic/` into your project (or symlink)
   - Add the MCP server config to `.claude/settings.json` (show the JSON snippet)
   - For local development: alternative config using `node ./packages/mcp/dist/index.js`

3. **Slash Commands Reference** — Table of all 5 commands with:
   - Command name (e.g., `/logic:status`)
   - What it does (one-line)
   - Arguments (if any)
   - Example usage

4. **Workflow Templates** — List all 4 Claude Code templates with:
   - Name and strategy
   - When to use it
   - Example: `/logic:init code-review` then `/logic:apply ./code-review.logic.md`

5. **CLAUDE.md Integration** — Show how to add LOGIC.md references to a project's CLAUDE.md file. Example snippet:
   ```
   ## Reasoning Templates
   Use `/logic:status` to check project LOGIC.md files.
   Apply structured reasoning with `/logic:apply path/to/file.logic.md`.
   ```

6. **Available MCP Tools** — Brief reference table of the 7 MCP tools the slash commands use, so users understand what's happening under the hood.

Keep the doc practical and concise — no marketing fluff. Use fenced code blocks for all examples.
  </action>
  <verify>
    test -f docs/claude-code-plugin.md && wc -l docs/claude-code-plugin.md | awk '{print ($1 > 50) ? "PASS: doc has content ("$1" lines)" : "FAIL: doc too short"}'
  </verify>
  <done>docs/claude-code-plugin.md exists with setup instructions, command reference, template guide, CLAUDE.md integration example, and MCP tools reference.</done>
</task>

</tasks>

<verification>
All 5 slash commands exist in .claude/commands/logic/ with meaningful MCP tool orchestration instructions. MCP config in .claude/settings.json is valid JSON. 4 new templates in packages/cli/templates/ follow established format. Documentation covers setup, usage, and integration.
</verification>

<success_criteria>
- 5 slash command files in .claude/commands/logic/ (status, apply, validate, init, compile)
- .claude/settings.json has mcpServers.logic-md configured
- 4 new templates in packages/cli/templates/ (code-review, debug-workflow, refactor, architecture)
- docs/claude-code-plugin.md with setup and usage documentation
- Total template count: 16 (12 existing + 4 new)
</success_criteria>

<output>
After completion, create `.planning/quick/1-m6-claude-code-plugin-slash-commands-mcp/1-SUMMARY.md`
</output>
