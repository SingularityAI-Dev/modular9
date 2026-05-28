---
status: approved-for-planning
approval_note: User approved Approach C with three-phase shape on 2026-05-28. Fresh session should proceed directly to writing-plans without re-running brainstorming.
date: 2026-05-28
topic: covenant-logic-stack
workflow: superpowers
upstream_design: brainstorming conversation 2026-05-28 (this session)
next: superpowers:writing-plans
intel_sources:
  - jcodemunch index of modular9, logic-md, covenant-md
  - parallel Explore agents on all three repos
related_memories:
  - feedback_no_quick_smallest.md
  - feedback_push_back_harder.md
  - feedback_gsd_soft_deprecated.md
  - project_logic_md_core_at_parity.md
  - project_settings_dialog_save_model.md
  - project_logic_examples_pre_parse.md
  - project_zustand_reset_spread_initial.md
---

# Covenant + Logic Stack Integration — Design

## Problem

Modular9 ships a 162-plugin filesystem registry validated by an in-house Zod schema. Each plugin carries an informal contract: a `plugin.json` manifest, a `skills/*/SKILL.md` body, optional `commands/*.md`, optional `LOGIC.md`. There is no enforceable design contract that callers, agents, or sibling plugins can depend on. When a plugin's interface drifts, callers find out at runtime. When an agent invokes a plugin outside its declared surface, nothing catches it. When two plugins depend on each other, nothing validates that the contract between them holds.

LogicMD addressed half of the problem: it formalises *flow* between reasoning steps (DAG, gates, verification, parallelism). The other half — the boundary contract per skill (operations, typed I/O, invariants, fixtures, dependencies) — is the gap COVENANT.md was built to close. The two are designed as siblings by the same author and ship as complementary primitives.

This spec defines how Modular9 integrates COVENANT.md as a first-class layer beside LogicMD, in three phases that compound: a federation foundation that gates every plugin in CI, a Specialist-node surface that mirrors the LogicMD visibility pattern, and a canvas DependencyGraph view that renders the inter-skill topology that `graphSkills` exposes.

It also tracks the orthogonal upgrade of `@logic-md/core` from `^1.5.0` to whatever release lands the audit + perf series (forecast: `1.6.0`), as a separate phase gated on upstream cutting that release.

## Goals

1. Every Modular9 plugin publishes a validatable, versioned design contract beside its `plugin.json` and `SKILL.md`, and CI enforces that contract on every PR.
2. Operators can see contract state on every Specialist node in the canvas (4-state badge: `none`, `valid`, `drifted`, `failing-fixtures`), and a drift banner appears the moment a loaded plugin's covenant diverges from the saved baseline.
3. The canvas exposes a Dependencies view that renders skill-to-skill edges sourced from `dependencies.skills[].covenant`, flags cycles, and surfaces cross-skill contract mismatches (downstream `contracts.inputs` vs upstream `contracts.outputs`).
4. The integration is production-complete in each phase: full a11y, telemetry, tests, docs, runbook, extensibility, and rollback path. No phase ships with a "we'll fix it later" defect class.
5. The logic-md upgrade lands cleanly when upstream cuts 1.6.0, without entangling the covenant work.

## Non-goals

1. Replacing `plugin.json`. Plugin.json is Modular9's runtime loader contract; covenant is the public design contract. They are complementary, not competing.
2. Migrating the 162 existing plugins to a new manifest format. The covenant is additive (optional path field on the manifest).
3. Authoring a Python-side covenant validator runtime in Modular9. The Python SDK exists in covenant-md but Modular9 has no Python surface to consume it from.
4. Re-implementing `diffCovenants`, `graphSkills`, `lintCovenant`, or the validator. These ship in `@covenant-md/core@1.0.0` and are consumed as-is.
5. Pulling logic-md's executor or LangGraph adapter into Modular9. We continue to consume parser, validator, and compiler at design time only. The audit series PRs that affect the executor (#84, #85, #86) are inert for us.
6. Forcing every plugin to publish a covenant in Phase 1. Phase 1 makes it optional and advisory; Phase 2 makes it required-by-policy after operator feedback informs authoring patterns.

## Stakeholders and reviewers

- **Author / approver:** Rainier (Geez)
- **Implementation owner:** Claude (Opus 4.7, this session continuation)
- **Upstream maintainers:** SingularityAI-Dev for both `logic-md` and `covenant-md` (single-author at present)

## Verified intel

