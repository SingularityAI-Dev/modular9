---
status: approved-for-planning
approval_note: User approved 2026-05-24 before running /sync + /clear; fresh session should proceed directly to writing-plans without re-running brainstorming.
date: 2026-05-24
topic: logicmd-visibility-surface
workflow: superpowers
upstream_design: brainstorming conversation 2026-05-21 → 2026-05-24
next: superpowers:writing-plans
---

# LogicMD Visibility Surface — Design

## Problem

Modular9 ships full LogicMD execution infrastructure and runs it silently on every workflow that uses a template — but users have no way to see it, discover it, or control it.

**What ships today (verified):**
- `@logic-md/core@1.5.0` exposes `parse`, `compileStep`, `compileWorkflow`, `LogicSpec`, `CompiledStep`, `ExecutionContext`, all 5 reasoning strategies (`cot, react, tot, got, plan-execute`), contracts, quality gates, retry policies.
- Server-side pipeline runs end-to-end: `src/lib/execution/logic-middleware.ts` synthesizes a `__synthetic__` step from any `logicConfig` with no explicit steps, calls `compileStep`, appends `systemPromptSegment` to system prompts via `agent-runner.ts:200-259`, validates output contracts via `contract-validator.ts`, runs quality gates via `quality-gate-runner.ts`, emits `node:trace` SSE events via `trace-collector.ts`.
- 18+ templates ship `logicConfig` via the `logic()` helper at `src/lib/templates/index.ts:103-126`. Every template-spawned workflow runs logic.
- Full visual editor at `src/components/canvas/nodes/logic-editor/` (strategy-selector, contract-editor, quality-gate-builder, raw-yaml-tab, import-export).
- `TraceInspector` component at `src/components/canvas/trace-inspector.tsx`, mounted in `execution-card.tsx:253`, renders strategy badges, confidence scores, branch decisions, quality gate results. Hook `use-execution-stream.ts:198,390` already consumes `node:trace` events client-side.

**The gap:**
1. No badge on `specialist-node.tsx` showing a node has `logicConfig` attached. The editor lives buried in the Advanced Settings dialog.
2. The Logic tab opens to an empty editor — no example library to remix.
3. Plugin-level `logic:` manifest field is plumbed at `src/lib/plugins/registry.ts:123-142` but zero plugins set it. (Explicitly out of scope for this spec; Phase 2 work.)

**User experience today:** Open a Specialist node → notice it executes → never know logic is running. Open Advanced Settings → discover a "Logic" tab → open it → see an empty form with no scaffolding. Decide it's not worth filling in.

**User experience after this spec ships:** Open a Specialist node → see a lit `Brain` badge with strategy + counts → click it → land in the pre-populated Logic tab → optionally load one of 5 bundled examples → save → run the workflow → see the badge pulse during execution → expand the existing TraceInspector to see the reasoning chain.

## Resolved caveats (verified 2026-05-24)

| Caveat | Verdict | Evidence |
|--------|---------|----------|
| All 5 reasoning strategies compile in `@logic-md/core@1.5.0` | ✅ Pass | Runtime spike using middleware's `__synthetic__` synthesis pattern. Every strategy produces a non-empty `systemPromptSegment` (140-167 chars). |
| `node:trace` SSE events visible in current UI | ✅ Already exists | `TraceInspector` (`src/components/canvas/trace-inspector.tsx`) mounted in `execution-card.tsx:253`. No new trace UI needed. |
| Playwright infra exists | ❌ Use Vitest instead | `playwright-core` in deps for connector-executor browser automation, not tests. No `playwright.config.*`, no `.spec.ts`, no `test:e2e` script. Vitest is the only runner. |

## Scope (in)

### Surface 1 — `LogicBadge` on `specialist-node.tsx`

A 4-state visual indicator next to the existing `nS` custom-skill badge.

