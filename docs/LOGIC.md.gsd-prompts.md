# GSD Implementation Prompt — LOGIC.md Parser & Runtime

Copy-paste this into Claude Code to build the LOGIC.md ecosystem.

---

## Milestone 1: Core Parser & Validator

```
/gsd:new-project

## What
Build the LOGIC.md parser, JSON Schema validator, and CLI linter as an npm package (`@logic-md/core`).

## Context
LOGIC.md is a new open-source spec for declarative reasoning scaffolds in AI agent systems. The file format is YAML frontmatter in Markdown (same as Jekyll/Hugo/Cursor .mdc). The spec defines how agents reason — strategies (CoT, ReAct, ToT, GoT), step DAGs with typed I/O, conditional branching, inter-agent contracts, quality gates, self-reflection loops, retry policies, and fallback handlers. No existing implementation exists — this is greenfield. The full spec is at ./LOGIC.md.spec.md — read it first.

## Success Criteria
- `@logic-md/core` npm package with TypeScript source
- Parser: reads .md files, extracts YAML frontmatter, returns typed LogicSpec object
- Validator: validates parsed YAML against JSON Schema (embedded in package)
- Expression engine: evaluates `{{ }}` template expressions with context injection
- DAG resolver: topologically sorts steps, detects cycles, resolves `needs` dependencies
- Inheritance resolver: handles `extends` (single inheritance) and `imports` (composition) with `$ref` resolution
- CLI: `logic-md validate <file>` — validates a LOGIC.md file and reports errors
- CLI: `logic-md lint <file>` — checks best practices (unused steps, unreachable branches, missing fallbacks)
- CLI: `logic-md compile <file>` — outputs the compiled reasoning scaffold for a given step
- 90%+ test coverage on parser, validator, expression engine, and DAG resolver
- Published to npm (or ready to publish)

## Constraints
- TypeScript, strict mode, no `any` types
- Use `gray-matter` for frontmatter extraction
- Use `ajv` for JSON Schema validation
- Use `js-yaml` for YAML parsing (gray-matter dependency)
- Zero runtime dependencies beyond gray-matter + ajv
- Expression engine: custom parser (no eval/Function constructor) — support dot notation, array methods (.length, .avg(), .min(), .max(), .every(), .some(), .contains()), comparison operators, logical AND/OR
- Target Node 18+ and modern bundlers
- MIT license
- Monorepo structure: packages/core, packages/cli, packages/runtime (future)
```

---

## Milestone 2: Reasoning Compiler (Prompt Middleware)

```
/gsd:new-milestone

## What
Build the reasoning compiler that transforms a parsed LOGIC.md into injectable prompt segments — the middleware layer between system prompt and user message.

## Context
This is the runtime heart of LOGIC.md. Given a parsed LogicSpec and a current execution context (which step is running, what previous steps produced, what the input is), the compiler generates a structured text block that gets injected into the LLM prompt. It must handle: step-specific instruction injection, output schema enforcement (compile to structured output instructions), active quality gate injection, branch context (why this branch was taken), retry context (which attempt this is, what failed before), and confidence tracking. The compiler output is plain text (not YAML) — it's the "reasoning scaffold" section of the prompt.

## Success Criteria
- `compileStep(spec, stepName, context)` → returns { systemPromptSegment, outputSchema, qualityGates }
- `systemPromptSegment` is a formatted text block ready for injection between system prompt and user message
- Output schema compiles to structured output instructions compatible with OpenAI/Anthropic/Gemini structured output modes
- Quality gates compile to post-processing validation checks (returned as executable functions)
- Self-reflection gates compile to a follow-up prompt template
- Branch context includes: which branch was taken, why (the `reason` field), what alternatives existed
- Retry context includes: attempt number, previous failure reason, what to try differently
- Confidence tracking: accepts confidence from LLM response, compares against step thresholds, triggers appropriate action (proceed/retry/escalate)
- Full test suite covering: linear workflows, branching workflows, retry scenarios, quality gate failures, self-reflection loops

## Constraints
- Pure functions — no side effects, no I/O
- Compiler output must be model-agnostic (works with any LLM)
- Output schema compilation must support both JSON mode and function-calling mode
- Keep compiled prompt segments under 2000 tokens for efficiency
- Include token estimation utility (rough count) for compiled segments
```

---

## Milestone 3: Visual Builder Integration (Modular9)

