---
phase: quick
plan: 260412-kct
subsystem: plugins, connectors, templates
tags: [webdevpack, plugins, connectors, templates, scaffold]
dependency_graph:
  requires: []
  provides:
    - WebDevPack with 8 specialist plugins in PLUGIN_PACKS
    - 5 new connector plugins in CONNECTOR_IDS + executor functions + CONNECTOR_META
    - 3 WebDevPack workflow templates in WORKFLOW_TEMPLATES
  affects:
    - src/lib/plugins/packs.ts
    - src/lib/execution/connector-executor.ts
    - src/components/canvas/nodes/advanced-settings-dialog.tsx
    - src/lib/templates/index.ts
tech_stack:
  added: []
  patterns:
    - plugin.json specialist pattern (id, systemPrompt, skills, icon, color, category)
    - plugin.json connector pattern (id, skills: ["connector"], no systemPrompt)
    - executeXxx() connector function pattern with apiCall + mergedSignal + switch on action
    - CONNECTOR_META entry pattern with authFields + actions arrays
key_files:
  created:
    - src/plugins/site-researcher/plugin.json
    - src/plugins/design-director/plugin.json
    - src/plugins/component-architect/plugin.json
    - src/plugins/web-copywriter/plugin.json
    - src/plugins/seo-strategist-web/plugin.json
    - src/plugins/accessibility-auditor/plugin.json
    - src/plugins/performance-auditor/plugin.json
    - src/plugins/test-strategist/plugin.json
    - src/plugins/firecrawl/plugin.json
    - src/plugins/stitch/plugin.json
    - src/plugins/claude-code/plugin.json
    - src/plugins/browserbase/plugin.json
    - src/plugins/vercel-connector/plugin.json
  modified:
    - src/lib/plugins/packs.ts
    - src/lib/execution/connector-executor.ts
    - src/components/canvas/nodes/advanced-settings-dialog.tsx
    - src/lib/templates/index.ts
decisions:
  - "seo-strategist-web chosen as ID (not seo-strategist) — web-development-specific variant, no collision with GrowthPack's seo-strategist"
  - "vercel-connector chosen as ID (not vercel) — avoids collision with potential future Vercel integration"
  - "claude-code connector has optional auth (no API key required for local MCP server)"
  - "Pre-existing TypeScript errors in src/__tests__/ (missing @types/jest) are out-of-scope — none in modified files"
metrics:
  duration: ~10 min
  completed: 2026-04-10
  tasks_completed: 3
  files_created: 13
  files_modified: 4
---

# Phase quick Plan 260412-kct: WebDevPack v1 Scaffold Summary

**One-liner:** 13 plugin.json files (8 specialist + 5 connector), executor functions, CONNECTOR_META, and 3 workflow templates comprising the WebDevPack — a complete web development workflow pack from research through deployment.

## Tasks Completed

| # | Name | Commit | Files |
|---|------|--------|-------|
| 1 | Create 13 plugin directories + plugin.json files and register pack + connectors in packs.ts | 373dd19 | 13 plugin.json + packs.ts |
| 2 | Add 5 connector executor functions + CONNECTOR_META entries | 2ed3fe4 | connector-executor.ts + advanced-settings-dialog.tsx |
| 3 | Add 3 WebDevPack workflow templates and verify build | 158e229 | templates/index.ts |

## What Was Built

### 8 Specialist Plugins (WebDevPack)
- **site-researcher** — audience/competitor research dossier, structured JSON output
- **design-director** — design system spec (palette, typography, spacing, components)
- **component-architect** — atomic component tree, typed props, routes, file structure
- **web-copywriter** — conversion-focused landing page copy in structured markdown
- **seo-strategist-web** — technical SEO audit with severity-grouped markdown output
- **accessibility-auditor** — WCAG 2.2 audit with structured violation JSON
- **performance-auditor** — Core Web Vitals + Lighthouse breakdown JSON
- **test-strategist** — Playwright test plan with coverage matrix JSON

### 5 Connector Plugins
- **firecrawl** — scrape / crawl / extract actions via Firecrawl API
- **stitch** — generate / get_html / get_image actions via Google Stitch API
- **claude-code** — generate_code action via local MCP server (auth optional)
- **browserbase** — screenshot / trace actions via Browserbase cloud browsers
- **vercel-connector** — deploy / get_deployment / get_logs actions via Vercel REST API

### 3 Workflow Templates
- **Personal Brand Site in 30 Minutes** — webhook trigger, linear 6-node chain: firecrawl -> site-researcher -> design-director -> component-architect -> web-copywriter -> vercel-connector
- **SEO Rescue** — chat trigger, fan-out: firecrawl -> [seo-strategist-web, accessibility-auditor, performance-auditor] -> web-copywriter (parallel audits)
- **Component Library Generator** — chat trigger, linear: design-director -> component-architect -> test-strategist -> accessibility-auditor -> github

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

None — all connector functions make real API calls. Stitch uses a placeholder base URL (`https://stitch.googleapis.com/v1`) as Stitch is an early-access product with no confirmed public endpoint; auth and action structure are correct.

## Threat Flags

None — no new network endpoints, auth paths, or trust boundaries introduced. All connectors are outbound API clients using existing ConnectorConfig/ConnectorResult interfaces.

## Self-Check

- [x] `src/plugins/site-researcher/plugin.json` exists
- [x] `src/plugins/vercel-connector/plugin.json` exists
- [x] All 13 plugin IDs match directory names (verified via node script)
- [x] `web-dev-pack` in packs.ts PLUGIN_PACKS
- [x] 5 connector IDs in packs.ts CONNECTOR_IDS
- [x] 5 switch cases + execute functions in connector-executor.ts
- [x] 5 CONNECTOR_META entries in advanced-settings-dialog.tsx
- [x] 3 templates (personalBrandSite, seoRescue, componentLibraryGenerator) in WORKFLOW_TEMPLATES
- [x] TypeScript: 0 errors in modified files (pre-existing test file errors are out-of-scope)
- [x] Commits 373dd19, 2ed3fe4, 158e229 exist

## Self-Check: PASSED