**States:**
- `none` — dim, gray. Tooltip: "No logic configured". Aria-label same.
- `enabled` — lit, accent OKLCH dark-theme color. Tooltip: `{strategy} · {N} contracts · {M} gates`. Click jumps to Logic tab.
- `running` — animated pulse during execution. Tooltip: "Logic active". Derived from `node:trace` SSE events on the active runId via existing `use-execution-stream.ts`.
- `failed` — warning color, sticky until next run. Tooltip: `Last run: gate '{name}' failed`. Derived from the latest `node:trace` event's `gateResult.passed === false`.

**Accessibility:**
- `role="button"`, `tabindex="0"`, focus ring matches existing canvas focusables.
- Enter/Space activates click handler. Esc closes any tooltip.
- `aria-label` reflects current state.
- `aria-live="polite"` for state transitions (`enabled → running → enabled` or `enabled → running → failed`).
- WCAG AA contrast verified against OKLCH dark theme tokens.

**Click handler:** Opens `AdvancedSettingsDialog` with new `defaultTab="logic"` prop, scrolls Logic tab into view.

### Surface 2 — `LoadExampleDropdown` in Logic tab

A searchable combobox at the top of the Logic tab editor.

**Bundled examples (5, one per reasoning strategy):**

| File | Strategy | Description | Has contracts | Has gates |
|------|----------|-------------|---------------|-----------|
| `classifier.logic.md` | `cot` | Classify input into one of N user-defined categories with confidence score | output | confidence-threshold |
| `code-review.logic.md` | `react` | Iteratively review code, request more context, produce findings list | output | has-findings |
| `tree-of-thoughts-planner.logic.md` | `tot` | Explore multiple plan branches, score, select best | output | branch-quality |
| `dependency-graph-resolver.logic.md` | `got` | Build and resolve a dependency graph from inputs | input + output | cycles-detected |
| `summarizer-with-retry.logic.md` | `plan-execute` | Plan summary structure, execute, validate length, retry on failure | output | length-bounded |

**Behavior:**
- Search/filter by strategy or tag.
- Selecting an example renders a preview pane showing the YAML source + parsed structure summary (strategy, N contracts, M gates).
- If current `logicConfig` is non-null, an inline diff surfaces: "Will replace strategy: `react → cot`; drop 2 contracts; add 1 gate." User confirms or cancels.
- On apply: writes to `nodeData.logicConfig` via existing editor setter, emits `logic.example.loaded` telemetry, shows non-blocking toast: "Loaded: Classifier (cot, 1 contract)".
- No undo (cut from earlier draft — `cmd+z` semantics not standard in canvas; conflict confirmation handles the destructive-action need).

### Surface 3 — TraceInspector deep-link (existing component, no new code in scope)

The badge's `failed` state already implies a failure exists. The existing `TraceInspector` already renders the reasoning trace. The only new behavior is: when the badge is clicked AND there's a recent execution AND a TraceInspector is collapsed for that run, optionally expand it (one prop pass-through on `ExecutionCard`).

If wiring this deep-link adds non-trivial code, it's cut to follow-up. The badge itself remains useful.

## Scope (out — explicit cut list, do not creep)

- Plugin-level `logic:` manifest discovery → Phase 2.
- Workflow-level `canvas.logicConfig` wiring → comments still say "future phase"; leave them.
- Building any new trace viewer → `TraceInspector` exists.
- Editing bundled examples in-place → load is one-way into node-level `logicConfig`.
- Example marketplace, remote fetch, or third-party submission → out, local-only.
- New `@logic-md/core` features → use what 1.5.0 ships.
- Adding any new dependency → reuse existing primitives.
- Touching `logic-middleware.ts`, `contract-validator.ts`, `quality-gate-runner.ts`, `agent-runner.ts`, `execution.worker.ts`, `inline-executor.ts` → pure UX layer, zero execution-engine changes.

## Architecture

### Folder structure

