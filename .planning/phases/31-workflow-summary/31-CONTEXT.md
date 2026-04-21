# Phase 31: Workflow-Level Summary - Context

**Gathered:** 2026-04-22
**Status:** Ready for planning
**Source:** User PRD-style spec (from `/gsd:plan-phase` invocation) + 4-question elicitation

<domain>
## Phase Boundary

After every workflow DAG reaches the terminal `complete` status, the worker generates a 3-5 sentence plain-English summary of what the workflow did and what it produced, persists it to `execution_history`, and the Output tab in the Execution Monitor renders it as a top card. Summary generation is non-blocking — failures do not fail the workflow, and the UI silently hides the card when `summary` is NULL.

**Critical terminology note (codebase reality, not spec):** The worker flips `execution_history.status` to `"complete"` — NOT `"completed"`. The user's PRD said "completed" but `src/workers/execution.worker.ts:178,361,443,512,580` confirms the value is `"complete"`. All plans must use `"complete"` when reading/writing this field.

Out of scope:
- Streaming/partial summary generation (write-once after DAG completion)
- Per-node summaries (existing per-node "Agent Summary" tab is unrelated and stays as-is)
- User editing of summary
- "Regenerate summary" button
- Running summarizer on pre-existing historical runs (only new runs get summaries)

</domain>

<decisions>
## Implementation Decisions

All items below are **locked decisions** — not to be re-litigated by the planner.

### Schema (Migration 0008)
Target: `drizzle/migrations/0008_execution_summary.sql` + `src/lib/db/schema.ts` (`executionHistory` table at line 137)

Add three nullable columns to `execution_history`:
- `summary text` — populated after DAG completes; NULL if generation failed or not-yet-generated
- `summary_generated_at timestamp` — set when summary is written; NULL otherwise
- `summary_tokens integer` — token count returned by LLM for cost tracking; NULL otherwise

All three MUST be nullable (no DEFAULT) — this is additive, does not require backfill, and keeps existing rows valid.

The drizzle schema definition in `src/lib/db/schema.ts` MUST be updated alongside the migration — if schema drifts from migration, types go stale.

### Summarizer Model Constant
Target: `src/lib/execution/default-model.ts`

ADD exported constant:
```ts
export const DEFAULT_SUMMARIZER_MODEL = "meta/llama-3.3-70b-instruct"
```

This is a plain NVIDIA NIM instruct model (NOT Nemotron — Nemotron is reasoning-mandatory and burns tokens on traces). All summarizer code paths MUST import this constant — no hardcoded model strings anywhere else.

### Worker Summarizer Logic
Target: `src/workers/execution.worker.ts` + new file `src/lib/execution/summarizer.ts`

The summarizer function lives in a new module `src/lib/execution/summarizer.ts` for testability. Signature:
```ts
summarizeRun(args: {
  runId: string
  userId: string
  nodeLogs: NodeLogEntry[]   // from execution_history.node_logs
}): Promise<{ summary: string; tokens: number } | null>
```

Returns `null` on any failure (network, auth, LLM error, timeout). Worker checks for `null` and skips DB write + SSE emit silently.

Integration point in the worker:
- AFTER the status flips to `"complete"` (at the `markRunComplete` / equivalent spot) but BEFORE the final `workflow:complete` SSE emission
- MUST NOT block the status flip — if the summarizer throws, catch it, log, and move on
- Workflow status stays `"complete"` regardless of summarizer outcome

Input collection (from elicitation Q1 = "All nodes"):
- Iterate over ALL entries in `node_logs` (not terminal nodes only, not filter-skipping)
- Truncate each node's `output` to 4000 chars (preserve first 4000, no ellipsis at read layer — the LLM sees truncated text, UI never sees this representation)
- Serialize as:
  ```
  <node name="{node.name || node.nodeId}">
  {truncated_output}
  </node>
  ```
- Join all node XML blocks with `\n\n`

LLM call (use existing `callLLM` in `src/lib/execution/llm-gateway.ts` — same path node execution uses, so BYOK credential resolution works automatically):
- Provider: `nvidia`
- Model: `DEFAULT_SUMMARIZER_MODEL` (imported)
- `max_tokens: 400`
- `temperature: 0.3` (mild creativity, mostly factual)
- System prompt (EXACT string, MUST be copied verbatim):
  ```
  You are a workflow summarizer. Read the node outputs below and produce a 3-5 sentence plain-English summary of what this workflow accomplished and what it produced. No markdown, no bullets, just prose. Focus on concrete deliverables, not process.
  ```
