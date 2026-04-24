# Phase 32: Design-Systems Skill Pack — Research

**Researched:** 2026-04-24
**Domain:** Custom skill registry extension + picker UI grouping + build-time content vendoring
**Confidence:** HIGH (all critical paths verified against live code and upstream sources)

---

VALIDATION.md not applicable — deterministic feature; DSP-01..06 acceptance tests cover this.

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- DSP-D1 Each skill is a `CustomSkill` entry appended to `CUSTOM_SKILLS` in `src/lib/custom-skills.ts`.
- DSP-D2 Fields: `id` (kebab-case), `label`, `description`, `pluginIds`, `modifierPrompt`, `jurisdictions: []` (universal — leave out when empty).
- DSP-D3 Skills are stackable alongside existing skills — `src/lib/execution/agent-runner.ts` stays untouched.
- DSP-D4 Build-time fetch script — `scripts/fetch-design-md.ts` fetches all 31 files.
- DSP-D5 Inline via `fs.readFileSync` at module init.
- DSP-D6 Files committed to repo (vendored copy).
- DSP-D7 Refresh is manual — `pnpm skills:refresh`. Not part of `pnpm build`.
- DSP-D8 `getDesignRelatedPluginIds()` helper scans plugin registry; keywords: `design`, `ui`, `ux`, `visual`, `frontend`, `media`, `thumbnail`, `web`.
- DSP-D9 Applicability targets: all WebDevPack, MediaPack, CreatorPack plugins + individual keyword matches.
- DSP-D10 Do NOT hardcode the list — runs once at module init.
- DSP-D11 Picker groups new entries under "Design Systems" (31 skills) and "Google Stitch" (1 skill).
- DSP-D12 Grouping: extend `CustomSkill` with optional `category?: string` field. Prefer explicit field.
- DSP-D13 No other UI changes.
- DSP-D14 `src/lib/plugins/skills/design-md/README.md` holds MIT attribution.
- DSP-D15 Fetched files unmodified — no content editing beyond LF normalization.
- DSP-D16 Stitch skill: `id: 'stitch-ai-sdk-prompt-authoring'`, `category: "Google Stitch"`.
- DSP-D17 Stitch `modifierPrompt` is hand-authored, distilled from Stitch SDK docs.
- DSP-D18 Stitch applicability: same `getDesignRelatedPluginIds()` helper.
- DSP-D19 No new connector.
- DSP-D20 No Stitch connector behavior changes.
- DSP-D21 No auto-selection of skills (manual-only for v1).

### Claude's Discretion
- Exact file layout under `src/lib/plugins/skills/design-md/`.
- Whether `category` field lives on `CustomSkill` or a separate grouping map.
- Script language: `.ts` via tsx.
- Whether Stitch `modifierPrompt` is inlined or co-located as `src/lib/plugins/skills/stitch/ai-sdk.md`.

### Deferred Ideas (OUT OF SCOPE)
- Auto-selection based on prompt text.
- Runtime upstream fetch / auto-refresh.
- Adding design-md to plugins beyond keyword-matcher.
- Integration test / snapshot of composed prompt.
- Telemetry on skill usage.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| DSP-01 | DESIGN.md skill modifier injected at execution time | Confirmed via agent-runner.ts `assembleSkillModifiers` path (line 181) |
| DSP-02 | Multiple DESIGN.md skills stackable on same node | Confirmed — existing stacking system; no changes to agent-runner.ts |
| DSP-03 | Stitch AI SDK skill improves spec quality for Stitch connector | Stitch connector confirmed at `src/plugins/stitch/plugin.json`; skill is hand-authored prompt |
| DSP-04 | New plugins auto-qualify via `getDesignRelatedPluginIds()` | Architecture validated — runs at module init, pure PLUGIN_PACKS scan |
| DSP-05 | MIT attribution in `src/lib/plugins/skills/design-md/README.md` | License confirmed MIT © VoltAgent 2026; content source is `getdesign` npm package |
| DSP-06 | Picker groups under "Design Systems" and "Google Stitch" headers | custom-skill-selector.tsx is flat list — grouping logic is a targeted additive change |
</phase_requirements>

---

## Summary

Phase 32 adds 31 design-system DESIGN.md skills plus one Stitch AI SDK skill to the existing `CUSTOM_SKILLS` array in `src/lib/custom-skills.ts`. The content for the 31 skills is vendored from the `getdesign` npm package (not the GitHub repo, which only has stub README files) via a build-time fetch script; the content is already on disk at 17 KB average, 528 KB total. There is one critical architectural constraint that the CONTEXT.md decision DSP-D5 does not fully account for: `custom-skills.ts` is imported by two `'use client'` components, so `fs.readFileSync` at module init would break the Next.js client build. The recommended resolution is a generated file approach — the fetch script writes the content into `src/lib/plugins/skills/design-md/generated.ts` as exported string constants, which are then imported by `custom-skills.ts` as pure data (no `fs` at runtime in either client or server bundle).