| Claim | Verdict | Evidence |
|---|---|---|
| `@covenant-md/core@1.0.0`, `@covenant-md/cli@1.0.0`, `@covenant-md/mcp@1.0.0` published to npm | Pass | `npm view` confirmed by parallel Explore agent on covenant-md repo |
| `@covenant-md/core` exports `validateCovenant`, `CovenantTestRunner`, `createSkillRunner`, `lintCovenant`, `diffCovenants`, `graphSkills` | Pass | `packages/core/src/index.js` enumerated by Explore agent |
| `diffCovenants` classifies changes as `breaking` / `additive` / `cosmetic` with strict-mode semver exit codes | Pass | `packages/core/src/diff.js` |
| `graphSkills` produces DOT and JSON output with cycle detection | Pass | `packages/core/src/graph.js` |
| `lintCovenant` produces five design heuristics with id/level/message structure | Pass | Same |
| Modular9 plugin manifest already supports optional `logic: string` and load-time `logicSpec: any` populated via `@logic-md/core.parse` | Pass | `src/types/plugin.ts:84-108`, `src/lib/plugins/registry.ts:3` |
| Canvas store carries `lastGateFailures: Map<string, string>` with `recordGateFailure`/`clearGateFailure`/`clearLastGateFailures` actions | Pass | `src/lib/canvas/store.ts:45-48, 129-142` |
| Canvas-shell wires gate failures into store on every trace update | Pass | `src/components/canvas/canvas-shell.tsx:546-578` |
| Build-time pre-parse pattern in place via `scripts/build-logic-examples.ts` → `src/lib/logic/examples/specs.generated.ts` | Pass | Script exists; `LoadExampleDropdown` consumes it |
| Telemetry pipeline emits JSON-line events with userId via `UserIdContext` | Pass | `src/lib/logic/telemetry.ts`, `src/lib/canvas/user-id-context.tsx` |
| Settings dialog Save-button persist model has explicit logicConfig auto-commit exception | Pass | `src/components/canvas/nodes/advanced-settings-dialog.tsx:1338-1343` and `project_settings_dialog_save_model.md` |
| logic-md npm publishes are 1.4.0 and 1.5.0 only; audit + perf series on main not released | Pass | `npm view @logic-md/core versions` returned `["1.4.0", "1.5.0"]` |
| logic-md 1.6.0 (when cut) will add `CompiledStep.executionPlan: ExecutionPlan \| null` and `CompiledStep.verification: CompiledVerification \| null`; modular9 does not read either field today | Pass | `git log -p` review of PRs #71, #74, #82 by Explore agent |

## Architecture overview

Three layers, each shipping in its own phase. The layers are independent in implementation: Phase 2 does not need Phase 3, Phase 3 does not backfill Phase 2 gaps.

```
+------------------------------------------------------------+
|  Phase 3: Canvas DependencyGraph view                      |
|  - React Flow renderer sourced from graphSkills JSON       |
|  - Cycle detection visualisation                           |
|  - Cross-skill contract type-flow validator                |
|  - Drill-down side panel                                   |
+------------------------------------------------------------+
                          consumes
+------------------------------------------------------------+
|  Phase 2: Specialist node surface                          |
|  - CovenantBadge (4 states, axe-clean)                     |
|  - CovenantTab (5 sub-tabs + Raw YAML)                     |
|  - lastContractDrifts store slice + canvas-shell wiring    |
|  - Drift banner reuses LogicMD diff-banner pattern         |
|  - Build-time pre-parsed example library                   |
+------------------------------------------------------------+
                          consumes
+------------------------------------------------------------+
|  Phase 1: Federation foundation                            |
|  - COVENANT.md beside every plugin                         |
|  - CI gate: covenant validate + lint + test                |
|  - Pre-commit hook                                         |
|  - Author docs + scaffold via covenant generate            |
|  - Governance ADR                                          |
+------------------------------------------------------------+
                          consumes
+------------------------------------------------------------+
|  Foundation: @covenant-md/core@1.0.0 (npm dep)             |
+------------------------------------------------------------+
```

A parallel, separate effort tracks the `@logic-md/core` upgrade from `^1.5.0` to whatever release ships the audit + perf series. It is filed as a tracked backlog item, not embedded in this spec's phase numbering.

---

## Phase 1 — Federation foundation

### Scope

Every Modular9 plugin under `src/plugins/` publishes a COVENANT.md beside its `plugin.json`. CI runs `covenant validate` on every PR and fails on any covenant that parses but does not match the canonical spec. CI runs `covenant lint` on every PR and surfaces findings as PR annotations (advisory, not blocking, in this phase). CI runs `covenant test` on every plugin that declares `quality.fixtures` and fails on any fixture that does not pass.

The runtime canvas is untouched in Phase 1. Operators see no UX shift. The win is governance: the contract is now declared, parseable, versioned, and gated.

### Deliverables

1. **Dependency**: pin `@covenant-md/core@^1.0.0` and `@covenant-md/cli@^1.0.0` in `package.json` `devDependencies`. Lockfile updated.
2. **COVENANT.md authoring**: write one COVENANT.md per plugin in `src/plugins/<plugin-id>/COVENANT.md`. Required fields: `covenant_version: "1.0"`, `name: <plugin-id>`. Recommended for every plugin: `version`, `stability`, `domain.purpose`, `interface.surface`. Recommended for plugins that have typed I/O (templates, connectors, knowledge-base): `contracts.inputs`, `contracts.outputs`, `quality.fixtures`.
3. **CI gate**: new GitHub Action `.github/workflows/covenant.yml` runs three steps on every PR:
   - `covenant validate src/plugins/*/COVENANT.md` (any failure → fail PR).
   - `covenant lint src/plugins/*` (findings posted as PR annotations; in Phase 1 advisory; tracked toward Phase 2 hard gate).
   - `covenant test src/plugins/*` (any plugin with `quality.fixtures` must pass; failures fail the PR).
