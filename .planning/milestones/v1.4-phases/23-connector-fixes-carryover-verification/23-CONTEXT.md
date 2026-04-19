# Phase 23: Connector Fixes + Carryover Verification - Context

**Gathered:** 2026-04-16
**Status:** Ready for planning

<domain>
## Phase Boundary

Fix the known StoryForge connector auth bug, make connector failure errors attribute to the connector node (not the upstream specialist), verify the MCP clean-room build, and confirm two carryover UI fixes (orphan model auto-clear + composer bar toggle) still hold. All autonomous dev-machine work — no prod access required.

Covers CONN-01, CONN-02, UAT-04, UI-01, UI-02. No new surface area.

</domain>

<decisions>
## Implementation Decisions

### CONN-01 — StoryForge auth diagnosis + fix
- **D-01:** Plan includes a diagnosis step first: trace the full credential path from node settings UI → `connectorConfig` → `executeStoryForgeRenderer()` call at `src/lib/execution/connector-executor.ts` §2277-2286. Identify the 401 root cause (wrong header name? wrong key source? wrong URL? credential mapping bug?) before writing any fix.
- **D-02:** Verification standard is correct outbound request (right `X-API-Key` header + correct credential from the correct source), NOT a live 2xx from StoryForge's render service. The external API may be unreachable or require a paid key — code correctness is what CONN-01 tests.
- **D-03:** Fix is scoped to the StoryForge connector code path only. Other connectors' auth patterns are out of scope for this phase.

### CONN-02 — Error attribution mechanism
- **D-04:** Add a new nullable `failed_node_id TEXT` column to `execution_history` via migration 0006. When a connector node fails, `updateRunError()` in `src/workers/execution.worker.ts` writes the connector's `node.id` to this column. The existing `nodeLogs` array continues to carry the full trace — `failed_node_id` is the queryable top-level attribution.
- **D-05:** Scope is connector failures only. Specialist/LLM node failures and KB node failures are a different attribution problem and out of scope for CONN-02. The DAG loop connector catch block (§450-466 in execution.worker.ts) is the single write site.
- **D-06:** Verification: run a workflow with a deliberately misconfigured connector. Check that `execution_history.failed_node_id` points at the connector node, not the specialist that fed into it.

### UAT-04 + UI-01 + UI-02 — Verification approach
- **D-07:** All three verification items go in a single plan with three check tasks. Evidence is test output or grep-verified patterns. No code changes unless a regression is found.
- **D-08:** If UI-01 (orphan model auto-clear) or UI-02 (composer bar toggle) verification finds a regression, fix it inline in the same task + commit. Verification task becomes a fix task. No separate gap-closure plans.
- **D-09:** UAT-04 test: `cd packages/modular9-mcp && rm -rf node_modules dist && npm install && npm run build` in a clean state. Verify `dist/index.js` has a shebang line and 8 `modular9_*` tool registrations.
- **D-10:** UI-01 test: confirm `VALID_MODEL_VALUES` in `src/components/canvas/nodes/specialist-node.tsx` is derived from the model dropdown, and that a node with a stale `selectedModel` not in that set falls back on mount.
- **D-11:** UI-02 test: confirm composer bar in `src/components/canvas/canvas-shell.tsx` hides when a node settings panel is open and reappears when deselected.

### Claude's Discretion
- Exact structure of the connector diagnosis writeup (inline in SUMMARY vs separate doc) — planner decides.
- Whether migration 0006 co-migrates with CONN-02's fix or ships as a separate task — planner decides based on dependency order.
- How to simulate a deliberately broken connector for CONN-02 verification — planner decides (mock, test fixture, or manual).
- Whether to run `tsc --noEmit` as a regression check across all modified files — planner decides.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Connector execution
- `src/lib/execution/connector-executor.ts` — All connector dispatch logic; StoryForge handler at §2277-2300; test connection at §2244-2260
- `src/plugins/storyforge-renderer/plugin.json` — Plugin definition and connector config schema
- `src/plugins/storyforge-renderer/skills/connector/SKILL.md` — Auth fields: `api_key` (required), `render_url` (optional)

### Error attribution
- `src/workers/execution.worker.ts` — `updateRunError()` at §166-180 (writes `errorMessage`, needs `failed_node_id`); connector catch at §450-466 (captures `node.id` in nodeLogs but not top-level)
- `src/lib/db/schema.ts` — `executionHistory` table definition; new `failed_node_id` column lands here

### Execution worker + inline executor
- `src/lib/execution/inline-executor.ts` — Alternative execution path; check if it also needs `failed_node_id` for CONN-02 consistency
- `src/lib/execution/error-normalizer.ts` — Error classification by HTTP status (CLAUDE.md: never pattern-match on response body)

### MCP package (UAT-04)
- `packages/modular9-mcp/package.json` — Build config, bin entry, dependencies
- `packages/modular9-mcp/tsup.config.ts` — Bundle config
- `packages/modular9-mcp/src/` — Source files; verify 8 `modular9_*` tool registrations

### UI carryover verification
- `src/components/canvas/nodes/specialist-node.tsx` — `VALID_MODEL_VALUES` and self-healing `selectedModel` logic (UI-01)
- `src/components/canvas/canvas-shell.tsx` — Composer bar visibility toggle (UI-02)
- `src/lib/execution/default-model.ts` — SSOT for model defaults (CLAUDE.md: never hardcode model strings)

### Phase 22 context (prior decisions)
- `.planning/phases/22-operational-foundation/22-CONTEXT.md` — D-06: `failureReason` column pattern; D-07: fail-closed auth pattern. Both inform CONN-02 and CONN-01 approach consistency.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- **`connector-executor.ts`**: Dispatcher + per-connector handlers already modularized. StoryForge fix is localized to its handler function + testConnection case.
- **`updateRunError()`**: Single function in execution.worker.ts that all error paths call — adding `failedNodeId` parameter has one call site to update.
- **`VALID_MODEL_VALUES`**: Already derived from dropdown in specialist-node.tsx — verification is a grep + read, not code.
- **Drizzle migration pattern**: 0004 + 0005 established the pattern. 0006 follows same tooling.

### Established Patterns
- Error normalizer classifies by HTTP status (CLAUDE.md gotcha) — CONN-02 attribution is orthogonal (node identity, not error class).
- Phase 22's `failureReason` column (nullable text on execution_history) is the precedent for adding nullable columns with backward-compatible migration.
- Connector `testConnection` pattern (§2220-2260) validates auth before runtime — could inform CONN-01 diagnosis.

### Integration Points
- **Migration 0006**: same flow as 0005 — `drizzle-kit generate`, add column to schema.ts, apply.
- **execution.worker.ts DAG loop**: connector catch block (§450-466) already has `node.id` — just needs to propagate it to `updateRunError`.
- **inline-executor.ts**: alternative exec path — check if connectors can run there too for CONN-02 consistency.

</code_context>

<specifics>
## Specific Ideas

No specific requirements — open to standard approaches.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 23-connector-fixes-carryover-verification*
*Context gathered: 2026-04-16*
