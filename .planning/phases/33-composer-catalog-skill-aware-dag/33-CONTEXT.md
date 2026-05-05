# Phase 33: Composer Catalog & Skill-Aware DAG Generation - Context

**Gathered:** 2026-05-05
**Status:** Ready for planning
**Source:** PRD Express Path (inline user spec + debug report `.planning/debug/composer-wrong-workflow-generation.md`)

<domain>
## Phase Boundary

**This phase delivers:** A Composer (server action `chatWithAgent` in `src/actions/agent.ts`) that produces semantically correct workflow DAGs by being aware of the full custom-skills catalog, knowing how to express skill stacks in the output schema, and following principle-based plugin-selection heuristics. Refinement mode preserves existing skill stacks via `compressedNodes()`.

**This phase does NOT deliver:**
- Composer model change (still `DEFAULT_NVIDIA_MODEL` / nemotron-super-49b-v1)
- UI changes to Composer (no headline/subtext/example edits in `src/lib/composer/constants.ts`)
- Auto-running of generated workflows (existing flow stays the same)
- Per-node config beyond `pluginId` + `selectedSkill` + `activeCustomSkills` (advanced settings, model overrides, custom payload — future phase)

**Root cause being fixed (from `.planning/debug/composer-wrong-workflow-generation.md`):**
1. **Custom skills invisible to Composer** — `src/actions/agent.ts:51-59` only injects plugin.json skill *slugs* (e.g. `["frontend-development"]`); never imports `src/lib/custom-skills.ts` so the ~80 custom skills (incl. all 32 Phase 32 design-md skills) are unknown to the LLM.
2. **Schema gap** — Node output template at `src/actions/agent.ts:106` lacks `activeCustomSkills` field, so the LLM has no JSON key to write skill stacks into.
3. **No selection heuristics** — Four rules at `src/actions/agent.ts:98-102` don't tell the LLM how to pick between overlapping plugin descriptions.
4. **Refinement-mode strip** — `compressedNodes()` at `src/components/canvas/agent-chat-input.tsx:39-57` omits `activeCustomSkills`, so refinement can't see existing stacks.

</domain>

<decisions>
## Implementation Decisions

### Catalog injection (D-01) — LOCKED
- Composer system prompt MUST include the custom-skills catalog dynamically at request time.
- Source: `import { CUSTOM_SKILLS } from '@/lib/custom-skills'` (metadata-only — client-safe export already exists post-Phase 32.1).
- Inject for each skill: `id`, `label`, `description`, `pluginIds`, `category` (when set).
- DO NOT inject `modifierPrompt` content (lives in `.server.ts`, ~534 KB, only needed at execution time, not for DAG generation).
- DO NOT hardcode a snapshot in `composer-constants.ts` or anywhere else — must always reflect what's in `CUSTOM_SKILLS` at request time.

### Catalog format (D-02) — LOCKED
- Use compact JSON (same pattern as existing `pluginContexts` injection at `agent.ts:52-59`) to minimize prompt tokens.
- Group by `category` in a brief preamble so the LLM understands skill clusters (e.g. "Design Systems — apply brand-accurate design tokens").
- Skills with `pluginIds: ['*']` should be flagged as universal (apply to any specialist).

### Node schema extension (D-03) — LOCKED
- Composer's `NODE STRUCTURES` block (`agent.ts:104-106`) MUST list `activeCustomSkills: string[]` as a field on specialist nodes.
- Default value when LLM omits it: `[]` (empty array).
- Sanitization defaults in `agent-chat-input.tsx` (specialist branch at lines 105-122) MUST include `activeCustomSkills: []` so missing values don't crash downstream readers.