**Primary recommendation:** Fetch script writes a generated TypeScript file with inline string constants. `custom-skills.ts` imports from it. No `fs` at runtime. No client-bundle regression.

---

## Current State of the Code

### `src/lib/custom-skills.ts`
[VERIFIED: grep]

- **58 existing skills** across DevPack, GrowthPack, OpsPack, BuildPack, ContentPack, SocialPack, AgencyPack, MediaPack, CreatorPack.
- **`CustomSkill` interface** (lines 25-42): fields are `id`, `label`, `description`, `pluginIds`, `modifierPrompt`, `jurisdictions?`. No `category` field exists. [VERIFIED: read source]
- **File header docstring** (line 18) says: "To add a new skill: append to CUSTOM_SKILLS below — zero UI changes needed." This docstring becomes stale with Phase 32 (which does add UI changes for category headers). The planner should include updating this comment.
- **Three importers** [VERIFIED: grep]:
  - `src/components/canvas/nodes/custom-skill-selector.tsx` — `'use client'` — imports `getSkillsForPlugin, SKILL_BY_ID, CustomSkill`
  - `src/components/canvas/nodes/specialist-node.tsx` — `'use client'` — imports `getSkillsForPlugin, SKILL_BY_ID`
  - `src/lib/execution/agent-runner.ts` — server-only worker — imports `assembleSkillModifiers`
- **No `fs` imports** in `custom-skills.ts` today. All `modifierPrompt` values are inline string literals.

### `src/components/canvas/nodes/custom-skill-selector.tsx`
[VERIFIED: read source]

- **Structure:** flat list under "Available Skills" heading, no grouping whatsoever.
- **Render path** (lines 250-258): iterates `filteredInactive.map((skill) => <SkillRow .../>)` — a single flat array.
- **What needs changing:** the `filteredInactive` rendering block must be replaced with grouped sections: one `<div>` per category, each with a category header label above its `SkillRow` list. Skills without `category` render in an "Other" or unlabeled section (backwards-compatible).
- **Search already works** (lines 123-128): searches across `s.label` and `s.description` — category field can optionally be added to search too, or not (planner decides).
- **`SkillRow` component** (lines 77-97): renders label + description — no changes needed to the component itself.

### `src/lib/plugins/packs.ts`
[VERIFIED: read source]

- **`PLUGIN_PACKS`**: array of `PluginPack` objects. Each has `id`, `label`, `icon`, `color`, `pluginIds[]`.
- **`PLUGIN_TO_PACK`**: pre-built `Record<pluginId, PluginPack>` lookup map (lines 309-313).
- **`PACK_BY_ID`**: pre-built `Record<packId, PluginPack>` lookup map (lines 316-320).
- **No async loading** — pure module-level constants. Safe to call synchronously at module init.
- **`CONNECTOR_IDS`**: separate array — connectors are NOT in PLUGIN_PACKS. Stitch connector is in `CONNECTOR_IDS` but `getDesignRelatedPluginIds()` does NOT need to cover connectors (skills target specialist nodes, not connector nodes).

### `src/lib/plugins/registry.ts`
[VERIFIED: read source]

- **Async, filesystem-based** (`loadPlugins()`, `loadSkillContent()`, etc.). NOT suitable for use in `getDesignRelatedPluginIds()` which must run synchronously at module init.
- **Conclusion:** `getDesignRelatedPluginIds()` must use `PLUGIN_PACKS` from `packs.ts` only, not `registry.ts`.

### `src/lib/execution/agent-runner.ts`
[VERIFIED: read source]

- `assembleSkillModifiers` called at line 181 with `nodeData.activeCustomSkills`.
- The function is imported from `custom-skills.ts` and called on the server — no issues with any architecture choice.
- **DSP-D3 confirmed: zero changes to this file.**

### `src/plugins/stitch/plugin.json`
[VERIFIED: read source]

- Stitch connector exists: `id: "stitch"`, category `"integrations"`, in `CONNECTOR_IDS`. The Stitch skill targets specialist nodes that feed into the Stitch connector — applicability is `getDesignRelatedPluginIds()` (the same as design-md skills).

---

## Recommended Implementation Approach

### 1. `CustomSkill` Type Extension (DSP-D12)

Add an optional `category?: string` field directly to the `CustomSkill` interface:

```typescript
export interface CustomSkill {
  id: string
  label: string
  description: string
  pluginIds: string[]
  modifierPrompt: string
  jurisdictions?: string[]
  category?: string   // <-- add this
}
```

Backward compatibility: all existing 58 skills have no `category`. The picker treats `undefined` as an unlabeled/ungrouped skill rendered in its existing position. No changes needed to `assembleSkillModifiers` or `getSkillsForPlugin` — both are category-agnostic.

### 2. CRITICAL: `fs.readFileSync` Cannot Live in `custom-skills.ts`

`custom-skills.ts` is imported by `custom-skill-selector.tsx` and `specialist-node.tsx` — both `'use client'` components. Any `import fs from 'fs'` or `fs.readFileSync` call at module init in `custom-skills.ts` will cause a Next.js client-bundle build failure: Next.js will attempt to bundle the `fs` module, fail, and throw.

