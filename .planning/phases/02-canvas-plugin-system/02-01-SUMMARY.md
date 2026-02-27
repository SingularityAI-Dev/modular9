---
phase: 02-canvas-plugin-system
plan: "01"
subsystem: api
tags: [zod, plugin-system, filesystem, next-api, typescript]

# Dependency graph
requires:
  - phase: 01-foundation
    provides: Next.js app shell, TypeScript config, project structure

provides:
  - PluginManifestSchema (Zod v4 strict validation for plugin.json manifests)
  - SkillDefinition type for Phase 3 agent runner
  - 4 MVP plugin directories with 15 substantive skill markdown files
  - GET /api/plugins endpoint returning validated plugin array
  - loadPlugins() server-side registry with graceful error handling
  - loadSkillContent() for Phase 3 skill injection

affects:
  - 02-02-canvas (plugin data source for plugin library sidebar)
  - 02-03 (workflow persistence uses plugin IDs)
  - 03-agent-runner (loadSkillContent() used to inject skill prompts)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Zod z.strictObject() for strict plugin manifest validation (rejects unknown keys)"
    - "fs.promises.readdir with withFileTypes for server-side directory traversal"
    - "process.cwd() + path.join() for reliable Next.js plugin path resolution"
    - "Graceful registry pattern: invalid plugins logged and skipped, never crash"
    - "Skill markdown format: YAML frontmatter (name, description) + markdown body as LLM system prompt"

key-files:
  created:
    - src/types/plugin.ts
    - src/lib/plugins/registry.ts
    - src/app/api/plugins/route.ts
    - src/plugins/marketing/plugin.json
    - src/plugins/sales/plugin.json
    - src/plugins/data-analyst/plugin.json
    - src/plugins/productivity/plugin.json
    - src/plugins/marketing/skills/content-drafting.md
    - src/plugins/marketing/skills/campaign-planning.md
    - src/plugins/marketing/skills/brand-review.md
    - src/plugins/marketing/skills/seo-audit.md
    - src/plugins/sales/skills/prospecting.md
    - src/plugins/sales/skills/call-prep.md
    - src/plugins/sales/skills/deal-management.md
    - src/plugins/sales/skills/follow-up.md
    - src/plugins/data-analyst/skills/query-writing.md
    - src/plugins/data-analyst/skills/data-profiling.md
    - src/plugins/data-analyst/skills/visualization.md
    - src/plugins/data-analyst/skills/validation.md
    - src/plugins/productivity/skills/task-management.md
    - src/plugins/productivity/skills/workplace-memory.md
    - src/plugins/productivity/skills/morning-sync.md
  modified:
    - next.config.ts

key-decisions:
  - "outputFileTracingIncludes is a top-level NextConfig property (not inside experimental) in Next.js 16 — plan specified experimental but type definitions required top-level"
  - "loadSkillContent() regex parses YAML frontmatter with no external dependency (avoids adding yaml/gray-matter to bundle)"
  - "Registry uses safeParse() not parse() so invalid plugins are skipped gracefully without crashing the API route"
  - "Skill content is 100-200 words of substantive domain-specific system prompt text ready for Phase 3 LLM injection"

patterns-established:
  - "Plugin manifest: id + name + description + version (semver) + icon (lucide name) + color (hex) + skills (basenames) + optional mcp stubs"
  - "Skill files: YAML frontmatter with name/description, markdown body is the complete LLM system prompt"
  - "Server-only modules in src/lib/ never imported in use client files"
  - "API routes that serve static content require no auth"

requirements-completed: [PLUG-01, PLUG-02, PLUG-03, PLUG-04, PLUG-05, MPLG-01, MPLG-02, MPLG-03, MPLG-04, MPLG-05]

# Metrics
duration: 7min
completed: 2026-02-27
---

# Phase 2 Plan 01: Plugin System Foundation Summary

**Zod-validated plugin registry with GET /api/plugins serving 4 MVP plugins (15 skill files) via filesystem loader with graceful error handling**

## Performance