### Plugin-selection heuristics (D-04) — LOCKED
- Add a `PLUGIN SELECTION HEURISTICS` section to the system prompt — principle-based, not a keyword lookup table.
- Principles to encode (verbatim language is the planner's call, but the IDEAS are locked):
  1. **Match specialist to task semantics, not surface keywords** — prefer the most specialized plugin whose description aligns with the user's intent.
  2. **For UI/component/landing-page/hero work** — prefer frontend specialists (`frontend-developer`, `senior-frontend`, `frontend-design`) over generic generators (`artifacts-builder`).
  3. **For brand-accurate UI** — when the user names a brand (Stripe, Linear, Vercel, Apple, etc.) and a matching `design-md-{brand}` skill exists, stack it via `activeCustomSkills`.
  4. **For multi-step pipelines** — split into specialist nodes per step (research → strategy → writing → publish) rather than collapsing into one Artifacts Builder.
  5. **`artifacts-builder` is for one-off interactive HTML/visualization output** — not the default for "build a [thing]".
- The heuristics list MUST NOT enumerate keywords-to-plugins (e.g. NO `"hero" → frontend-developer`). Keep it principles + examples.

### Refinement-mode preservation (D-05) — LOCKED
- `compressedNodes()` in `src/components/canvas/agent-chat-input.tsx` MUST include `activeCustomSkills` (cast safely from `n.data`).
- Server-side `CompressedNode` interface in `src/actions/agent.ts:21-34` MUST add `activeCustomSkills?: string[]`.
- Refinement-mode `nodesSummary` rendering at `agent.ts:66-70` SHOULD surface active skills inline (e.g. `"Frontend Developer + design-md-stripe + design-md-linear-app"`) so the LLM sees existing stacks when adjusting workflows.

### Constraints (D-06..D-09) — LOCKED
- D-06: NO Composer model change — `DEFAULT_NVIDIA_MODEL` stays. If UAT proves model is the limit, that's a follow-up phase.
- D-07: NO changes to `src/lib/composer/constants.ts` (UI examples / headlines).
- D-08: Catalog injection MUST be dynamic. Hardcoding any subset is a regression risk — Phase 32 added 32 skills and Composer didn't notice. Same will happen if any list is hardcoded.
- D-09: All currently-working Composer prompts MUST still produce equivalent workflows. UAT includes a baseline regression case.

### UAT (D-10) — LOCKED
Per CLAUDE.md verification protocol: NO unit-tests-only declaration of PASS. Behavioral UAT against deployed (or local dev server) Composer endpoint, using actual `chatWithAgent` server action.

Sample prompts and expected outputs:

1. **"Build a hero section for a fintech landing page"**
   - Expected: at least one Frontend Developer (or `senior-frontend` / `frontend-design`) specialist node + `activeCustomSkills` includes at least one of `design-md-stripe`, `design-md-linear-app`, `design-md-vercel`. Acceptable: optional Web Copywriter upstream.
   - Hard fail: single `artifacts-builder` node with empty `activeCustomSkills`.

2. **"Create a daily blog post pipeline that researches a topic, writes a draft, and posts to my blog"**
   - Expected: multi-node chain — research/trends specialist → content strategist → web copywriter → CMS connector (or equivalent in current plugin set).
   - Hard fail: single node, or skipping all of research/strategy/writing.

3. **"Build me a workflow that takes a YouTube URL, extracts the transcript, summarizes it, and generates a thumbnail concept"**
   - Expected: YouTube/transcript connector → content writer (or summarizer) → thumbnail concept specialist.
   - Hard fail: missing the transcript step or collapsing to one specialist.

4. **Baseline regression** — pick one prompt that produced a correct workflow on the current `main` branch (BEFORE this phase). Capture its output before changes; re-run after changes; assert structural equivalence (same plugin choices, same edge topology). Examples to consider: a simple "summarize this URL" or "translate this text" prompt that legitimately maps to one specialist.

UAT records (verbatim LLM JSON output + render screenshot) live under `.planning/phases/33-composer-catalog-skill-aware-dag/uat/` (planner decides exact filenames).

### Logging (D-11) — LOCKED
- `agent.ts` already has `console.log('[Agent] Calling …')` at line 123. Add a SECOND log line at request build time: `[Agent] System prompt: {plugins} plugins, {custom_skills} custom skills, {bytes} bytes`. This is a permanent observability hook — drift is the original bug, observability is the fix.

### Claude's Discretion
- **Exact wording of selection heuristics** — bullet list vs prose, ordering, examples chosen. Keep it short — bloated prompts hurt instruction-following on Llama-class models.
- **Exact JSON shape of injected catalog** — flat array vs grouped by category. Either works; pick whichever produces tighter prompt.
- **Whether to add a brief "examples of good outputs" section to the prompt** — nice-to-have, only if it can be done without bloating beyond ~6 KB extra. Skip if budget tight.
- **Whether `nodesSummary` in refinement context shows full skill list or just count** — depends on average prompt length; if many active skills, count is fine.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Composer code path
- `src/actions/agent.ts` — Composer LLM call site. Lines 1-160 define `chatWithAgent`, `CompressedNode`, `CompressedEdge`, `pluginContexts`, system prompt, and node schema. Lines 160+ handle response parsing.
- `src/components/canvas/agent-chat-input.tsx` — Client-side caller. Lines 39-57 are `compressedNodes()`. Lines 96-125 are response sanitization (specialist defaults).
- `src/lib/execution/llm-gateway.ts` — `callLLM` API contract used by Composer.
- `src/lib/execution/default-model.ts` — `DEFAULT_NVIDIA_MODEL` constant (DO NOT touch — D-06).

### Custom skills system
- `src/lib/custom-skills.ts` — Source of truth for `CUSTOM_SKILLS` array, `SKILL_BY_ID`, `getSkillsForPlugin`. Client-safe (no `modifierPrompt` content). Composer imports here.
- `src/lib/custom-skills.server.ts` — Server-only `modifierPrompt` resolution (Phase 32.1). Composer does NOT need this for catalog injection.
- `src/lib/plugins/skills/design-md/generated/` — Generated DESIGN.md catalog (Phase 32). Composer does NOT need to read these directly.

### Plugin system
- `src/lib/plugins/registry.ts` — `loadPlugins()` Composer already uses.
- `src/lib/plugins/packs.ts` — Pack definitions (referenced but not directly imported by Composer; passes through `loadPlugins`).

### Debug & evidence
- `.planning/debug/composer-wrong-workflow-generation.md` — Full root-cause analysis with file:line evidence.

### Phase 32 / 32.1 boundary
- `.planning/phases/32-design-systems-skill-pack/` — origin of design-md skills.
- `.planning/phases/32.1-server-only-design-md-strings/` — established the `custom-skills.ts` (metadata) vs `custom-skills.server.ts` (modifier prompts) split. Composer catalog injection sits cleanly on metadata side.

### Project convention refs
- `CLAUDE.md` (project root) — verification protocol (NO unit-tests-only PASS), commit-after-change rule, NEVER hardcode model strings.
- `.planning/STATE.md` — current milestone state.

</canonical_refs>

<specifics>
## Specific Ideas

### Catalog format example (illustrative — planner refines)
```
AVAILABLE CUSTOM SKILLS (stack on a specialist node via activeCustomSkills):
[
  {"id":"design-md-stripe","label":"Stripe Design","desc":"...","pluginIds":["frontend-developer","senior-frontend",...],"category":"Design Systems"},
  ...
]
```

### Heuristics block — illustrative shape (planner refines exact wording)
```
PLUGIN SELECTION HEURISTICS:
1. Match the most specialized plugin to the user's task. If the user asks for UI work (components, sections, pages, forms), pick a frontend specialist (frontend-developer, senior-frontend, frontend-design) — never artifacts-builder.
2. For brand-styled UI ("like Stripe", "Linear-inspired", etc.), stack the matching design-md-{brand} skill via activeCustomSkills on the frontend node.
3. For multi-step content/data pipelines, decompose into one specialist per logical step rather than collapsing into a single node.
4. artifacts-builder is for one-off interactive HTML output — not a default fallback.
```

### Schema extension — exact line target
`agent.ts:106` currently:
```
- Specialist: { id: "uuid", type: "specialist", position: {x,y}, data: { pluginId, pluginName, pluginColor, pluginIcon, skills, selectedSkill, status: "idle" } }
```
After change, includes `activeCustomSkills` after `selectedSkill`.

### Sanitization default — exact line target
`agent-chat-input.tsx:108-121` specialist defaults — add `activeCustomSkills: []` between `selectedModel: null` and `status: 'idle'` (preserve `...node.data` spread last so LLM-supplied values win).

### compressedNodes extension
`agent-chat-input.tsx:47-54` — add `activeCustomSkills: (Array.isArray(d.activeCustomSkills) ? d.activeCustomSkills : []) as string[]`.

### CompressedNode interface extension
`agent.ts:25-33` — add `activeCustomSkills?: string[]` to the `data` shape.

</specifics>

<deferred>
## Deferred Ideas

- **Smarter token budgeting** — if the catalog injection blows past the model's effective instruction window, look at category-summarized injection (e.g. "32 design systems available; ask for any brand by name") instead of per-skill enumeration. Defer until UAT shows token pressure.
- **Composer few-shot examples** — adding 2-3 prompt-output pairs in the system prompt would likely improve quality further, but expands prompt size. Defer until baseline UAT shows whether heuristics + catalog alone are sufficient.
- **Skill-level UI feedback in Composer thinking trace** — surfacing the LLM's chain-of-thought ("I picked Frontend Developer because…") to the user. UX scope, future phase.
- **Replacement of `artifacts-builder` semantics or removal from default catalog** — out of scope; the plugin still has legitimate uses for one-off HTML.
- **Per-node advancedSettings in Composer output** — model selection, temperature, custom payload. Future phase.

</deferred>

---

*Phase: 33-composer-catalog-skill-aware-dag*
*Context gathered: 2026-05-05 via PRD Express Path (inline user spec + debug report)*