4. **Pre-commit hook**: extend the existing pre-commit pipeline (Husky or equivalent) to run `covenant validate` on staged `COVENANT.md` paths. Sub-second feedback during local commit.
5. **Scaffold**: extend the plugin-author workflow so new plugins get a COVENANT.md skeleton. Two paths: (a) `pnpm covenant:generate` script wraps `covenant generate`; (b) `docs/covenant.md` author guide documents the manual path with copy-paste templates per plugin category.
6. **Governance ADR**: `docs/adr/0001-covenant-md-adoption.md` records the decision, the alternatives considered (re-implement vs adopt covenant-md vs status-quo), the upstream version pinned, and the migration path.
7. **README pointer**: add a "Plugin contracts" section to the root README linking to `docs/covenant.md` and the ADR.
8. **CHANGELOG entry**: record the Phase 1 ship in `CHANGELOG.md`.

### Schema additions

Plugin manifest gains one optional field:

```typescript
// src/types/plugin.ts
covenant: z.string().optional(), // relative path to COVENANT.md, defaults to ./COVENANT.md when omitted
```

No `covenantSpec` field is populated at runtime in Phase 1; that is a Phase 2 addition. Phase 1 is CI-only.

### Test strategy

- Unit: zod schema test for the new `covenant` field (optional, string when present).
- Integration: a fixture plugin with a known-bad COVENANT.md (malformed YAML, missing `covenant_version`) confirms `covenant validate` fails and the CI step exits non-zero.
- Integration: a fixture plugin with `quality.fixtures` confirms `covenant test` exits zero and the runner picks the simulator strategy by default.
- Integration: snapshot test of the CI workflow output for the canonical happy path and at least three failure modes.
- Coverage gate: any new TypeScript code (limited to the schema delta and the `pnpm covenant:generate` wrapper) maintains the existing 80%+ line coverage threshold.

### Telemetry

None in Phase 1 (no UI). CI metrics surface in GitHub Actions; no new client-side telemetry events.

### Accessibility

None in Phase 1 (no UI).

### Acceptance criteria

A1. `pnpm covenant:validate` runs locally and validates every COVENANT.md in `src/plugins/*/` with exit 0.
A2. The new `.github/workflows/covenant.yml` runs on every PR. A demo PR that introduces an invalid COVENANT.md fails the workflow; a PR that fixes it passes.
A3. A demo PR that introduces a plugin with `quality.fixtures` that fail confirms the CI test step fails the PR.
A4. 100% of plugins under `src/plugins/` have a COVENANT.md with at least the two required fields and a non-empty `domain.purpose`.
A5. The pre-commit hook rejects a malformed COVENANT.md locally before commit.
A6. `docs/covenant.md` is published and the README links to it. `docs/adr/0001-covenant-md-adoption.md` is committed.
A7. `CHANGELOG.md` records the Phase 1 ship with date and commit range.
A8. `pnpm build` is green; `pnpm test` is green; `pnpm lint` produces no new errors versus the Phase 1 baseline.

### Verification

Per `feedback_verify_before_pass.md`, do not declare Phase 1 PASS on green CI alone. Verify in the live repo:

- `gh workflow run covenant.yml` against a clean main branch → all 162 plugins pass.
- Open a PR that mutates `src/plugins/code-review/COVENANT.md` to remove `name:` → workflow fails with a parse error.
- Open a PR with a deliberately broken fixture → `covenant test` step fails.
- `pnpm covenant:validate` and pre-commit hook reproduced on local dev machine.

### Risks and mitigations

| Risk | Mitigation |
|---|---|
| Authoring 162 covenants is a large up-front cost | Parallelise via plugin-category templates. Most plugins in the same category share `domain.depth`, surface shape, and dependency declarations. Phase 1 publishes minimal-but-valid covenants; richer covenants accrete in Phase 2 once operator feedback informs what fields matter. |
| `covenant-md` is v1.0.0 with three days of public history | Pin the exact major. Subscribe to upstream releases. Do not chase `main`. Phase 1's CI dependency is `@covenant-md/cli`, easy to pin; runtime exposure arrives in Phase 2 and gets its own pinning policy then. |
| Lint findings on existing plugins might be noisy | Phase 1 keeps lint advisory (annotations only). Phase 2 gates on lint after we have data on which findings are actionable. |
| Plugin authors who skip the scaffold land malformed YAML | Pre-commit hook catches it locally; CI gate catches it on PR. Two layers of defense before merge. |

---

## Phase 2 — Specialist node surface

### Scope

The canvas surfaces covenant state on every Specialist node and lets operators view, edit, and apply COVENANT.md content directly from the Advanced Settings dialog. The drift banner pattern from LogicMD is reused, sourced from `diffCovenants`. The visibility surface mirrors the LogicMD visibility surface shipped 2026-05-24, including its 47-test acceptance bar.

### Deliverables

