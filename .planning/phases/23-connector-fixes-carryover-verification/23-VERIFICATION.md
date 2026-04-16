---
phase: 23-connector-fixes-carryover-verification
verified: 2026-04-15T16:10:00Z
status: passed
score: 5/5
overrides_applied: 0
---

# Phase 23: Connector Fixes + Carryover Verification -- Verification Report

**Phase Goal:** The known connector bugs are fixed, error attribution points at the right node, and the carryover UI/build verifications from v1.3 pass against the current codebase.
**Verified:** 2026-04-15T16:10:00Z
**Status:** passed
**Re-verification:** No -- initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | StoryForge connector sends correct auth header from correct credential source (CONN-01) | VERIFIED | `connector-executor.ts:2277` reads `config.auth.api_key`, line 2285 sends it as `X-API-Key` header. `testConnectorAuth` at line 2246 reads `auth.api_key` and line 2250 sends `X-API-Key`. Both paths use `auth.render_url` as primary URL source. 3 Vitest tests pass (correct header, default URL fallback, missing key rejection). |
| 2 | Connector failure writes `failed_node_id` pointing at the connector, not the specialist (CONN-02) | VERIFIED | `schema.ts:152` defines `failedNodeId: text("failed_node_id")`. Worker connector catch at line 473 writes `failedNodeId: node.id`. Inline-executor connector catch at line 430 writes `failedNodeId: node.id`. Outer catch calls at worker:739 and inline:678 pass only 3 args (no failedNodeId). Migration 0006 SQL confirmed. 12 Vitest tests pass. |
| 3 | `packages/modular9-mcp/` builds cleanly producing `dist/index.js` with shebang + 8 tools (UAT-04) | VERIFIED | `dist/index.js` exists (457 lines). Line 1: `#!/usr/bin/env node`. All 8 tools present: `modular9_get_execution_status`, `modular9_get_workflow`, `modular9_list_packs`, `modular9_list_plugins`, `modular9_list_templates`, `modular9_list_workflows`, `modular9_load_template`, `modular9_run_workflow`. |
| 4 | Stale `selectedModel` absent from `VALID_MODEL_VALUES` falls back on mount (UI-01) | VERIFIED | `specialist-node.tsx:163-165`: `VALID_MODEL_VALUES` is `new Set(SUPPORTED_MODEL_GROUPS.flatMap(g => g.models.map(m => m.value)))` -- derived from dropdown, not hardcoded. Lines 259-269: `useEffect` on mount checks `!VALID_MODEL_VALUES.has(model)` and calls `updateNodeData(id, { selectedModel: null })`. Dependency array is `[]` (mount-only). |
| 5 | Composer bar hides when node settings open, restores on deselect (UI-02) | VERIFIED | `canvas-shell.tsx:398`: `{!nodes.some((n) => n.selected) && (<AgentChatInput .../>)}`. `nodes` sourced from Zustand store via `useCanvasStore(useShallow(...))` at line 74. Comment on line 397 documents z-index overlap rationale. |

**Score:** 5/5 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `src/lib/execution/connector-executor.ts` | StoryForge connector with correct auth path | VERIFIED | `config.auth.api_key` at line 2277, `config.auth.render_url` at line 2282, `X-API-Key` header at line 2285. testConnectorAuth consistent at lines 2245-2250. |
| `src/lib/db/schema.ts` | failed_node_id column on executionHistory | VERIFIED | Line 152: `failedNodeId: text("failed_node_id")` with CONN-02 comment |
| `src/workers/execution.worker.ts` | updateRunError with failedNodeId parameter | VERIFIED | Lines 166-182: optional `failedNodeId` param with spread. Connector catch at 471-474 writes `failedNodeId: node.id`. |
| `src/lib/execution/inline-executor.ts` | updateRunError with failedNodeId parameter (inline path) | VERIFIED | Lines 128-144: same pattern. Connector catch at 428-431 writes `failedNodeId: node.id`. |
| `src/__tests__/correctness/storyforge-auth.test.ts` | StoryForge auth path tests | VERIFIED | 139 lines, 3 test cases, all passing. Mocks fetch, verifies X-API-Key header, custom URL, default URL fallback, missing key rejection. |
| `src/__tests__/correctness/error-attribution.test.ts` | Error attribution tests | VERIFIED | 140 lines, 12 test cases, all passing. Static analysis verifying schema, worker, inline-executor patterns, and scope boundary (D-05). |
| `packages/modular9-mcp/dist/index.js` | Built MCP server with shebang and 8 tools | VERIFIED | 457 lines, shebang present, 8/8 `modular9_*` tools confirmed by `sort -u` count. |
| `drizzle/migrations/0006_tan_thunderbolts.sql` | Migration adding failed_node_id column | VERIFIED | Contains `ALTER TABLE "execution_history" ADD COLUMN "failed_node_id" text`. Journal idx 6 present. Snapshot 0006 exists. |
| `src/components/canvas/nodes/specialist-node.tsx` | Self-healing orphan model logic | VERIFIED | `VALID_MODEL_VALUES` derived from `SUPPORTED_MODEL_GROUPS` (line 163-165). Auto-clear useEffect at lines 259-269. |
| `src/components/canvas/canvas-shell.tsx` | Composer bar conditional rendering | VERIFIED | `!nodes.some((n) => n.selected)` conditional at line 398. `nodes` from Zustand store at line 74. |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `node.data.connectorConfig.auth.api_key` | `X-API-Key` header in fetch call | `executeStoryForgeRenderer` function | WIRED | Line 2277 reads apiKey from `config.auth.api_key`, line 2285 sets `'X-API-Key': apiKey` in headers, line 2302 passes headers to fetch. |
| `node.data.connectorConfig.auth.render_url` | `baseUrl` in fetch URL | `executeStoryForgeRenderer` function | WIRED | Line 2282 reads `config.auth.render_url` as primary source. Line 2302 uses `${baseUrl}/api/render` in fetch call. Consistent with testConnectorAuth at line 2245. |
| Connector catch block (worker line 471) | `updateRunError` / direct DB write | `db.update(executionHistory).set({ failedNodeId: node.id })` | WIRED | Direct write in connector catch at lines 471-474, before `continue`. Outer catch at line 739 does NOT pass failedNodeId (3 args only). |
| Connector catch block (inline line 428) | Direct DB write | Same pattern as worker | WIRED | Direct write at lines 428-431, before `continue`. Outer catch at line 678 does NOT pass failedNodeId (3 args only). |
| `executionHistory.failedNodeId` schema column | `updateRunError .set({ failedNodeId })` | Drizzle ORM update | WIRED | Schema at line 152 defines column. Both `updateRunError` implementations (worker:179, inline:141) spread `failedNodeId` into `.set()`. |
| `VALID_MODEL_VALUES` Set | useEffect on mount | `if model && !VALID_MODEL_VALUES.has(model) then updateNodeData(id, { selectedModel: null })` | WIRED | Set defined at line 163. useEffect at line 259 reads `nodeData.selectedModel`, checks against Set, calls `updateNodeData(id, { selectedModel: null })`. |
| `nodes.some(n => n.selected)` | `AgentChatInput` render | `{!nodes.some((n) => n.selected) && <AgentChatInput />}` | WIRED | Conditional at line 398. `nodes` from `useCanvasStore` Zustand selector at line 74. |

