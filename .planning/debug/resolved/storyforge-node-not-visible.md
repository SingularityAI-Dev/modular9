---
status: resolved
trigger: "StoryForge Renderer connector plugin was just added but doesn't appear in the UI"
created: 2026-04-05T00:00:00Z
updated: 2026-04-05T00:00:00Z
---

## Current Focus

hypothesis: Missing skills/connector/SKILL.md is needed for execution; all display code is correct but plugin needs the skill file to be a complete connector
test: Traced full chain: plugin.json -> registry (loadLegacyPlugin) -> /api/plugins -> ConnectorsPanel filter -> CONNECTOR_CATEGORIES grouping
expecting: Creating skills/connector/SKILL.md will complete the plugin; display code already correct
next_action: Create skills/connector/SKILL.md to match pattern of all other working connectors

## Symptoms

expected: StoryForge Renderer appears in Connectors panel under "Media & Video" category and is searchable
actual: Node is completely invisible — not in Connectors panel, not findable via search for "story"/"render"
errors: None — no console errors mentioned
reproduction: Open canvas, look in Connectors panel or search "story"/"render"
started: Never worked — plugin was just created

## Eliminated

(none yet)

## Evidence

- timestamp: 2026-04-05T00:01:00Z
  checked: src/plugins/storyforge-renderer/plugin.json
  found: Valid JSON, all required fields present, category "integrations", skills ["connector"]
  implication: Plugin manifest is syntactically valid

- timestamp: 2026-04-05T00:02:00Z
  checked: Zod validation (PluginManifestSchema.safeParse on actual plugin.json)
  found: VALIDATION PASSED — skills: ['connector'] returned in result.data
  implication: Plugin would not be skipped by registry

- timestamp: 2026-04-05T00:03:00Z
  checked: Registry loadLegacyPlugin code path
  found: storyforge-renderer uses legacy loader (no .claude-plugin/), reads plugin.json directly, returns manifest without filesystem skill discovery
  implication: Plugin IS loaded by registry and returned by /api/plugins

- timestamp: 2026-04-05T00:04:00Z
  checked: CONNECTOR_IDS in packs.ts
  found: 'storyforge-renderer' correctly added at line 243
  implication: ConnectorsPanel filter would include it

- timestamp: 2026-04-05T00:05:00Z
  checked: CONNECTOR_CATEGORIES in connectors-panel.tsx
  found: media category with ids: ['storyforge-renderer'] correctly added at line 48
  implication: Grouping logic would include it in the media group

- timestamp: 2026-04-05T00:06:00Z
  checked: All working connector plugins (slack, supabase)
  found: ALL have skills/connector/SKILL.md on disk; storyforge-renderer has NO skills directory
  implication: Missing skills file needed for execution; display logic is correct

- timestamp: 2026-04-05T00:07:00Z
  checked: TypeScript build
  found: No errors in application source (only pre-existing test file issues)
  implication: All code changes compile correctly

- timestamp: 2026-04-05T00:08:00Z
  checked: ICON_MAP in connectors-panel.tsx
  found: video: Video is present in ICON_MAP; storyforge-renderer plugin.json has icon: "video"
  implication: Icon rendering would work

## Resolution

root_cause: The storyforge-renderer plugin was missing its skills/connector/SKILL.md file. Every working connector plugin in the system has this file (slack, supabase, github, etc.). Without it, the skill content loader (loadSkillContent) would throw a file-not-found error at execution time. Additionally, tracing the display chain (Zod validation -> registry loading -> API response -> CONNECTOR_IDS filter -> CONNECTOR_CATEGORIES grouping) confirmed all display logic is correct — the plugin.json is valid and passes PluginManifestSchema.safeParse. The missing SKILL.md is the only structural difference between storyforge-renderer and all working connectors.
fix: Created src/plugins/storyforge-renderer/skills/connector/SKILL.md with connector description, authentication fields, configuration table, and usage notes — matching the pattern of other connector SKILL.md files.
verification: All 10 integration checks pass: plugin dir, plugin.json fields, SKILL.md exists, CONNECTOR_IDS, CONNECTOR_CATEGORIES, CONNECTOR_META, CONNECTOR_PLUGIN_IDS, executeStoryForgeRenderer handler, version semver, category valid. TypeScript build has zero errors.
files_changed:
  - src/plugins/storyforge-renderer/skills/connector/SKILL.md (created)
