# Phase 8: Plugin SDK and Middleware Engine Core - Context

**Gathered:** 2026-04-02
**Status:** Ready for planning

<domain>
## Phase Boundary

Extend the plugin manifest schema to support an optional LOGIC.md file, wire @logic-md/core's compiler into the agent-runner as a LogicMiddleware class, and implement a three-layer merge cascade (workflow → plugin → user override) for reasoning configuration. Nodes without any LOGIC.md continue working exactly as today.

</domain>

<decisions>
## Implementation Decisions

### @logic-md/core Integration
- **Monorepo workspace link** — add packages/core/ as an npm workspace in Modular9, pointing to the existing local copy at `/Users/rainierpotgieter/development/logic-md/packages/core/`
- @logic-md/core's dependencies (ajv, ajv-formats, gray-matter, yaml) are acceptable as transitive dependencies
- Import from `@logic-md/core` — use the package's existing barrel exports (compileStep, compileWorkflow, expression evaluate, DAG resolver, parser, types)

### Merge Cascade Design
- **Three-layer deep merge**: workflow-level (base) → plugin default (narrows) → user per-node override (final, most specific wins)
- **Deep merge** semantics: node-level fields override workflow fields, but missing node fields inherit from workflow (e.g. node sets strategy but inherits contracts from workflow)
- **No LOGIC.md anywhere = skip middleware entirely** — this is the backward-compat path (SDK-03). No global default reasoning scaffold is applied.
- Workflow-level LOGIC.md is defined in **workflow settings panel** — a global config that applies to all nodes unless overridden

### Middleware Hook Point
- **LogicMiddleware is a class, instantiated per-run** — `new LogicMiddleware(workflowLogicMd)` holds workflow context, accumulates trace state across nodes
- **Wraps runAgentNode** — the middleware intercepts before system prompt assembly, adds the compiled scaffold, and validates after LLM response
- **runAgentNode uses middleware internally** — executors (inline-executor, BullMQ worker) keep calling runAgentNode unchanged. The middleware is an implementation detail inside agent-runner. No executor changes needed.
- **Injection method: append to system prompt** — `systemPrompt = existingSystemPrompt + '\n\n' + compiledSegment`. Simple, works with all providers, no callLLM API change.

### Per-Node LOGIC.md Storage
- **logicConfig field on SpecialistNodeData** — stored as a structured JS object matching LogicSpec, saved with the canvas JSONB when workflow is saved. No new DB table or column.
- **Parsed object format** — the visual editor writes structured data, raw YAML is generated from it (not the other way around). Parsed at load time, no runtime YAML parsing needed.
- **Workflow-level LOGIC.md in canvas JSONB metadata** — stored at `canvas.logicConfig` alongside viewport/nodes/edges in the existing canvas column.
- **Plugin LOGIC.md is a file path** — `"logic": "LOGIC.md"` in plugin.json, registry reads from `src/plugins/{id}/LOGIC.md` at load time (same pattern as skill files).

### Claude's Discretion
- LogicMiddleware internal method decomposition (compile, inject, validate)
- How trace state is accumulated across nodes within the class
- Error handling for malformed LOGIC.md files (skip gracefully vs warn)
- TypeScript interface design for logicConfig on SpecialistNodeData

</decisions>

<specifics>
## Specific Ideas

- The middleware should feel invisible to existing users — if no LOGIC.md exists anywhere, the execution path is byte-for-byte identical to today
- The monorepo workspace link means `npm install` in Modular9 automatically links @logic-md/core — no manual symlink step
- Plugin LOGIC.md loading follows the exact same pattern as skill file loading in registry.ts (loadSkillContent pattern)

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope

</deferred>

---

*Phase: 08-plugin-sdk-and-middleware-engine-core*
*Context gathered: 2026-04-02*