### Data-Flow Trace (Level 4)

Not applicable -- phase 23 artifacts are execution-layer logic (auth headers, DB writes, migration) and UI verification (conditional rendering, model auto-clear). No dynamic-data-rendering components were created.

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| StoryForge auth test suite passes | `npx vitest run src/__tests__/correctness/storyforge-auth.test.ts` | 3/3 tests pass (609ms) | PASS |
| Error attribution test suite passes | `npx vitest run src/__tests__/correctness/error-attribution.test.ts` | 12/12 tests pass (383ms) | PASS |
| MCP dist has shebang | `head -1 packages/modular9-mcp/dist/index.js` | `#!/usr/bin/env node` | PASS |
| MCP dist has 8 tools | `grep -o "modular9_[a-z_]*" dist/index.js | sort -u | wc -l` | 8 | PASS |
| No hardcoded API keys in connector-executor.ts | `grep "api_key.*=.*['\"]" connector-executor.ts` | No matches | PASS |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| CONN-01 | 23-01-PLAN | StoryForge connector reads API key from correct source, sends correct header | SATISFIED | `config.auth.api_key` -> `X-API-Key` header confirmed in code. `auth.render_url` source consistency between testConnectorAuth and executeStoryForgeRenderer. 3 unit tests pass. |
| CONN-02 | 23-02-PLAN | Connector failure writes failed_node_id pointing at connector node | SATISFIED | `failedNodeId` column in schema.ts. Direct DB write `{ failedNodeId: node.id }` in connector catch blocks of both worker and inline-executor. Specialist/KB handlers do NOT write failedNodeId. Migration 0006 generated. 12 unit tests pass. |
| UAT-04 | 23-03-PLAN | MCP clean-room build produces dist/index.js with shebang + 8 tools | SATISFIED | `dist/index.js` has `#!/usr/bin/env node` shebang and all 8 `modular9_*` tools present (verified by grep). |
| UI-01 | 23-03-PLAN | Orphaned selectedModel auto-clear on mount | SATISFIED | `VALID_MODEL_VALUES` derived from `SUPPORTED_MODEL_GROUPS.flatMap()`. useEffect on mount clears stale model to null. No hardcoded model strings. |
| UI-02 | 23-03-PLAN | Composer bar hides when node selected, restores on deselect | SATISFIED | `{!nodes.some((n) => n.selected) && <AgentChatInput .../>}` at canvas-shell.tsx:398. nodes from Zustand store. |

**Orphaned requirements check:** REQUIREMENTS.md maps CONN-01, CONN-02, UAT-04, UI-01, UI-02 to Phase 23. All 5 are covered by plans and verified. No orphaned requirements.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `src/lib/execution/connector-executor.ts` | 647-2212 | 14 TODO comments for OAuth flow (Phases 2-3) | INFO | Pre-existing OAuth placeholder comments for other connectors. Not related to Phase 23 work. Not blockers. |

### Human Verification Required

None -- all 5 success criteria are verifiable via code inspection and automated tests. CONN-01 code correctness is verified (per D-02, live 2xx verification is out of scope). UI-01 and UI-02 are static code verification of existing patterns.

### Gaps Summary

No gaps found. All 5 roadmap success criteria verified through code inspection, artifact existence checks, key link tracing, and automated test execution. StoryForge auth fix is correct (render_url source consistency restored, api_key path was already correct). Error attribution writes failedNodeId in both execution paths for connector failures only. MCP build, orphan model auto-clear, and composer bar toggle all confirmed intact.

---

_Verified: 2026-04-15T16:10:00Z_
_Verifier: Claude (gsd-verifier)_
