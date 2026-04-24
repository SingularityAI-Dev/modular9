# Phase 32: Design-Systems Skill Pack (awesome-design-md + Stitch SDK) - Context

**Gathered:** 2026-04-24
**Status:** Ready for planning
**Source:** User PRD (inline in /gsd:plan-phase invocation) + ROADMAP.md Phase 32 entry

<domain>
## Phase Boundary

Add two new skill categories to the existing custom skill modifier stack at `src/lib/custom-skills.ts`:

1. **awesome-design-md pack** — 31 DESIGN.md design-system skills from https://github.com/VoltAgent/awesome-design-md (MIT). Sites: claude, cohere, minimax, mistral.ai, ollama, opencode.ai, replicate, runwayml, together.ai, voltagent, x.ai, cursor, expo, linear.app, lovable, mintlify, sentry, supabase, vercel, zapier, clickhouse, composio, hashicorp, sanity, stripe, figma, notion, apple, ibm, nvidia, uber.
2. **Stitch AI SDK skill** — runtime UI generation guidance derived from https://stitch.withgoogle.com/docs/sdk/ai-sdk/. Teaches specialists how to produce specs/prompts that the existing Stitch connector can consume well downstream.

Both categories slot into the existing custom-skills stack system (stackable, drag-to-reorder, universal jurisdiction). The picker UI groups them under "Design Systems" and "Google Stitch" category headers.

</domain>

<decisions>
## Implementation Decisions

### Skill shape (locked — matches existing CustomSkill type at src/lib/custom-skills.ts)
- DSP-D1 Each skill is a `CustomSkill` entry appended to `CUSTOM_SKILLS` in `src/lib/custom-skills.ts`.
- DSP-D2 Fields: `id` (kebab-case unique), `label` (human-readable name), `description` (one-liner shown on card), `pluginIds` (applicability array), `modifierPrompt` (the injected content), `jurisdictions: []` (universal — actually default via omission; leave out when empty).
- DSP-D3 Skills are stackable alongside existing skills — no changes to the injection stack mechanics (`src/lib/execution/agent-runner.ts` stays untouched). Drag-to-reorder works by default.

### Sourcing the DESIGN.md content (locked — build-time fetch)
- DSP-D4 **Build-time fetch script** — `scripts/fetch-design-md.ts` (or `.mjs`) fetches all 31 DESIGN.md files from the upstream GitHub raw URLs into `src/lib/plugins/skills/design-md/<site>.md`. The script is idempotent and documented in repo README / the skills README.
- DSP-D5 **Inline via `fs.readFileSync` at module init** — the files live in-repo (vendored after fetch). `src/lib/custom-skills.ts` (or a small neighbor module like `src/lib/plugins/skills/design-md/index.ts`) reads each file once at module load and populates `modifierPrompt`.
- DSP-D6 The fetched files are committed to the repo (vendored copy, not a runtime HTTP dependency) — keeps localhost dev and Vercel prod working identically; no build-time network calls in prod.
- DSP-D7 Refresh cadence: the script is manual — run it when upstream updates. Not part of `pnpm build`. Add an npm script (`pnpm skills:refresh` or similar) that runs the fetch.

### Applicability (locked — programmatic helper)
- DSP-D8 Build `pluginIds` arrays programmatically via a helper like `getDesignRelatedPluginIds()` (or `getDesignRelatedPluginIds(packsModule)`) that scans the plugin registry (`src/lib/plugins/registry.ts` / `src/lib/plugins/packs.ts`) and filters on keywords: `design`, `ui`, `ux`, `visual`, `frontend`, `media`, `thumbnail`, `web`. Case-insensitive match against plugin `id`, `label`, and/or category.
- DSP-D9 Applicability targets include:
  - All WebDevPack plugins (~13)
  - All MediaPack plugins (~8)
  - All CreatorPack plugins (~7)
  - Individual specialists where visual concerns matter: Design specialist, Frontend Developer, UI Engineer, Thumbnail Concept, Content Writer (where appropriate)
  - Any plugin matching the keyword filter above
- DSP-D10 **Do NOT hardcode the list.** New matching plugins auto-qualify on next server start / next import of custom-skills module. The helper runs once at module init — static at runtime, not dynamic per-call.

### UI impact (locked — minimal)
- DSP-D11 Custom skill picker (`src/components/canvas/nodes/custom-skill-selector.tsx`) groups new entries under two category headers: **"Design Systems"** (the 31 DESIGN.md skills) and **"Google Stitch"** (the single Stitch AI SDK skill). Existing ungrouped skills still render in their current order — backwards compatible.
- DSP-D12 Grouping mechanism: extend `CustomSkill` with an optional `category?: string` field, OR derive grouping by skill `id` prefix (`design-md-*`, `stitch-*`). Prefer the explicit `category` field — easier to reason about and visible in source.
- DSP-D13 No other UI changes (advanced-settings-dialog, specialist-node, etc. stay untouched).

### License + attribution (locked)
- DSP-D14 `src/lib/plugins/skills/design-md/README.md` holds the MIT attribution: upstream repo URL, upstream commit/date of last fetch, full MIT license text (or a link + short notice), and a line like "DESIGN.md content © respective site owners; compilation © VoltAgent; redistributed under MIT."
- DSP-D15 Each fetched `<site>.md` file is left unmodified — no content editing beyond LF normalization.