1. **Plugin manifest load**: extend `src/lib/plugins/registry.ts` to read each plugin's COVENANT.md at load time via `validateCovenant` and attach the parsed YAML frontmatter as `manifest.covenantSpec`. Mirror the existing `logicSpec` pattern.
2. **Specialist node data**: add `covenantConfig?: CovenantSpec` to `SpecialistNodeData` in `src/types/canvas.ts`. Add `covenantConfig` to the `INITIAL_STATE` spread in `canvasStore.reset()` per `project_zustand_reset_spread_initial.md`.
3. **CovenantBadge component** at `src/components/covenant/covenant-badge.tsx`:
   - 4 states: `none` (no covenant), `valid` (covenant parses + fixtures pass), `drifted` (covenant differs from saved baseline), `failing-fixtures` (covenant valid but `covenant test` reports failure).
   - Renders strategy-equivalent summary: operation count, contract count, stability ribbon.
   - Click opens the Advanced Settings dialog at the Covenant tab (mirror LogicBadge → LogicTab).
   - Full a11y: aria-label per state, focus ring matching shadcn/ui pattern, keyboard activation, no contrast violations under axe-core.
4. **CovenantTab component** at `src/components/canvas/nodes/covenant-editor/covenant-tab.tsx` with five sub-tabs plus Raw YAML:
   - **Domain**: purpose, depth (deep/shallow), ubiquitous_language editor.
   - **Interface**: entry_point, surface (table editor of operations: name, description, accepts, returns), breaking_changes (rule list).
   - **Dependencies**: three tables — skills, mcp_servers, packages — plus environment list.
   - **Contracts**: inputs and outputs (typed table editor), invariants list.
   - **Quality**: fixtures table editor (id, name, operation, input JSON, expect JSON, depends_on), gates list.
   - **Raw YAML**: monaco editor with validateCovenant on blur, error annotations inline.
5. **Drift banner**: when the loaded plugin's covenant differs from the node's saved `covenantConfig`, render a banner that calls `diffCovenants(saved, loaded)` and displays the sections (breaking / additive / cosmetic) with action buttons: "Apply", "Diff details", "Dismiss". Mirror the LogicMD diff banner pattern exactly.
6. **Store slice**: add to `src/lib/canvas/store.ts`:
   ```typescript
   lastContractDrifts: Map<string, ContractDriftReason>
   recordContractDrift(nodeId, reason): void
   clearContractDrift(nodeId): void
   clearLastContractDrifts(): void
   ```
   where `ContractDriftReason = "breaking" | "additive" | "fixture-failure" | "schema-invalid"`. `reset()` spreads `INITIAL_STATE` (not hand-listed) to capture this slice automatically.
7. **Canvas-shell wiring**: extend the trace-update effect (currently at `src/components/canvas/canvas-shell.tsx:546-578` for `lastGateFailures`) to also record contract drifts when a covenant fixture fails during execution. New events from `agent-runner.ts` propagate through the existing SSE pipeline.
8. **Save-button persist exception**: the Covenant tab follows the same auto-commit model as the Logic tab per `project_settings_dialog_save_model.md`. `onCovenantConfigChange` calls both local-state setter and `useCanvasStore.getState().updateNodeData(nodeId, { covenantConfig: cfg })` so the badge reflects the loaded covenant immediately and close-without-Save preserves drift state.
9. **Build-time pre-parsed example library** at `scripts/build-covenant-examples.ts` → `src/lib/covenant/examples/covenants.generated.ts`. Ship five bundled exemplars covering the major plugin categories (knowledge-work, integrations, content, data, code-quality). `LoadCovenantExampleDropdown` and `CovenantExamplePreview` components mirror the LogicMD `LoadExampleDropdown` and `ExamplePreview`.
10. **Telemetry events** added to `src/lib/covenant/telemetry.ts`:
    - `covenant_badge_clicked` (state)
    - `covenant_tab_opened` (source: badge | dialog | deeplink)
    - `covenant_config_cleared` (priorStability)
    - `covenant_example_loaded` (exampleId, hadPriorConfig)
    - `covenant_example_parse_error` (exampleId, error)
    - `covenant_drift_applied` (driftClass, breakingCount, additiveCount, cosmeticCount)
    - `covenant_drift_dismissed` (driftClass, breakingCount)
    - `covenant_fixture_run` (operation, result, durationMs)
   All events JSON-line, threaded with userId via `UserIdContext`.
11. **Documentation**: extend `docs/covenant.md` with the operator-facing walkthrough (badge → tab → save → drift). Capture screenshots for each of the four badge states, the Domain/Interface/Dependencies/Contracts/Quality sub-tabs, and the drift banner.
12. **Migration of advisory CI to enforcing**: lint findings become PR-blocking in Phase 2 (the advisory window of Phase 1 ends).

### Schema additions

```typescript
// src/types/canvas.ts (additions only)
covenantConfig?: CovenantSpec; // parsed YAML frontmatter

// src/types/plugin.ts (additions only)
covenant: z.string().optional(),
covenantSpec: z.any().optional(), // populated at load by validateCovenant
```

`CovenantSpec` is imported from `@covenant-md/core` (or its TypeScript declarations). Modular9 does not redeclare it.

### Test strategy

Target: ≥47 new tests, matching the LogicMD visibility-surface acceptance bar.