```
/gsd:new-milestone

## What
Wire LOGIC.md into Modular9's agent-runner as a reasoning middleware layer, with visual editor support in the node configuration panel.

## Context
Modular9 is a visual node-based agent builder (like n8n/Flowise). Each node is a plugin with a system prompt and LLM configuration. Currently, reasoning behavior is entirely implicit in the system prompt — no structured reasoning, no contracts, no quality gates. LOGIC.md integration adds a reasoning configuration layer per node AND per workflow. The agent-runner must: load node-level LOGIC.md from plugin definitions, merge with workflow-level LOGIC.md, compile the reasoning scaffold per execution step, inject it into the LLM call, validate outputs against contracts, run quality gates, and handle failures per fallback policy. The visual editor should expose LOGIC.md configuration as a structured form (not raw YAML editing) with: strategy selection dropdown, step builder (drag-and-drop DAG), contract editor (input/output schema builder), quality gate builder, and a raw YAML tab for power users.

## Success Criteria
- Agent-runner integration:
  - `LogicMiddleware` class that wraps LLM calls with reasoning scaffold injection
  - Loads and merges LOGIC.md files (node-level overrides workflow-level)
  - Compiles per-step reasoning scaffolds using Milestone 2's compiler
  - Validates inter-node contracts at connection time (in editor) and at runtime
  - Runs quality gates post-LLM-call, triggers retry/escalate/fallback per config
  - Circuit breaker implementation (max retries, cooldown)
  - Execution trace logging: which steps ran, which branches taken, confidence scores, gate results
- Visual editor components (React):
  - Strategy selector (dropdown with description tooltips)
  - Step DAG editor (visual node graph within the plugin config panel)
  - Contract editor (JSON Schema builder UI — input/output fields with type selectors)
  - Quality gate builder (expression builder with autocomplete)
  - Fallback configuration panel
  - Raw YAML tab with syntax highlighting and live validation
  - LOGIC.md import/export (load from file, save to file)
- Node plugin SDK update:
  - Plugins can ship a default LOGIC.md
  - Plugin manifest includes `logic` field pointing to the LOGIC.md file
  - Runtime loads plugin LOGIC.md as base, user overrides merge on top

## Constraints
- Agent-runner: TypeScript, integrates with existing Modular9 execution engine
- Visual editor: React + Tailwind (matching Modular9's existing UI)
- Contract validation at connection time must be < 50ms (no LLM calls — pure schema comparison)
- Execution trace must be viewable in Modular9's run inspector
- Backward compatible: nodes without LOGIC.md continue to work exactly as before
- LOGIC.md is optional per node — never required
```

---

## Milestone 4: Template Marketplace & Community

```
/gsd:new-milestone

## What
Build a community template marketplace for LOGIC.md reasoning patterns — the "cursor.directory for reasoning scaffolds."

## Context
The adoption playbook from .cursorrules, MCP, and Conventional Commits shows that community templates drive adoption faster than framework integration alone. The marketplace should let developers browse, search, and one-click install reasoning patterns for common agent types: code reviewer, research synthesizer, data analyst, customer support agent, content writer, security auditor, etc. Each template is a LOGIC.md file with documentation. Templates can be rated, forked, and versioned. This is the primary growth engine for LOGIC.md adoption.

## Success Criteria
- Web app (Next.js) at logic-md.org/templates
- Template registry: submit, browse, search, filter by category/strategy/rating
- One-click copy (LOGIC.md content to clipboard)
- GitHub integration: submit templates via PR to a public repo
- Template metadata: name, description, author, category, strategy, stars, forks
- 20+ seed templates covering major agent archetypes
- CLI integration: `logic-md init <template-name>` scaffolds a LOGIC.md from a template
- Template validation: all submitted templates must pass `logic-md validate`

## Constraints
- Next.js + Tailwind + shadcn/ui
- Template storage: GitHub repo (templates as .md files) — no database needed for v1
- Search: client-side fuzzy search (fuse.js) for v1
- Auth: GitHub OAuth for submissions
- Hosting: Vercel
- Keep it simple — this is a content site with a good search, not a full marketplace platform
```

---

## Milestone 5: Open Source Launch

```
/gsd:new-milestone

## What
Prepare and execute the open-source launch of LOGIC.md — spec, parser, CLI, templates, and documentation site.

## Context
The launch strategy follows MCP's playbook: publish spec + reference implementation simultaneously, seed with templates, get early framework integrations, aim for Linux Foundation governance. Target audience: AI agent developers, framework maintainers (LangGraph, CrewAI, AutoGen), visual builder teams (Flowise, Langflow, Dify), and enterprise AI teams needing auditable reasoning. The launch should generate awareness in the AI agent development community and establish LOGIC.md as the standard reasoning specification format.

## Success Criteria
- GitHub org: github.com/logic-md
- Repos: spec, core (parser+CLI), templates, docs
- Documentation site (logic-md.org): spec reference, getting started guide, integration guides (LangGraph, CrewAI, standalone), template gallery, contributing guide
- README with clear value prop, quick start, and comparison table (what LOGIC.md is vs isn't)
- Launch blog post: "The Missing Layer in AI Agent Architecture"
- Hacker News / Reddit / X launch posts
- NPM packages published: @logic-md/core, @logic-md/cli
- 3+ framework integration examples (LangGraph, CrewAI, standalone Node.js)
- CONTRIBUTING.md with template submission guide
- LICENSE (MIT for code, CC-BY-4.0 for spec)
- GitHub Actions CI: test, lint, validate templates on PR

## Constraints
- Spec must be frozen at v1.0 before launch (no breaking changes post-launch)
- All seed templates must pass validation
- Docs must include at least one complete tutorial (build a code review agent with LOGIC.md)
- Keep launch scope tight — don't try to have everything, focus on the spec + parser + templates
- Enterprise features (analytics, governance) are NOT part of the open-source launch
```