- **Duration:** 7 min
- **Started:** 2026-02-27T19:45:49Z
- **Completed:** 2026-02-27T19:52:49Z
- **Tasks:** 2
- **Files modified:** 23

## Accomplishments
- PluginManifestSchema using Zod v4 z.strictObject() — rejects unknown keys at validation time per PLUG-01
- 4 MVP plugin directories (marketing, sales, data-analyst, productivity) with 15 skill markdown files containing substantive LLM system prompts
- Server-side registry (loadPlugins + loadSkillContent) with graceful invalid plugin skipping
- GET /api/plugins endpoint verified returning exactly 4 plugins with correct skill counts
- next.config.ts updated with outputFileTracingIncludes for Docker production compatibility

## Task Commits

Each task was committed atomically:

1. **Task 1: Create plugin types, Zod schema, and 4 MVP plugin directories** - `512fa24` (feat)
2. **Task 2: Build plugin registry and API route** - `0a89da6` (feat)

## Files Created/Modified
- `src/types/plugin.ts` - PluginManifestSchema (Zod strict), PluginManifest type, SkillDefinition type
- `src/lib/plugins/registry.ts` - loadPlugins() and loadSkillContent() server-only registry
- `src/app/api/plugins/route.ts` - GET handler returning NextResponse.json(plugins)
- `next.config.ts` - outputFileTracingIncludes for /api/plugins route
- `src/plugins/marketing/plugin.json` - Marketing plugin manifest
- `src/plugins/sales/plugin.json` - Sales plugin manifest
- `src/plugins/data-analyst/plugin.json` - Data Analyst plugin manifest
- `src/plugins/productivity/plugin.json` - Productivity plugin manifest
- 15 skill markdown files in src/plugins/*/skills/ with YAML frontmatter and substantive system prompts

## Decisions Made
- `outputFileTracingIncludes` is a top-level `NextConfig` property in Next.js 16, not nested inside `experimental` — plan was slightly inaccurate, type definitions required top-level placement
- `loadSkillContent()` parses YAML frontmatter via regex split on `---` with no external dependency (no gray-matter or js-yaml added)
- Registry uses `safeParse()` not `parse()` so any invalid plugin.json is logged and skipped, never crashing the API route

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Moved outputFileTracingIncludes to top-level NextConfig**
- **Found during:** Task 2 (next.config.ts update)
- **Issue:** Plan specified `experimental.outputFileTracingIncludes` but Next.js 16 type definitions define this property at the top-level `NextConfig` level, not inside `experimental`. TypeScript error: `Object literal may only specify known properties, and 'outputFileTracingIncludes' does not exist in type 'ExperimentalConfig'`
- **Fix:** Moved property to top-level `nextConfig` object
- **Files modified:** next.config.ts
- **Verification:** `npx tsc --noEmit` passes with zero errors
- **Committed in:** 0a89da6 (Task 2 commit)

---

**Total deviations:** 1 auto-fixed (1 type correction)
**Impact on plan:** Minor config placement correction. Same functionality, correct TypeScript types.

## Issues Encountered
- Existing Next.js dev server with `.next/dev/lock` prevented starting a second instance. Started fresh server on port 3099 after killing the old process. API verification passed successfully.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Plugin type system is in place for all Phase 2 plans (canvas UI, sidebar, node configuration)
- 15 skill files are ready for Phase 3 agent runner to load via loadSkillContent()
- GET /api/plugins is the data source for the canvas plugin library sidebar (Plan 02-03+)
- No blockers for next plans

## Self-Check: PASSED

- FOUND: src/types/plugin.ts
- FOUND: src/lib/plugins/registry.ts
- FOUND: src/app/api/plugins/route.ts
- FOUND: src/plugins/marketing/plugin.json
- FOUND: src/plugins/productivity/skills/morning-sync.md
- FOUND: commit 512fa24 (Task 1)
- FOUND: commit 0a89da6 (Task 2)

---
*Phase: 02-canvas-plugin-system*
*Completed: 2026-02-27*