- Component tests for `CovenantBadge` (one per state, plus axe-core a11y, plus keyboard activation): ≥10 tests.
- Component tests for `CovenantTab` and each sub-tab (Domain, Interface, Dependencies, Contracts, Quality, Raw YAML): ≥15 tests.
- Store-slice tests (`recordContractDrift`, `clearContractDrift`, `clearLastContractDrifts`, `reset()` zeroes the slice): ≥4 tests.
- Canvas-shell wiring tests (trace event → store mutation): ≥3 tests.
- Drift banner tests (breaking, additive, cosmetic, none): ≥4 tests.
- Telemetry pipeline tests (every event emits with the right shape and userId): ≥8 tests.
- Build-script test: `scripts/build-covenant-examples.ts` produces `covenants.generated.ts` deterministically: ≥1 test.
- Registry integration test: a plugin with a malformed COVENANT.md fails to load with a clear error; a plugin without a COVENANT.md loads with `covenantSpec: undefined`: ≥2 tests.
- E2E smoke (Vitest, not Playwright per `2026-05-24-logicmd-visibility-surface-design.md` precedent): badge transitions through all four states when a fixture is triggered. ≥1 test.

Browser smoke matrix (manual UAT before declaring PASS):
- Badge dim by default on a node with no covenant.
- Badge lit + summary populated after loading an example covenant.
- Diff banner appears on covenant edit without save.
- Diff banner persists across close/reopen of the Advanced Settings dialog.
- Badge click reopens dialog scrolled to Covenant tab.
- Badge transitions to `running` during execution that triggers a fixture run, then to `valid` or `failing-fixtures` on completion.

### Accessibility

- `CovenantBadge`: aria-label per state, role=button when interactive, tab-index 0, Enter and Space activate, focus ring matches shadcn/ui token, contrast ratio ≥4.5:1 in light mode and ≥3:1 in dark for non-text elements.
- `CovenantTab` and sub-tabs: keyboard navigable, tab indices follow visual order, error annotations announced via aria-live polite.
- Drift banner: aria-live polite when drift is detected; action buttons have descriptive labels not just icons.
- Run axe-core in the test pipeline; fail on any violation.

### Telemetry SLO

All eight events emit within 16ms of trigger. Telemetry pipeline never blocks the UI thread. Events buffer to a sessionStorage queue if the user is offline (same pattern as LogicMD).

### Acceptance criteria

A1. Plugin manifest accepts optional `covenant: string`; registry loads and parses it; `manifest.covenantSpec` is populated for plugins that ship a COVENANT.md.
A2. `CovenantBadge` renders on every Specialist node and transitions correctly through all four states in unit tests and browser smoke.
A3. `CovenantTab` opens with five sub-tabs plus Raw YAML; each sub-tab edits the corresponding section and the change persists to `covenantConfig` via the auto-commit pattern.
A4. Drift banner appears whenever `covenantConfig` differs from the loaded plugin's `manifest.covenantSpec`; Apply, Diff details, and Dismiss buttons function.
A5. Canvas store carries `lastContractDrifts` slice with all four reasons; `reset()` zeroes it via the `INITIAL_STATE` spread.
A6. Build-time pre-parsed example library ships five exemplars covering the major plugin categories; `LoadCovenantExampleDropdown` loads any of the five with no `node:fs` in the client bundle.
A7. All eight telemetry events fire with correct shape; UserIdContext threads the real userId end-to-end.
A8. axe-core reports zero violations across the new surface; full keyboard navigation works.
A9. ≥47 new tests pass; `pnpm test`, `pnpm lint`, `pnpm build` all green.
A10. Browser smoke matrix above passes on a deployed preview (not just unit tests).
A11. CI lint gate is now enforcing (was advisory in Phase 1).
A12. `docs/covenant.md` operator walkthrough is published with screenshots.

### Verification

Per `feedback_verify_before_pass.md`:
- curl the deployed preview URL with the Vercel automation bypass header. Confirm a workflow loads with covenant data threaded through.
- Manually walk the browser smoke matrix above on a deployed preview.
- Confirm the drift banner appears on an intentional covenant edit and disappears after Apply.

### Risks and mitigations

| Risk | Mitigation |
|---|---|
| Drift banner false positives if author intentionally diverges from upstream | Apply button writes the loaded covenant into the saved baseline; Dismiss button records dismissal in the node data so the banner does not reappear until upstream changes again. |
| Build-time pre-parse breaks if a covenant fixture has a runtime-only dependency | Same pattern as LogicMD: `scripts/build-covenant-examples.ts` parses the YAML frontmatter only, not the fixtures themselves. Fixtures execute at test time, not build time. |
| Stale `covenantConfig` after switching workflows | Resolved by the `reset()` spread of `INITIAL_STATE`. Hand-listing would regress per `project_zustand_reset_spread_initial.md`. |
| Server-only imports leak into the client bundle (LogicMD precedent) | Same pattern resolution: `scripts/build-covenant-examples.ts` writes a `.generated.ts` consumed by client code; no `node:fs` import anywhere downstream of the registry server boundary. `pnpm build` is the gate. |

---

## Phase 3 — Canvas DependencyGraph view

### Scope

The canvas gains a view mode toggle. The default view ("Workflow") is unchanged: React Flow renders nodes and edges representing the user-authored DAG. The new view ("Dependencies") renders skill-to-skill relationships sourced from `dependencies.skills[].covenant` declarations across every plugin under `src/plugins/`. Cycles flagged red. Cross-skill contract type-flow surfaced as inline diagnostics. Selecting a skill node opens a side panel rendering that skill's COVENANT.md in a read-only viewer.

### Deliverables

