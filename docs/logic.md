# Logic-aware Specialists

LogicMD is Modular9's reasoning-scaffold layer. Every Specialist node can carry a `logicConfig` (a `LogicSpec` from `@logic-md/core@^1.5.0`) describing how the agent should reason: which strategy to use, what input/output contracts the LLM must honour, and what quality gates the output must pass before downstream nodes consume it.

## What you see in the canvas

Each Specialist node displays a `LogicBadge` next to the custom-skill badge:

- Dim "Brain" with no text: no logic configured. Click to open the Logic Configuration section and pick an example.
- Lit "Brain" + strategy name (`cot`, `react`, etc.): logic is configured. The tooltip shows strategy, contract count, gate count.
- Pulsing blue: the node is currently executing under the active LogicMD scaffold.
- Amber with the failed gate name: the most recent run failed a quality gate. The state persists until the next run.

Click the badge at any time to jump straight to the Logic Configuration section inside Advanced Settings, scrolled into view.

## The 5 reasoning strategies

`@logic-md/core` ships five strategies; one bundled example for each lives in `src/lib/logic/examples/`:

- `cot` — Chain-of-thought. Linear reasoning, ideal for classification and direct transformations. Example: `classifier`.
- `react` — Reason + act. Iterates with tool calls. Example: `code-review`.
- `tot` — Tree-of-thoughts. Branches into candidate plans, scores, picks. Example: `tree-of-thoughts-planner`.
- `got` — Graph-of-thoughts. Builds an explicit reasoning graph. Example: `dependency-graph-resolver`.
- `plan-execute` — Plan first, then execute. Useful when output structure must be predictable. Example: `summarizer-with-retry`.

## Contracts

Contracts declare the input and output shape the LLM must honour. Inputs are passed in the system prompt as a checklist; outputs are validated by `src/lib/execution/contract-validator.ts` after the LLM returns. A contract violation surfaces as an execution error before downstream nodes consume the output, so they never see malformed data.

## Quality gates

Quality gates run after the contract check. Each gate is a boolean expression over `output` (or the wider execution context) with an `on_fail` action:

- `retry` — re-prompt the LLM, optionally with the failure message as feedback.
- `escalate` — propagate the gate failure to the workflow runner.
- `skip` — accept the output and move on.
- `abort` — halt the workflow.
- `revise` — ask the LLM to revise its answer with explicit feedback.

The `failed` badge state hydrates from the most recent gate result on the latest trace step, so the canvas shows you which gate tripped without opening the execution panel.

## Loading a bundled example

In Advanced Settings, Logic Configuration, "Load example" dropdown: pick one of the 5 bundled scaffolds. If your node has no existing `logicConfig`, the spec is applied immediately. If it does, you get a preview pane showing the diff (strategy change, contract count delta, gate count delta) with Apply/Cancel buttons.

After applying, the badge lights up. Run the workflow and the badge pulses; when complete, the badge returns to its enabled state (or amber, if a gate failed).

## Walkthrough screenshots

Screenshots pending: capture badge in each of the 4 states, dropdown open, preview/diff prompt, TraceInspector expanded. (See `docs/superpowers/plans/2026-05-24-logicmd-visibility-surface.md` Task 8 follow-ups.)

## Troubleshooting

- **A gate fails every run.** Open the Logic Configuration section, switch to the Raw YAML tab, inspect the `check` expression. If you used a property the LLM doesn't reliably produce, loosen the predicate or add the missing field to the output contract so the LLM treats it as required.
- **The scaffold doesn't seem to take effect.** Confirm the strategy is set: an empty `reasoning` block yields no scaffold. Run the workflow and open the execution card; the `TraceInspector` shows whether `scaffoldInjected` is true.
- **An example fails to load.** Examples are validated at build time by `scripts/build-logic-examples.ts`: a parse error stops the build before deploy. At runtime, the dropdown emits a `logic.example.parse_error` JSON line in the browser console with the error message. This path is mostly defensive; in practice you'll see parse errors on the next CI run instead of from a user.

## Architecture references

For implementers:

- Server pipeline: `src/lib/execution/logic-middleware.ts`
- Canonical example scaffolds: `src/lib/logic/examples/*.logic.md` (build-time pre-parsed into `specs.generated.ts`)
- Badge component: `src/components/logic/logic-badge.tsx`
- Load dropdown: `src/components/logic/load-example-dropdown.tsx`
- Zustand slice for badge failed-state: `src/lib/canvas/store.ts` (`lastGateFailures`)
- Telemetry events: `src/lib/logic/telemetry.ts`