### Stitch skill (locked)
- DSP-D16 Stitch AI SDK skill is a single `CustomSkill` entry (one skill, not split). `id: 'stitch-ai-sdk-prompt-authoring'`, category: `"Google Stitch"`.
- DSP-D17 `modifierPrompt` is hand-authored prompt-engineering guidance distilled from https://stitch.withgoogle.com/docs/sdk/ai-sdk/ — teaches the upstream specialist to emit Stitch-idiomatic specs: component structure, token schema, prop conventions, framework hints (React/Vue/HTML). Preserve any Google-attribution note if the content references Stitch SDK docs.
- DSP-D18 Applicability: same `getDesignRelatedPluginIds()` helper — Stitch skill stacks on specialists upstream of the Stitch connector in the DAG.

### Out of scope (locked)
- DSP-D19 New connector (Stitch connector already exists at `src/lib/plugins/` — untouched).
- DSP-D20 Modifying Stitch connector behavior.
- DSP-D21 Auto-selecting design-md skills based on user prompt (purely manual stacking for v1).

### Claude's Discretion
- Exact file layout under `src/lib/plugins/skills/design-md/` (flat list of 31 `.md` files + `index.ts` + `README.md` is the obvious shape; planner confirms).
- Whether the `category` field lives on `CustomSkill` or on a separate grouping map — planner picks.
- Script language: `.ts` vs `.mjs` vs shell. Recommendation: TypeScript (`scripts/fetch-design-md.ts`, runnable via `tsx`).
- Whether Stitch skill's `modifierPrompt` is inlined as a string literal in `custom-skills.ts` (small, no fetch needed) or co-located under `src/lib/plugins/skills/stitch/ai-sdk.md` + `fs.readFileSync`. Recommendation: the latter, for consistency with the DESIGN.md pattern.
- Whether to add a one-off smoke test / snapshot to catch empty or malformed skill entries at build time.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Existing skill system (must-read)
- `src/lib/custom-skills.ts` — `CustomSkill` type + existing registry + intended extension pattern (file header docstring: "To add a new skill: append to CUSTOM_SKILLS below")
- `src/components/canvas/nodes/custom-skill-selector.tsx` — the picker UI (where category grouping will live)
- `src/components/canvas/nodes/specialist-node.tsx` — where custom skills are attached to nodes
- `src/lib/execution/agent-runner.ts` — modifier injection stack at execution time (read-only — do NOT modify)

### Plugin registry (for programmatic applicability)
- `src/lib/plugins/registry.ts` — plugin list/lookup
- `src/lib/plugins/packs.ts` — pack definitions (WebDevPack, MediaPack, CreatorPack)

### External sources (for fetch script + attribution)
- Upstream repo: https://github.com/VoltAgent/awesome-design-md (MIT)
- Upstream raw base: https://raw.githubusercontent.com/VoltAgent/awesome-design-md/main/design-md/<site>/DESIGN.md
- Stitch AI SDK docs: https://stitch.withgoogle.com/docs/sdk/ai-sdk/

### Project conventions
- `CLAUDE.md` — Modular9 rules (commit+push after every change, verify on deployed URL before PASS, prefer jcodemunch MCP for codebase exploration)

</canonical_refs>

<specifics>
## Specific Ideas

- 31 sites to fetch. Canonical list (keep in one const at top of fetch script for easy diff): `claude, cohere, minimax, mistral.ai, ollama, opencode.ai, replicate, runwayml, together.ai, voltagent, x.ai, cursor, expo, linear.app, lovable, mintlify, sentry, supabase, vercel, zapier, clickhouse, composio, hashicorp, sanity, stripe, figma, notion, apple, ibm, nvidia, uber`.
- Stitch skill label suggestion: `"Stitch AI SDK Prompt Authoring"` (label is user-facing in picker).
- Design skill labels: `"<SiteName> Design System"` — e.g. "Stripe Design System", "Linear Design System".
- Skill `id` naming convention: `design-md-<site-slug>` (e.g. `design-md-stripe`, `design-md-linear`, `design-md-mistral-ai` — slug handles dots).
- `description` for design-md skills: one-liner like `"Apply <Site>'s visual and typography conventions to output."`
- `description` for Stitch skill: `"Produce component specs Stitch can consume downstream (structure, tokens, framework hints)."`

</specifics>

<deferred>
## Deferred Ideas

- Auto-selection of design-md skills based on user prompt text (explicit out-of-scope; manual-only for v1).
- Runtime upstream fetch / auto-refresh (vendored approach chosen; refresh is a manual script).
- Adding design-md or Stitch to new plugins beyond the keyword-matcher (programmatic qualification is enough for v1).
- Integration test / snapshot of composed prompt output with design-md skill stacked (nice-to-have; not required for phase pass).
- Telemetry / "which design-md skills are used most" (out of scope).

</deferred>

---

*Phase: 32-design-systems-skill-pack*
*Context gathered: 2026-04-24 via PRD Express Path*