```
src/lib/logic/
  examples/
    classifier.logic.md
    code-review.logic.md
    tree-of-thoughts-planner.logic.md
    dependency-graph-resolver.logic.md
    summarizer-with-retry.logic.md
    registry.ts            # typed registry: { id, name, description, strategy, complexity, tags, version, source: 'core' | `plugin:${string}` }
    index.ts               # barrel; exports loadExample(id) with dynamic import
  preview.ts               # diff a candidate LogicSpec against current
  telemetry.ts             # structured event emitters matching kb.retrieve shape
  selectors.ts             # memoized derived state (hasLogic, contractCount, gateCount, strategy)

src/components/logic/
  logic-badge.tsx          # 4-state badge with a11y, mounted in specialist-node
  load-example-dropdown.tsx
  example-preview.tsx      # read-only YAML viewer (no eval)
  use-logic-config.ts      # memoized hook reading nodeData.logicConfig
  use-logic-execution-state.ts  # subscribes to node:trace SSE for badge running/failed
```

### Files touched (additive)

- `src/components/canvas/nodes/specialist-node.tsx` — mount `LogicBadge` next to `nS` custom-skill badge. ~15 LoC.
- `src/components/canvas/nodes/advanced-settings-dialog.tsx` — accept `defaultTab?: 'general' | 'logic' | ...` prop, scroll selected tab into view on open. ~10 LoC.
- `src/components/canvas/nodes/logic-editor/logic-tab.tsx` — mount `LoadExampleDropdown` at the top of the existing editor. ~15 LoC.
- `src/components/canvas/execution-card.tsx` — optional `defaultExpandedTrace?: boolean` prop pass-through (if scope 3 lands). ~5 LoC.

### Data flow

```
.logic.md file (build-time validated)
  → dynamic import on dropdown open (no main-bundle cost)
  → parse() from @logic-md/core
  → preview.ts diff against current logicConfig
  → user confirms (if conflict)
  → existing nodeData.logicConfig setter
  → existing logic-middleware pipeline (UNCHANGED)
  → existing node:trace SSE events
  → useLogicExecutionState hook re-renders badge state
  → existing TraceInspector renders reasoning chain
```

Zero changes to execution code. Zero new dependencies. Zero schema changes.

## Testing posture

| Layer | Coverage | Tool |
|-------|----------|------|
| Unit — examples | Every bundled `.logic.md` `parse()`s and `compileStep()`s without error. Snapshot the compiled `systemPromptSegment` so future `@logic-md/core` upgrades surface diff. | Vitest |
| Unit — selectors | `hasLogic`, `contractCount`, `gateCount`, `strategy` derived correctly for null / minimal / fully-populated `logicConfig` | Vitest |
| Unit — `preview.diff` | All 4 diff cases: identical, strategy-only-change, structural, null → populated | Vitest |
| Unit — badge render | All 4 states render with correct a11y labels + colors. Keyboard activation triggers click handler | Vitest + Testing Library |
| Unit — telemetry emitters | Event payloads match `kb.retrieve` JSON-line shape; nodeId/userId always present | Vitest |
| Integration | `LogicTab` + `LoadExampleDropdown` flow: search → preview → confirm → setter called → toast emitted | Vitest |
| Integration | Badge state transitions on simulated `node:trace` SSE events: `enabled → running → enabled` and `enabled → running → failed` | Vitest |
| Accessibility | `axe-core` scan on Logic tab is clean. Manual keyboard-only walkthrough documented in `docs/logic.md` troubleshooting section | axe-core + manual |

**No Playwright** — repo has no E2E infra; Vitest integration tests cover the critical paths.

## Telemetry

Structured logs matching the existing `kb.retrieve` JSON-line shape (`src/lib/knowledge-base/retriever.ts`).

```ts
{ event: "logic.example.loaded", ts, userId, nodeId, exampleId, strategy, hadPriorConfig: boolean }
{ event: "logic.badge.clicked", ts, userId, nodeId, state: 'none' | 'enabled' | 'running' | 'failed' }
{ event: "logic.tab.opened", ts, userId, nodeId, source: 'badge' | 'dialog' | 'deeplink' }
{ event: "logic.config.cleared", ts, userId, nodeId, priorStrategy: string }
{ event: "logic.example.parse_error", ts, userId, exampleId, error }  // defense-in-depth; build-time test prevents this
```