1. **View mode toggle**: add a `ViewMode = "workflow" | "dependencies"` toggle to `CanvasShell`. State persisted in the canvas store. Toggle UI lives in the existing canvas chrome.
2. **Graph data source**: extend `scripts/build-covenant-examples.ts` (or add `scripts/build-covenant-graph.ts`) to call `graphSkills('src/plugins/', { format: 'json' })` at build time and emit `src/lib/covenant/generated/dependency-graph.generated.ts` as a typed export. Refreshes on `pnpm build`. Live refresh available via a `pnpm covenant:graph:refresh` script for plugin authors.
3. **DependencyGraph component** at `src/components/canvas/dependency-graph/dependency-graph.tsx`:
   - React Flow nodes for each skill (one node per plugin with a COVENANT.md).
   - Edges from `dependencies.skills[].covenant` resolved paths.
   - Cycle highlighting: cycles returned by `graphSkills` rendered with red edges and a "Cycle" badge on each node in the cycle.
   - Node click opens the side panel.
4. **Side panel** at `src/components/canvas/dependency-graph/skill-detail-panel.tsx`:
   - Renders COVENANT.md content read-only.
   - Shows: domain summary, interface surface, dependency list (clickable to navigate to that skill), contracts (collapsible), fixtures (with last test-run result if cached).
   - Direct link out to the plugin's source directory.
5. **Cross-skill contract type-flow validator**: a new build-time check `scripts/check-contract-type-flow.ts` walks the dependency graph and for every edge `A → B` (A depends on B), validates that the types A consumes from B's `contracts.outputs` match what A's `contracts.inputs` declare for that operation. Mismatches surface as inline diagnostics in the graph view (red exclamation badge on the consuming node) and as CI annotations on PRs.
6. **Telemetry events** added to `src/lib/covenant/telemetry.ts`:
   - `dependency_view_opened` (source: toggle | deep-link)
   - `dependency_node_selected` (pluginId)
   - `dependency_cycle_detected` (cycleLength, pluginIds)
   - `dependency_contract_mismatch_clicked` (from, to, operation)
7. **Performance budget**: graph renders 162 plugins in <250ms on a mid-range laptop (M1 baseline). React Flow virtualization tuned. Initial benchmark captured in the build script output.
8. **Documentation**: extend `docs/covenant.md` with the Dependencies view walkthrough. Screenshots of the canonical graph, an intentional cycle, and a contract-mismatch diagnostic.

### Schema additions

None to the existing types. The dependency graph view consumes existing covenant data via `dependencies.skills[].covenant` declarations.

### Test strategy

- Component tests for the toggle, the graph renderer (mocked dataset), the side panel, and the cycle visualisation: ≥10 tests.
- Build-script tests for `scripts/build-covenant-graph.ts` (deterministic JSON output across runs) and `scripts/check-contract-type-flow.ts` (correctly flags an injected mismatch): ≥4 tests.
- Snapshot test for the dependency graph rendered with the canonical 162-plugin dataset.
- Cycle injection test: a fixture plugin set with an A→B→C→A cycle produces the expected red highlighting.
- Performance test: graph render time <250ms p95 on the canonical dataset.

### Accessibility

- React Flow's default keyboard navigation extended with arrow-key node traversal.
- Side panel announces selected skill via aria-live.
- Cycle highlights use both colour (red) and shape (dashed outline) so colour-blind users can identify them without relying on hue alone.
- Tab order: toggle → graph → side panel → close.

### Acceptance criteria

A1. Toggle switches between Workflow and Dependencies views without losing canvas state.
A2. Dependency view renders all 162 plugins as nodes with correct edges.
A3. An injected cycle produces visible red highlighting and a "Cycle" badge.
A4. An injected contract mismatch produces a red exclamation badge on the consuming node.
A5. Side panel opens on node click and renders all five COVENANT.md sections read-only.
A6. All four new telemetry events fire correctly.
A7. p95 graph render time <250ms on the canonical dataset.
A8. axe-core reports zero violations.
A9. ≥14 new tests pass; `pnpm test`, `pnpm lint`, `pnpm build` all green.

### Verification

- curl the deployed preview, navigate to a workflow, toggle to Dependencies view, walk through the smoke matrix manually.
- Inject a cycle locally; confirm CI surfaces it; revert.
- Inject a contract mismatch locally; confirm both UI and CI surface it; revert.

### Risks and mitigations

| Risk | Mitigation |
|---|---|
| 162 nodes in React Flow with full layout becomes laggy | Virtualization, node-level memoisation, layout precomputed at build time and cached in `dependency-graph.generated.ts`. Performance budget enforced by a test. |
| `graphSkills` JSON output format changes in a future covenant-md release | Pin the dep major; lockfile-resolved version recorded. The graph build script tests the actual JSON shape, not a mocked one. |
| Cycle detection produces false positives during partial covenant migrations | Plugins without a COVENANT.md (Phase 1 grace period if it lingers) are rendered as ghost nodes with no edges. Cycles can only form among plugins that explicitly declare `dependencies.skills`. |

---

## Cross-cutting concerns

### Versioning policy