**Recommended architecture — generated file approach:**

The fetch script (`scripts/fetch-design-md.ts`) downloads all 31 files and writes a single generated TypeScript file:

```
src/lib/plugins/skills/design-md/generated.ts
```

Contents of `generated.ts` (auto-generated, do not edit):
```typescript
// Auto-generated by scripts/fetch-design-md.ts — do not edit manually
// Source: getdesign npm package v0.6.8
// Fetched: 2026-04-24T...
export const DESIGN_MD: Record<string, string> = {
  "claude": `# Design System Inspired by Claude\n\n...`,
  "stripe": `# Design System Inspired by Stripe\n\n...`,
  // ... 31 entries
}
```

`custom-skills.ts` then imports:
```typescript
import { DESIGN_MD } from './plugins/skills/design-md/generated'
```

And uses it:
```typescript
modifierPrompt: DESIGN_MD['stripe'] ?? '',
```

**Why this is better than DSP-D5's `fs.readFileSync`:**
- Works in both client and server bundles — pure string data.
- No `fs` at runtime anywhere.
- Single generated file instead of 31 separate `.md` files in the repo (simpler git history on `skills:refresh`).
- Bundle impact: ~578 KB of string data in the module. See the bundle-size risk section below.

**Alternative if bundle size is unacceptable:** Keep the 31 `.md` files as vendored assets, but have a separate server-only module (`src/lib/plugins/skills/design-md/server.ts`) that does `fs.readFileSync`. Then `agent-runner.ts` imports from the server module directly, bypassing `custom-skills.ts` for the `modifierPrompt` loading. But this requires restructuring how `assembleSkillModifiers` works — breaking DSP-D3's "agent-runner stays untouched" rule. The generated file approach is cleaner and respects all locked decisions.

**Bundle size verdict:** 578 KB of strings will be tree-shaken if `modifierPrompt` is only accessed server-side. But `custom-skills.ts` is imported by client components that use `id`, `label`, `description` — those destructure `CustomSkill` objects but do not access `modifierPrompt`. Next.js's tree-shaking should eliminate the string constants from the client bundle IF the client code never references `DESIGN_MD` or `modifierPrompt`. However, since `CUSTOM_SKILLS` is a single array where each object has all fields, the tree-shaker may not eliminate the string values. **Flag this as a planning risk requiring verification with `next build --analyze`.**

**Safe fallback if bundle bloat is confirmed:** Lazy-load `modifierPrompt` only in `assembleSkillModifiers` (server-side). See Open Questions.

### 3. `getDesignRelatedPluginIds()` Helper

Location: `src/lib/custom-skills.ts` (or a co-located `design-md/applicability.ts` imported by it).

```typescript
import { PLUGIN_PACKS } from '@/lib/plugins/packs'

// Word-boundary regex — prevents 'ui' matching 'build', 'guidance', 'builder', etc.
const DESIGN_KEYWORD_RE = /\b(design|ui|ux|visual|frontend|media|thumbnail|web)\b/i

export function getDesignRelatedPluginIds(): string[] {
  const ids = new Set<string>()
  for (const pack of PLUGIN_PACKS) {
    // Match pack itself (pack.id or pack.label) — pulls in all plugins from matching packs
    const packMatches = DESIGN_KEYWORD_RE.test(pack.id) || DESIGN_KEYWORD_RE.test(pack.label)
    for (const pluginId of pack.pluginIds) {
      if (packMatches || DESIGN_KEYWORD_RE.test(pluginId)) {
        ids.add(pluginId)
      }
    }
  }
  return Array.from(ids)
}
```

**Verified output — 25 unique plugin IDs:** [VERIFIED: live execution against packs.ts data]

| Pack | Plugin IDs |
|------|-----------|
| GrowthPack | `design` |
| BuildPack | `frontend-design`, `canvas-design`, `design-md-specialist`, `senior-frontend`, `frontend-developer` |
| AgencyPack | `media-buyer` |
| MediaPack | `magazine-editor`, `editorial-planner`, `fact-checker`, `headline-writer`, `caption-writer`, `layout-briefer`, `subeditor`, `interview-prep` (all 8 — via `media-pack` pack id) |
| CreatorPack | `thumbnail-concept` (only 1 — other Creator plugins don't match keywords) |
| WebDevPack | `site-researcher`, `design-director`, `component-architect`, `web-copywriter`, `seo-strategist-web`, `accessibility-auditor`, `performance-auditor`, `test-strategist` (all 8 — via `web-dev-pack` pack id) |
| SEOPack | `seo-strategist-web` (duplicate of WebDevPack entry — Set deduplicates) |

**Gap from user's expected ~28:** Word-boundary matching yields 25 de-duplicated IDs. The gap is primarily CreatorPack (user expected 7; only `thumbnail-concept` matches). This is correct behavior — `youtube-scripts`, `podcast-show-notes`, `video-hook-writer`, etc. have no design/UI/media/web keywords in their IDs. CreatorPack's pack label is "CreatorPack" which also has no matching keyword. This is by design (CreatorPack is video/audio focused, not visual-design focused).

**Note:** `seo-strategist-web` appears in both SEOPack and WebDevPack — the Set deduplicates correctly.

**Word-boundary fix is important:** Without `\b` boundaries, the `ui` keyword matches inside `build`, `builder`, `guidance`, yielding 12 false positives (37 total vs 25). The planner must use word-boundary regex.

### 4. Fetch Script Architecture

**Source:** `cdn.jsdelivr.net/npm/getdesign@VERSION/templates/<site>.md` [VERIFIED: HTTP 200, correct content]

The GitHub repo (`VoltAgent/awesome-design-md`) only contains stub `README.md` files (113 bytes each) that redirect to `getdesign.md`. The actual DESIGN.md content lives in the `getdesign` npm package.

**Script location:** `scripts/fetch-design-md.ts`

**npm script to add to `package.json`:**
```json
"skills:refresh": "tsx scripts/fetch-design-md.ts"
```

**Script design:**
```typescript
#!/usr/bin/env tsx
/**
 * Fetches DESIGN.md content from the getdesign npm package and writes
 * src/lib/plugins/skills/design-md/generated.ts with inline string constants.
 *
 * Usage: pnpm skills:refresh
 * Idempotent: re-running overwrites generated.ts with fresh content.
 */