Counters via existing analytics layer — writing-plans verifies whether PostHog/Vercel Analytics is wired (memory references PostHog MCP; confirm in code).

## Error handling

- `parse()` failures on bundled examples → caught, logged as `logic.example.parse_error`, surfaced as non-blocking toast. Build-time unit test prevents this in practice; runtime guard is defense-in-depth.
- `compileStep()` failures → wrap error with example metadata so logs are reproducible.
- Badge `failed` state hydrates from the last `node:trace` event's `gateResult.passed === false` — no new state store, derived only. Failed state is session-local (no persisted "last failed" across reloads); acceptable trade-off vs adding storage.

## Documentation

- **`docs/logic.md`** (new) — full operator guide. Sections: What is LogicMD? · Reasoning strategies (all 5 with the 5 bundled examples as worked illustrations) · Contracts (input/output) · Quality gates (with on_fail actions) · Walkthrough screenshots of badge + dropdown + TraceInspector · Troubleshooting (what to do when a gate fails repeatedly, when scaffold doesn't seem to take effect).
- **`README.md`** — add a "Logic-aware specialists" section pointing at `docs/logic.md`. Currently README never mentions LogicMD; this lands it on the product map.
- **JSDoc with `@example`** on: `loadExample`, `preview.diff`, `LogicBadge`, `LoadExampleDropdown`, `useLogicConfig`, `useLogicExecutionState`.
- **Inline comment in `logic-middleware.ts`** cross-referencing `src/lib/logic/examples/` so future maintainers find the canonical scaffolds.

## Extensibility

- Adding a new example = `add .logic.md file + add one registry entry`. Zero UI changes.
- Registry signature designed for Phase 2 plugin-author contributions: `registerLogicExample({ source: 'core' | `plugin:${id}` })`. UI groups by source. Core ships now; plugin-author surface is natural Phase 2.
- Strategies enum derived from `@logic-md/core` types — new strategies surface automatically in dropdown filter.

## Security

- Bundled examples read-only at runtime, imported via statically-analyzable dynamic `import()` so the bundler verifies the set.
- Preview pane renders YAML as text (no `dangerouslySetInnerHTML`, no eval).
- Telemetry payloads contain no PII beyond existing `userId` and UUID `nodeId`.
- All 5 bundled examples are pure declarative `LogicSpec` — no executable code paths, no shell strings, no fetch URLs.

## Performance

- Examples loaded via dynamic `import()` on dropdown open — zero impact on main bundle, zero impact on canvas load.
- Badge subscribes only to its own `nodeData.logicConfig` slice via Zustand selector — no canvas-wide re-renders.
- `compileStep()` result memoized per `logicConfig` reference (already cached in middleware; selectors read the same cache key).

## Scope estimate

~5-7 working days at production-grade rigor, organized as a commit train in 1 PR:

1. Examples folder + registry + per-example `parse()` + `compileStep()` snapshot tests
2. `selectors.ts` + `preview.ts` + `telemetry.ts` + their unit tests
3. `LogicBadge` component + a11y + 4-state render tests + axe scan
4. `LoadExampleDropdown` + `ExamplePreview` + diff + confirm + toast + tests
5. Integration: mount badge in `specialist-node`, `defaultTab` prop in `advanced-settings-dialog`, mount dropdown in `logic-tab`
6. Telemetry wiring (verify analytics surface exists; route to it; integration test)
7. Optional Surface 3 deep-link if non-trivial; cut to follow-up otherwise
8. `docs/logic.md` + README + JSDoc + inline middleware cross-reference

## Open decision for `writing-plans`

Surface 3 (TraceInspector deep-link from badge) is currently scoped as "if trivial, ship; else cut to follow-up." Writing-plans investigates `ExecutionCard`'s prop API and decides. If cut, no impact on the rest of the spec; badge + dropdown still ship.