- User content: the serialized `<node>...</node>` XML blocks
- `userId`: the run's userId (so BYOK credential resolver finds the right NVIDIA key)

DB write (on successful LLM response):
- `UPDATE execution_history SET summary=$1, summary_generated_at=NOW(), summary_tokens=$2 WHERE id=$runId AND summary IS NULL`
- The `AND summary IS NULL` guard prevents overwriting on re-runs or concurrent writes — executions are immutable once terminal
- If zero rows affected: log (already populated), do not error

SSE emit:
- After successful DB write, emit `workflow:summary` event with payload `{ runId, summary, generatedAt }` to the same SSE channel that emits `workflow:complete`
- On failure: do NOT emit `workflow:summary` — UI polling will see NULL on next fetch and render nothing

### Failure Behavior (from elicitation Q4 = "Silent — hide card")
- Any error (LLM 4xx/5xx, missing NVIDIA credential, timeout, network): catch, log server-side with `runId` + error name + error message, continue
- Do NOT set `summary` to an error message string — leave it NULL
- Do NOT fail the workflow — `status` stays `"complete"`
- Do NOT retry — one-shot attempt; if it fails, summary just doesn't exist for that run
- UI renders nothing (no placeholder, no "Summary generation failed" text)

### API Payload
Target: `src/app/api/executions/[runId]/route.ts` + `src/app/api/executions/[runId]/stream/route.ts` (and any other execution read paths the UI calls)

Include in response:
- `summary: string | null`
- `summaryGeneratedAt: string | null` (ISO-8601 when non-null)

Do NOT include `summary_tokens` in the payload — internal cost tracking only, not displayed.

The stream endpoint must forward the `workflow:summary` SSE event to the client when it fires.

### UI — Execution Monitor Output Tab (from elicitation Q3 = "Top card, always visible")
Target: the React component that renders the Output tab of the Execution Monitor. Locate via `src/components/execution-monitor/` or search for the "Output" tab label.

Add a `<WorkflowSummaryCard>` component:
- Rendered at the TOP of the Output tab, BEFORE the first node output card
- Props: `summary: string | null`, `generatedAt: string | null`
- If `summary` is null or empty string: return `null` (render nothing — no placeholder)
- If `summary` is non-null: render a card with:
  - Header: "Workflow Summary" (small, uppercase-tracked label per existing card conventions)
  - Body: the `summary` text as plain prose in the existing card's body typography
  - Subtle accent border (use existing accent border token; match connector-style badges that already exist in the codebase for visual consistency)
  - Optional: muted "Generated {relative-time}" footer using `generatedAt`

SSE subscription: if the Output tab is already subscribing to the execution stream, add a handler for `workflow:summary` that updates local state so the card appears without a page refresh.