- Modular9 pins `@covenant-md/core` to `^1.0.0` (caret). Any 1.x patch lands automatically; minor updates require a deliberate dependency-bump PR with a new SUMMARY.md verification block.
- COVENANT.md `covenant_version` field tracks the spec version, not the implementation. We follow the spec major version (`1.0`); breaking spec changes get a dedicated migration phase.
- Modular9's own COVENANT.md authoring conventions are versioned in `docs/covenant.md` itself; conventions evolve via ADR amendments.

### Plugin author migration guide

`docs/covenant.md` carries the canonical guide. Sections:
1. Why covenants exist (the gap they fill).
2. Authoring a minimal COVENANT.md (required fields, copy-paste skeleton).
3. Recommended fields per plugin category (six skeletons covering all 14 categories).
4. Local validation workflow (`pnpm covenant:validate`, pre-commit hook).
5. Fixture authoring (when, why, how — including the simulator vs process runner strategies).
6. Dependency declaration (when to declare cross-skill dependencies; how the graph view consumes them).
7. Diff and the drift banner (what changes are breaking; how to use `covenant diff` locally).
8. Lint heuristics (the five rules; when to override and how).
9. Anti-patterns (deep modules with too many ops; experimental + stable=true mismatches; undeclared side effects).

### Compatibility with future logic-md 1.6.0

The logic-md upgrade is intentionally orthogonal. When upstream cuts 1.6.0:

1. Read the release notes; confirm `CompiledStep.executionPlan` and `CompiledStep.verification` are the only shape changes that affect our consumption.
2. Dedicated phase opens: update `@logic-md/core` from `^1.5.0` to `^1.6.0`; add structural tests for the two new fields (we may or may not consume them; structural assertion only).
3. If we choose to consume `executionPlan`, the Logic tab gains a "parallel execution" indicator; that is its own phase and out of scope here.
4. The audit-series executor changes (#84, #85, #86) remain inert: modular9 does not use logic-md's executor or LangGraph adapter.

This compatibility plan does not block Phase 1, 2, or 3 of the covenant work.

## Out of scope

1. A Modular9-specific COVENANT.md extension (custom fields beyond the spec). The spec is the spec; modular9 consumes it without forking.
2. A web playground for editing COVENANT.md outside the canvas. The Covenant tab inside the Advanced Settings dialog is the editor.
3. Marketplace / distribution. Plugins are filesystem-only in modular9; distribution is a separate epic if and when it opens.
4. Multi-tenant skill isolation. Single-tenant modular9 only.
5. Python SDK consumption. No Python surface in modular9.
6. Replacing `plugin.json`. Plugin.json is the runtime loader contract; covenant is the design contract. Both stay.

## Decision log

| Date | Decision | Rationale |
|---|---|---|
| 2026-05-28 | Approach C (all three phases), not A or B | The "stackable" thesis from Rainier is real: LogicMD describes flow, CovenantMD describes contract, DependencyGraph view shows topology. Phase 3 makes the stackability visible. Skipping Phase 3 would deliver value but miss the headline. |
| 2026-05-28 | Phased delivery, each phase production-complete | Per `feedback_no_quick_smallest.md`, no MVP framing. Each phase ships with full a11y, telemetry, tests, docs, runbook. Phases are independent in implementation, not iterative on the same surface. |
| 2026-05-28 | Defer logic-md upgrade as a separate tracked phase | Different upstream, different risk profile, different acceptance gate. Bundling dilutes both. Upstream has not even cut the release yet. |
| 2026-05-28 | Phase 1 lint is advisory, Phase 2 lint is enforcing | First wave of authoring will produce noisy lint findings. Advisory lets operators see them without blocking. Phase 2's hard gate is based on what authoring revealed. |
| 2026-05-28 | COVENANT.md is optional in Phase 1, required-by-policy in Phase 2 | Forcing 162 covenants on day one without operator feedback produces ceremonial covenants. Phase 1 makes it advisory; Phase 2 enforces after the authoring guide is battle-tested. |
| 2026-05-28 | Pin `@covenant-md/core` to `^1.0.0`, not `main` | Three days of public history. Caret major-pin is the conservative production stance. Audit upstream releases before any bump. |
| 2026-05-28 | No re-implementation of `diffCovenants`, `graphSkills`, `lintCovenant`, or `validateCovenant` | They exist, they are tested, they are versioned, they are the canonical reference implementation. Wrap, do not rebuild. |

## Open questions

None at spec-write time. All ten "stackable" integration touchpoints identified by the Explore agent (plugin manifest, registry, node data, store, dialog, agent runner, canvas shell, specialist node, telemetry, custom skills) are resolved across the three phases.

If new questions arise during planning, they should land back here as ADR amendments rather than re-running brainstorming.

## Appendices

### Appendix A — Canonical COVENANT.md skeleton for a Modular9 plugin

```yaml
---
covenant_version: "1.0"
name: <kebab-case-plugin-id>
version: 1.0.0
stability: stable           # stable | experimental | deprecated
domain:
  purpose: <one-line problem statement>
  depth: deep               # deep (≤3 ops) | shallow (≥2 ops, leaky internals OK)
  ubiquitous_language:
    inline:
      - term: <name>
        definition: <text>
interface:
  entry_point: ./SKILL.md
  surface:
    - name: <operation-name>
      description: <one-line>
      accepts: [<input-1>, <input-2>]
      returns: [<output-1>]
  breaking_changes:
    - rule: "removing an operation is a breaking change"
    - rule: "narrowing an input type is a breaking change"
dependencies:
  skills:
    - name: <peer-plugin-id>
      version: ^1.0.0
      covenant: ../<peer-plugin-id>/COVENANT.md
  mcp_servers:
    - name: <mcp-id>
      required: true
  packages:
    - name: <npm-pkg>
      version: ^x.y.z
      ecosystem: npm
contracts:
  inputs:
    <input-1>:
      type: string
      required: true
      description: <text>
  outputs:
    <output-1>:
      type: object
      description: <text>
  invariants:
    - rule: <invariant statement>
quality:
  fixtures:
    - id: minimal
      name: minimal happy path
      operation: <operation-name>
      input: { <input-1>: <value> }
      expect: { <output-1>: <expected-shape> }
  gates:
    - rule: <gate statement>
---

# Optional human prose body, rendered in the side panel and CovenantTab read-only viewer.
```

### Appendix B — File layout per phase

**Phase 1:**
```
src/plugins/<plugin>/COVENANT.md                                 # 162 files
docs/covenant.md                                                 # author guide
docs/adr/0001-covenant-md-adoption.md                            # ADR
.github/workflows/covenant.yml                                   # CI gate
package.json                                                     # +devDeps, +pnpm script
.husky/pre-commit                                                # +covenant validate step
CHANGELOG.md                                                     # +entry
```

**Phase 2:**
```
src/components/covenant/covenant-badge.tsx
src/components/covenant/use-covenant-config.ts
src/components/covenant/use-covenant-execution-state.ts
src/components/canvas/nodes/covenant-editor/covenant-tab.tsx
src/components/canvas/nodes/covenant-editor/domain-tab.tsx
src/components/canvas/nodes/covenant-editor/interface-tab.tsx
src/components/canvas/nodes/covenant-editor/dependencies-tab.tsx
src/components/canvas/nodes/covenant-editor/contracts-tab.tsx
src/components/canvas/nodes/covenant-editor/quality-tab.tsx
src/components/canvas/nodes/covenant-editor/raw-yaml-tab.tsx
src/components/covenant/load-covenant-example-dropdown.tsx
src/components/covenant/covenant-example-preview.tsx
src/components/covenant/drift-banner.tsx
src/lib/covenant/telemetry.ts
src/lib/covenant/examples/covenants.generated.ts                 # build output
scripts/build-covenant-examples.ts
src/lib/canvas/store.ts                                          # +lastContractDrifts slice
src/lib/plugins/registry.ts                                      # +covenant load
src/types/plugin.ts                                              # +covenant, +covenantSpec
src/types/canvas.ts                                              # +covenantConfig
src/__tests__/covenant/**                                        # ≥47 tests
docs/covenant.md                                                 # operator walkthrough + screenshots
```

**Phase 3:**
```
src/components/canvas/dependency-graph/dependency-graph.tsx
src/components/canvas/dependency-graph/skill-detail-panel.tsx
src/components/canvas/dependency-graph/cycle-highlighter.tsx
src/lib/covenant/generated/dependency-graph.generated.ts         # build output
scripts/build-covenant-graph.ts
scripts/check-contract-type-flow.ts
src/lib/canvas/store.ts                                          # +viewMode slice
src/components/canvas/canvas-shell.tsx                           # +view toggle UI
src/__tests__/covenant/dependency-graph/**                       # ≥14 tests
docs/covenant.md                                                 # +Dependencies view walkthrough
```

### Appendix C — Reuse map (LogicMD pattern → CovenantMD parallel)

| LogicMD primitive | Covenant parallel | Notes |
|---|---|---|
| `LogicBadge` | `CovenantBadge` | 4 states each, axe-clean, click opens dialog |
| `useLogicConfig` | `useCovenantConfig` | Memoised summary of the spec |
| `useLogicExecutionState` | `useCovenantExecutionState` | Drift + fixture state |
| `LoadExampleDropdown` | `LoadCovenantExampleDropdown` | Build-time pre-parsed examples |
| `ExamplePreview` | `CovenantExamplePreview` | Renders example before applying |
| `lastGateFailures` | `lastContractDrifts` | Same Map<nodeId, reason> shape |
| `clearLastGateFailures` on run start | `clearLastContractDrifts` on run start | Same canvas-shell hook |
| Logic tab in Advanced Settings | Covenant tab in Advanced Settings | Five sub-tabs each |
| LogicMD telemetry pipeline | Covenant telemetry pipeline | Same `UserIdContext` thread |
| `scripts/build-logic-examples.ts` | `scripts/build-covenant-examples.ts` | Same build-time pre-parse pattern |
| `specs.generated.ts` | `covenants.generated.ts` | Same isomorphic-client output |
| Logic tab auto-commit exception | Covenant tab auto-commit exception | Same `useCanvasStore.getState().updateNodeData` pattern |
| `node:trace` SSE event drives LogicMD badge state | Same SSE event extended with covenant fixture results | No new transport |

---

## Sign-off

- **Spec author**: Claude (Opus 4.7, session 2026-05-28)
- **Spec approver**: Rainier (Geez), approved verbally in the same session: "I approve approach C with the three-phase shape above."
- **Next action**: invoke `superpowers:writing-plans` for Phase 1.