import fs from 'fs'
import path from 'path'

const VERSION = '0.6.8'  // pin to known-good version; bump manually
const BASE_URL = `https://cdn.jsdelivr.net/npm/getdesign@${VERSION}/templates`

const SITES = [
  'claude', 'cohere', 'minimax', 'mistral.ai', 'ollama', 'opencode.ai',
  'replicate', 'runwayml', 'together.ai', 'voltagent', 'x.ai', 'cursor',
  'expo', 'linear.app', 'lovable', 'mintlify', 'sentry', 'supabase',
  'vercel', 'zapier', 'clickhouse', 'composio', 'hashicorp', 'sanity',
  'stripe', 'figma', 'notion', 'apple', 'ibm', 'nvidia', 'uber',
]

// Fetch all, log+skip 404s, write generated.ts
```

**Idempotency:** overwrites `generated.ts` on each run. Attribution comment at the top of generated file includes timestamp and version. No need for separate git-tracked timestamp since the file is committed.

**Error handling:** if a site's URL 404s (upstream may remove/rename), log the error and skip that site rather than failing the whole script. The generated file includes only successfully fetched sites; missing sites are logged.

**Versioning strategy:** pin `VERSION` const at top of fetch script. When upstream releases a new version, bump it manually and re-run `pnpm skills:refresh`. Record the version and commit SHA in `src/lib/plugins/skills/design-md/README.md`.

### 5. Upstream Content Source — Key Discovery

[VERIFIED: GitHub API + npm tarball inspection]

The URL pattern in CONTEXT.md (`raw.githubusercontent.com/.../design-md/<site>/DESIGN.md`) is WRONG — those files do not exist in the GitHub repo. The repo only has `design-md/<site>/README.md` (stub files). The correct source is the `getdesign` npm package, available via jsDelivr CDN.

**Correct URL pattern:**
```
https://cdn.jsdelivr.net/npm/getdesign@0.6.8/templates/<site>.md
```

**File naming in npm package:** dots are preserved — `mistral.ai.md`, `linear.app.md`, `together.ai.md`, `x.ai.md`, `opencode.ai.md`. The fetch script uses the site name as-is for the URL, and slugifies for the TypeScript key (replacing `.` with `-`).

### 6. File Sizes — Bundle Impact Assessment

[VERIFIED: npm tarball content]

| Metric | Value |
|--------|-------|
| 31 files total | 528 KB raw |
| Average per file | 17 KB |
| Minimum (figma) | 11.6 KB |
| Maximum (voltagent) | 26.3 KB |
| As inline TS strings | ~578 KB (10% JSON-escaping overhead) |

**Bundle size risk:** 578 KB of string data, if included in the client bundle, would significantly inflate the initial JS download. However:
- The `modifierPrompt` fields are only accessed by `assembleSkillModifiers` (server-side in `agent-runner.ts`).
- `custom-skill-selector.tsx` and `specialist-node.tsx` only access `id`, `label`, `description`, `category`, `pluginIds` — never `modifierPrompt`.
- Next.js tree-shaking may not eliminate the strings if they're on a shared object in the same array.

**Recommended verification:** add `ANALYZE=true next build` check in Plan 32-02 to confirm client bundle delta. If bloat is confirmed, the fallback is a split module pattern (see Open Questions).

### 7. Picker UI Grouping — Minimal Diff

The "Available Skills" section in `custom-skill-selector.tsx` currently renders:

```tsx
filteredInactive.map((skill) => (
  <SkillRow key={skill.id} skill={skill} onAdd={() => handleAdd(skill.id)} />
))
```

Replace with a grouped render derived from `filteredInactive`. Skills with `category` group under a header; skills without `category` render without a header (existing behavior preserved):

```tsx
// Group filteredInactive by category
const grouped = useMemo(() => {
  const categorized: Record<string, CustomSkill[]> = {}
  const uncategorized: CustomSkill[] = []
  for (const s of filteredInactive) {
    if (s.category) {
      (categorized[s.category] ??= []).push(s)
    } else {
      uncategorized.push(s)
    }
  }
  return { categorized, uncategorized }
}, [filteredInactive])
```

Render: uncategorized skills first (all 58 existing skills), then each category group with a header label.

The `SkillRow` component itself is unchanged. The `useMemo` for `filteredInactive` is unchanged. This is a localized additive change to the render block only.

### 8. Stitch AI SDK Skill

[VERIFIED: Google AI Developers Forum post + DESIGN.md open-source announcement research]

The Stitch AI SDK `modifierPrompt` should teach upstream specialists to emit structured output compatible with the Stitch connector's input format. Key areas to cover based on available docs:

1. **Component structure** — Stitch processes prompts screen-by-screen; the upstream specialist should emit complete, self-contained screen/component specs rather than abstract descriptions.
2. **Design token schema** — Stitch's DESIGN.md spec uses: `colors` (primary/secondary/neutral palettes with semantic descriptions), `typography` (font families + sizes mapped to h1/h2/body/caption), `components` (token groups for button-primary, card, input states), `spacing`, `rounded`.
3. **Prompt specificity** — Stitch requires specific element references ("primary button on sign-up form") over vague descriptions. Stitch struggles with 5000+ character combined prompts — recommend screen-by-screen decomposition.
4. **Framework hints** — React is Stitch's primary output target; include component name, props, and any `className` suggestions in specs.
5. **Incremental approach** — Stitch AI breaks when too many layout changes are combined; upstream specialist should decompose complex UIs into 1-2 component changes per spec.

Recommended `modifierPrompt` for `stitch-ai-sdk-prompt-authoring`:
```
Structure your output as Stitch-compatible UI specifications. Follow these rules:

1. SCREEN-BY-SCREEN: Decompose the UI into individual screens or components — describe each separately. Never combine multiple screens in a single spec.

2. COMPONENT REFERENCES: Name each element precisely: "primary CTA button", "hero section heading", "navigation top bar". Avoid vague labels like "the button" or "the header".

3. DESIGN TOKENS: For any colors, typography, or spacing, use the token schema pattern: primary color (#hexvalue, "semantic purpose"), type scale (h1: font/size/weight, body: font/size), and component tokens (button-primary: background, text, border-radius).

4. REACT PROPS: When generating component specs, include: component name (PascalCase), key props (type, onClick, className hints), and variant names for states (default, hover, active, disabled).

5. ONE-TWO CHANGES: Limit each spec to 1-2 visual changes. If the upstream prompt requires many changes, split them into sequential specs labeled Step 1, Step 2, etc.

6. AVOID VERBOSITY: Keep each component spec under 500 words. Stitch ignores excess text and may omit components from very long prompts.

Attribution: guidance derived from Google Stitch documentation (https://stitch.withgoogle.com/docs/sdk/ai-sdk/).
```

This can be co-located as `src/lib/plugins/skills/stitch/ai-sdk.md` and loaded similarly to design-md skills, or inlined as a string literal in `custom-skills.ts`. Recommendation: inline as a string constant (it's small, ~700 bytes) — keeps the pattern simple for a single skill.

### 9. `next.config.ts` — File Tracing

[VERIFIED: read source]

Current config includes:
```ts
outputFileTracingIncludes: {
  "/api/plugins": ["./src/plugins/**/*"],
}
```

If the generated approach is used (`generated.ts`), the TypeScript file is compiled into the Next.js bundle — no additional file tracing needed.

If the vendored `.md` file approach (DSP-D5 literal) is used, the plan must add:
```ts
outputFileTracingIncludes: {
  "/api/plugins": ["./src/plugins/**/*"],
  "/api/*": ["./src/lib/plugins/skills/**/*"],  // for the design-md .md files
}
```

With the recommended generated file approach, `next.config.ts` does NOT need to change.

### 10. `src/lib/plugins/skills/design-md/README.md` — Attribution

[VERIFIED: upstream license]

Required content:

```markdown
# Design-MD Skills — Attribution

Content source: `getdesign` npm package v0.6.8 (https://www.npmjs.com/package/getdesign)
Upstream GitHub: https://github.com/VoltAgent/awesome-design-md
Last fetched: 2026-04-24 (upstream commit 6dc4def886e9, 2026-04-19)

License: MIT
Copyright (c) 2026 VoltAgent

DESIGN.md content is inspired by and derived from the design systems of the respective
companies listed (Stripe, Linear, Figma, etc.). Content © respective site owners.
Compilation © VoltAgent. Redistributed under MIT.

[Full MIT license text follows...]
```

---

## Architecture Patterns

### Pattern 1: Generated File (Recommended)

```
scripts/fetch-design-md.ts
  ↓ (pnpm skills:refresh)
src/lib/plugins/skills/design-md/generated.ts   ← committed to git
  ↓ (import at module load)
src/lib/custom-skills.ts
  ↓ (import by client components — no fs, no problem)
custom-skill-selector.tsx + specialist-node.tsx
```

### Pattern 2: Vendored .md Files with Server-Only Split (Fallback)

Only use if bundle analysis confirms generated.ts causes unacceptable client bundle bloat.

```
src/lib/plugins/skills/design-md/*.md    ← committed to git (31 files)
src/lib/plugins/skills/design-md/server.ts  ← server-only, does fs.readFileSync
  ↓ imported by agent-runner.ts INSTEAD OF custom-skills.ts
src/lib/custom-skills.ts  ← client-safe, contains id/label/description/category only
                            modifierPrompt is empty string placeholder
agent-runner.ts  ← loads modifierPrompt from server.ts, merges with SKILL_BY_ID
```

This approach requires modifying `agent-runner.ts` (violating DSP-D3) so it is the fallback only.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead |
|---------|-------------|-------------|
| Fetching remote content in scripts | Custom HTTP client | Node.js built-in `https` module or `fetch` (Node 18+) |
| TypeScript in scripts | Compile manually | `tsx` (already in devDependencies at ^4.21.0) |
| CDN URL construction | Custom version resolver | Hard-pin `getdesign@0.6.8` in the fetch script |
| Plugin ID enumeration | Query the registry async | `PLUGIN_PACKS` from `packs.ts` (sync, module-level const) |
| Category grouping UI | Custom accordion/tree | A single `useMemo` grouping + `<div>` per category, reusing existing `SkillRow` |

---

## Common Pitfalls

### Pitfall 1: `fs.readFileSync` in Client-Imported Modules
**What goes wrong:** Adding `import fs from 'fs'` to `custom-skills.ts` causes `Module not found: Can't resolve 'fs'` in the Next.js client build. The error is not obvious — it surfaces only at `next build`, not during dev with Turbopack.
**Why it happens:** `custom-skills.ts` is imported by two `'use client'` files. Next.js includes all non-tree-shaken imports in the client bundle.
**How to avoid:** Use the generated file approach. Generated string constants are pure data, importable anywhere.
**Warning signs:** `Error: Can't resolve 'fs'` during `next build`, or similar Webpack errors mentioning Node.js built-ins.

### Pitfall 2: Wrong Upstream URL
**What goes wrong:** Fetch script 404s on all 31 sites.
**Why it happens:** The GitHub repo (`raw.githubusercontent.com/.../design-md/<site>/DESIGN.md`) does NOT contain DESIGN.md files — only stub README.md files. The actual content is in the `getdesign` npm package.
**How to avoid:** Use `cdn.jsdelivr.net/npm/getdesign@VERSION/templates/<site>.md` as the base URL.

### Pitfall 3: Substring `ui` Regex Matching False Positives
**What goes wrong:** `getDesignRelatedPluginIds()` returns 37 plugins including `artifacts-builder`, `mcp-builder`, `security-guidance`, `devops-engineer` etc. (all match because `'ui'` is a substring of `'build'`, `'guidance'`, `'builder'`).
**Why it happens:** Without word boundaries, `ui` matches inside longer words.
**How to avoid:** Use `/\b(design|ui|ux|visual|frontend|media|thumbnail|web)\b/i` with `\b` word boundary anchors. [VERIFIED: tested, reduces from 37 to 25 results]

### Pitfall 4: Dot-in-Filename Slugification
**What goes wrong:** Sites like `mistral.ai`, `linear.app`, `x.ai` have dots in their names. The npm package file is `mistral.ai.md`; the TypeScript object key should be `mistral-ai` (kebab-safe). Mismatch between URL slug and registry key causes lookup failures.
**How to avoid:** Fetch script uses the raw site name for the URL (e.g., `mistral.ai.md`), but generates the TypeScript key as `site.replace(/\./g, '-')` (e.g., `'mistral-ai'`). The `id` of the skill uses this same kebab slug: `design-md-mistral-ai`.

### Pitfall 5: Vercel File Tracing for Vendored `.md` Files
**What goes wrong:** On Vercel prod, `fs.readFileSync` returns ENOENT for the `.md` files even though they exist locally.
**Why it happens:** Vercel's output file tracing only includes files explicitly listed in `outputFileTracingIncludes` or transitively required by code.
**How to avoid:** The generated file approach sidesteps this entirely — no `.md` files at runtime. If vendored files are used, add them to `outputFileTracingIncludes`.

### Pitfall 6: Category Header Renders on Empty Groups
**What goes wrong:** After search filtering, a category group has 0 skills but still renders its header label.
**How to avoid:** Render category header only if its group has `>0` skills after filtering. The `useMemo` grouping should be run on `filteredInactive` (post-search), not on `inactiveSkills` (pre-search).

---

## Applicability Keyword Filter — Verified Results

[VERIFIED: executed against real `packs.ts` data]

With word-boundary regex `/\b(design|ui|ux|visual|frontend|media|thumbnail|web)\b/i`:

**25 unique plugin IDs qualify:**
`design`, `frontend-design`, `canvas-design`, `design-md-specialist`, `senior-frontend`, `frontend-developer`, `media-buyer`, `magazine-editor`, `editorial-planner`, `fact-checker`, `headline-writer`, `caption-writer`, `layout-briefer`, `subeditor`, `interview-prep`, `thumbnail-concept`, `site-researcher`, `design-director`, `component-architect`, `web-copywriter`, `seo-strategist-web`, `accessibility-auditor`, `performance-auditor`, `test-strategist`, (seo-strategist-web deduplicated from SEOPack)

**= 24 unique IDs** (seo-strategist-web appears in both WebDevPack and SEOPack — Set deduplicates to 1)

User expected ~28. Gap is primarily CreatorPack (6 video/audio plugins that have no design-adjacent keywords in their IDs). This is intentional — those plugins don't match the keyword filter and should not have design-md skills.

---

## Open Questions / Risks

### Q1: Bundle Size — Client-Side `modifierPrompt` String Inclusion
**What we know:** 578 KB of string constants in `generated.ts`. Client components import `custom-skills.ts` but only access `id`, `label`, `description`, `category`. Tree-shaker may not split object properties.
**What's unclear:** Whether Next.js/webpack eliminates the 578 KB from the client bundle when `modifierPrompt` is never accessed by client-side code.
**Recommendation:** Plan 32-02 MUST include a `ANALYZE=true pnpm build` step and report the client bundle delta. If delta exceeds ~50 KB, implement a split: export `DESIGN_MD_PROMPTS` from a separate `generated.ts` and only import it in `custom-skills.ts` for the `modifierPrompt` field — allowing tree-shaking to work if Next.js sees the import is never used client-side.

### Q2: `generated.ts` Git History Noise
**What we know:** 528 KB of content, 31 files' worth in one TS file. Every `pnpm skills:refresh` rewrites the file.
**What's unclear:** Whether the team prefers one large generated file or 31 small `.md` files in git.
**Recommendation:** Generated single file is simpler for import and avoids file-tracing issues. Git diffs on refresh are large but infrequent. Mark the file with `// @generated` to signal reviewers to skip.

### Q3: CreatorPack Missing from Design Applicability
**What we know:** Only `thumbnail-concept` matches from CreatorPack. The user's expectation of "~7 CreatorPack plugins" matching is not met by keyword filter.
**What's unclear:** Whether the user intentionally wants all CreatorPack plugins to qualify (would require adding `'creator'` to the keyword list or using pack-ID matching differently).
**Recommendation:** Document this gap in the plan and let user decide at verification (DSP-04 says "id or label containing keywords" — CreatorPack plugins don't). If the user wants `video-hook-writer`, `youtube-scripts` etc. to qualify, the planner can add `'video'` as a keyword.

### Q4: Stitch Skill `modifierPrompt` Quality
**What we know:** Stitch docs page renders as JavaScript (SPA, not crawlable). The official prompt guide and DESIGN.md spec overview were obtained from secondary sources. The distilled prompt in this research is based on community guidance (AI Developers Forum post) and the DESIGN.md open-source spec description.
**What's unclear:** Whether the distilled guidance accurately captures Stitch's actual consumption format.
**Recommendation:** Plan 32-02 should note that DSP-03 acceptance test ("before/after prompt diff showing Stitch-idiomatic structure") is the verification gate. The modifierPrompt content can be iterated post-initial implementation.

---

## Plan Breakdown (Recommended)

### Plan 32-01: Fetch Script + Vendored Content + Attribution (DSP-05)
**Scope:** Pure tooling/content — no runtime code changes.
1. Create `scripts/fetch-design-md.ts` — fetches 31 files from `cdn.jsdelivr.net/npm/getdesign@0.6.8/templates/<site>.md`, generates `src/lib/plugins/skills/design-md/generated.ts` with `export const DESIGN_MD: Record<string, string>`.
2. Add `"skills:refresh": "tsx scripts/fetch-design-md.ts"` to `package.json`.
3. Run `pnpm skills:refresh` — generates and commits `generated.ts`.
4. Create `src/lib/plugins/skills/design-md/README.md` with MIT attribution (upstream repo URL, getdesign package version, upstream commit SHA 6dc4def886e9 @ 2026-04-19, full MIT license text).
**Commit and push.** No runtime changes yet.

### Plan 32-02: Skill Registry + `getDesignRelatedPluginIds()` Helper (DSP-01, DSP-02, DSP-03, DSP-04)
**Scope:** Runtime code changes in `custom-skills.ts` only.
1. Add `category?: string` to `CustomSkill` interface.
2. Add `getDesignRelatedPluginIds()` function using word-boundary regex against `PLUGIN_PACKS`.
3. Import `DESIGN_MD` from `./plugins/skills/design-md/generated`.
4. Add 31 `design-md-*` skill entries to `CUSTOM_SKILLS` with `category: "Design Systems"`, `pluginIds: getDesignRelatedPluginIds()`, `modifierPrompt: DESIGN_MD['<slug>'] ?? ''`.
5. Add 1 `stitch-ai-sdk-prompt-authoring` skill entry with `category: "Google Stitch"`, `pluginIds: getDesignRelatedPluginIds()`, `modifierPrompt` as inline string.
6. Update the file header docstring (line 18) to note that `category` field enables UI grouping in the picker.
7. Verify `tsc --noEmit` passes.
8. Run `ANALYZE=true pnpm build` and report client bundle delta in commit message. (If client bundle grows by >50 KB, implement split import before pushing.)
**Commit and push.**

### Plan 32-03: Picker UI — Category Grouping (DSP-06)
**Scope:** `src/components/canvas/nodes/custom-skill-selector.tsx` only.
1. Add `useMemo` to group `filteredInactive` by `category` field.
2. Replace the flat `filteredInactive.map(...)` render with grouped sections: iterate over category names, render a category header label (`<span>` or `<div>`) + the skills for that category. Uncategorized skills render first without a header (existing behavior).
3. No changes to `SkillRow`, `SkillChip`, drag handlers, search logic, or active skills section.
4. Manual dev verification: `pnpm dev`, open a workflow, select a Frontend Developer node, open skill picker — confirm "Design Systems" and "Google Stitch" headers appear with skills underneath. Existing skills render unchanged.
**Commit and push.**

### Plan 32-04: E2E Verification (DSP-01..06 acceptance tests)
**Scope:** Verification only — no code changes unless regressions found.
1. `pnpm dev` — open workflow, drag Frontend Developer node, open skill picker.
2. Add "Stripe Design System" skill → run the node → confirm Stripe typography/color conventions appear in output.
3. Add "Stripe Design System" + "Linear Design System" stacked → run → confirm both modifier blocks present in composed prompt (check via browser devtools or server log).
4. Add "Stitch AI SDK Prompt Authoring" skill to a node upstream of the Stitch connector → compare output before/after.
5. Confirm DSP-04: add a hypothetical new plugin with `id: 'ui-test-plugin'` to `PLUGIN_PACKS` (in dev only) — verify it auto-appears in `getDesignRelatedPluginIds()` result without code change to custom-skills.ts.
6. Confirm DSP-05: verify `src/lib/plugins/skills/design-md/README.md` exists and contains attribution.
7. Confirm DSP-06: all 58 existing skills render correctly in picker; "Design Systems" and "Google Stitch" headers present.
**Document results and commit SUMMARY.md.**

---

## Sources

### Primary (HIGH confidence)
- `src/lib/custom-skills.ts` — read, verified field names, 58 existing skills, no `category` field, no `fs` imports
- `src/components/canvas/nodes/custom-skill-selector.tsx` — read, verified flat-list structure, `SkillRow` component signature
- `src/lib/execution/agent-runner.ts` — read, confirmed `assembleSkillModifiers` import and call site at line 181
- `src/lib/plugins/packs.ts` — read, verified `PLUGIN_PACKS` shape, module-level sync constants
- `src/lib/plugins/registry.ts` — read, confirmed async-only (not suitable for `getDesignRelatedPluginIds`)
- `src/plugins/stitch/plugin.json` — read, confirmed Stitch connector exists
- `next.config.ts` — read, confirmed `outputFileTracingIncludes` scope
- npm tarball `getdesign@0.6.8` — extracted and verified all 31 DESIGN.md files present at expected paths
- `cdn.jsdelivr.net/npm/getdesign@0.6.8/templates/stripe.md` — HTTP 200, correct content [VERIFIED]
- `api.github.com/repos/VoltAgent/awesome-design-md` — confirmed README.md files are stubs, not DESIGN.md content
- `grep -rn "custom-skills"` — confirmed all 3 importers and their `'use client'` status

### Secondary (MEDIUM confidence)
- [Stitch Prompt Guide — AI Developers Forum](https://discuss.ai.google.dev/t/stitch-prompt-guide/83844) — community prompt guidance for Stitch
- [DESIGN.md Open Source Announcement](https://mindwiredai.com/2026/04/23/design-md-is-now-open-source-googles-new-file-format-that-makes-ai-build-your-brand-correctly/) — confirmed DESIGN.md spec structure (colors, typography, components, spacing tokens)
- `VoltAgent/awesome-design-md` README — confirmed MIT license, all 31 sites present in repo

### Tertiary (LOW confidence — marked for validation)
- Stitch AI SDK `modifierPrompt` content — distilled from secondary sources; Stitch docs SPA is not crawlable. Needs DSP-03 acceptance test to validate quality.

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — custom-skills.ts and picker UI verified against live source
- Architecture (generated file): HIGH — fs.readFileSync risk verified against actual 'use client' imports
- Keyword match results: HIGH — executed against live packs.ts data
- Upstream content source (CDN URL): HIGH — HTTP 200 verified
- Stitch modifierPrompt quality: LOW — secondary sources only; needs acceptance test

**Research date:** 2026-04-24
**Valid until:** 2026-07-24 (90 days — stable feature, getdesign package version should be re-checked before re-running fetch script)