### E2E Verification (Plan 04)
Target workflow: "Cathy — Medical Communications" (existing in the user's account). This is the canonical verification workflow for this phase.

Steps (to be spelled out as a HUMAN-UAT plan):
1. Trigger a fresh run of the Cathy workflow on the deployed app
2. Poll `GET /api/executions/{runId}` until `status === "complete"`
3. Confirm response includes `summary` (non-null string) and `summaryGeneratedAt` (non-null ISO)
4. Open the Execution Monitor in the browser, Output tab
5. Confirm the Workflow Summary card renders at the top with the summary text
6. Trigger a second run with NVIDIA key deliberately revoked (or temporarily malformed) — confirm workflow still completes with `status === "complete"` but `summary` is NULL and no card renders

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents (planner, executor) MUST read these before planning or implementing.**

### Schema + Migration
- `src/lib/db/schema.ts` — drizzle schema; `executionHistory` table at line 137. New columns added here must match migration exactly.
- `drizzle/migrations/0007_kb_dim_1024.sql` — reference migration showing the project's migration style (plain SQL, no drizzle metadata extras)
- `drizzle/migrations/0005_reaper_failure_reason.sql` — reference for an additive nullable column migration

### Worker + Summarizer
- `src/workers/execution.worker.ts` — lines 168-185 (`markRunComplete`); lines 178, 361, 443, 512, 580 (all sites that set status to `"complete"` — summarizer must hook at the appropriate `complete` flip, likely `markRunComplete`)
- `src/lib/execution/llm-gateway.ts` — `callLLM` function; planner must read the signature + error-throwing conventions before using it in summarizer
- `src/lib/execution/default-model.ts` — add `DEFAULT_SUMMARIZER_MODEL` here. Follow exact export style of existing constants (`DEFAULT_MODEL`, `DEFAULT_NVIDIA_MODEL`)
- `src/lib/execution/error-normalizer.ts` — summarizer errors must be logged in a way consistent with existing error-logging patterns (do NOT pattern-match on response bodies — see CLAUDE.md gotcha)
- `src/lib/execution/errors.ts` — `MissingCredentialError`, `CredentialDecryptionError` classes; summarizer catch-all MUST include these

### API
- `src/app/api/executions/[runId]/route.ts` — primary GET handler; this is where `summary`, `summaryGeneratedAt` must be added to the response
- `src/app/api/executions/[runId]/stream/route.ts` — SSE stream; must forward `workflow:summary` event
- `src/app/api/executions/[runId]/events/route.ts` — check if this is separate from /stream; may also need update
- `src/app/api/executions/[runId]/state/route.ts` — check if this surfaces execution fields; may need update

### UI
- `src/components/` — locate the Execution Monitor component tree (search for "Output" tab label). Once found, record exact path.
- Existing card component pattern — reuse. Do NOT introduce a new card primitive.

### Project Guidelines
- `CLAUDE.md` — specifically the "Workflow Rules" (commit+push after every change), "Verification Protocol" (never PASS on unit tests alone), and "Gotchas" (never hardcode model strings, model resolution chain, error classification by HTTP status)

</canonical_refs>

<specifics>
## Specific Ideas

### Exact column names (SQL)
- `summary text NULL`
- `summary_generated_at timestamp NULL`
- `summary_tokens integer NULL`

### Exact drizzle schema additions
```ts
summary: text("summary"),
summaryGeneratedAt: timestamp("summary_generated_at"),
summaryTokens: integer("summary_tokens"),
```

### Exact constant
```ts
export const DEFAULT_SUMMARIZER_MODEL = "meta/llama-3.3-70b-instruct"
```

### Exact system prompt
```
You are a workflow summarizer. Read the node outputs below and produce a 3-5 sentence plain-English summary of what this workflow accomplished and what it produced. No markdown, no bullets, just prose. Focus on concrete deliverables, not process.
```

### Exact SSE event name
`workflow:summary`

### Exact SSE payload shape
```ts
{ runId: string, summary: string, generatedAt: string }  // ISO-8601 string for generatedAt
```

### Token cap
`max_tokens: 400` on the `callLLM` call.

### Input truncation
Each node output truncated to 4000 chars before serialization. No ellipsis in the truncated string — just cut at char 4000.

### Wave/dependency layout for planner
- Plan 01 (Migration 0008 + constant): **wave 1**, autonomous
- Plan 02 (Worker summarizer): **wave 2**, depends on Plan 01 (needs column to write to, needs constant to import)
- Plan 03 (API + UI top card): **wave 2**, depends on Plan 01 (needs column to read from). Parallel with Plan 02 — no file overlap (worker vs api+ui)
- Plan 04 (E2E verification): **wave 3**, depends on 01-03 all complete + deployment. `autonomous: false` (user triggers workflow, verifies in browser)

</specifics>

<deferred>
## Deferred Ideas

- Streaming/partial summary generation — write-once only for now
- Per-node summaries — separate feature, not this phase
- "Regenerate summary" button — only if users ask for it later
- Summary editing — not planned
- Running summarizer on pre-existing historical `execution_history` rows — only new runs get summaries
- Caching summaries or sharing across identical inputs — not needed; one summary per run
- Different summarizer models per-user or per-workflow — single default for now
- Localization of summary output language — English only (matches existing app)
- `summary_tokens` surfaced to user — internal cost metric only

</deferred>

---

*Phase: 31-workflow-summary*
*Context gathered: 2026-04-22 via PRD-style spec + 4-question elicitation*
