# Anthropic Knowledge-Work-Plugins — Research Findings

## Context

Exploring https://github.com/anthropics/knowledge-work-plugins to understand how the official Claude Cowork plugin system actually works, what makes up a plugin, and how this informs Modular9's future marketplace (n8n community-node style, not programming-based).

---

## What Makes Up a Plugin (Verified from Repo)

**A plugin = Skills + Commands + MCP Connectors**

Each plugin is a self-contained folder with this exact structure:

```
plugin-name/
  .claude-plugin/
    plugin.json        <- Manifest (name, version, description, author)
  .mcp.json            <- MCP server connections (external tool wiring)
  skills/              <- Domain knowledge (auto-activated by Claude)
    skill-name/
      SKILL.md         <- Markdown with YAML frontmatter + detailed instructions
  commands/            <- Explicit /slash commands the user triggers
    command-name.md    <- Markdown with YAML frontmatter + execution instructions
  CONNECTORS.md        <- Documentation of available integrations
  README.md
  LICENSE
```

### The Three Layers

1. **Skills** (`skills/*/SKILL.md`) — Domain knowledge Claude draws on **automatically** when relevant. These are NOT triggered by the user. Claude activates them based on context. Each is a directory containing a `SKILL.md` file (200-400 lines of structured markdown with workflows, checklists, templates, examples).

2. **Commands** (`commands/*.md`) — Explicit **/slash actions** the user triggers. e.g., `/sales:forecast`, `/finance:journal-entry`. Each command file has YAML frontmatter with `description` and `argument-hint`, then markdown instructions for how Claude executes it. Commands often reference and use skills internally.

3. **Connectors** (`.mcp.json`) — MCP server URLs for external tools. These wire Claude to real services like HubSpot, Slack, Snowflake, Jira, etc. Each connector is an HTTP MCP endpoint.

### So to answer the question: Is a plugin just skills?

**No — but skills are the core.** A plugin is a combination of:
- Skills (passive knowledge — always available)
- Commands (active actions — user-triggered)
- Connectors (external tool access — MCP wiring)

Skills are the foundation — they define what the plugin *knows*. Commands define what the plugin *does on demand*. Connectors define what external tools the plugin can *reach*.

---

## plugin.json Format (Simple Manifest)

```json
{
  "name": "sales",
  "version": "1.1.0",
  "description": "Prospect, craft outreach, and build deal strategy faster...",
  "author": { "name": "Anthropic" }
}
```

That's it. No skill lists, no icon, no color. Just name + version + description + author. Much simpler than Modular9's current schema which includes `id`, `icon`, `color`, `skills[]`, and `mcp[]`.

**No `marketplace.json` found in the repo** — marketplace metadata would be a separate concern.

---

## Modular9 Extensions (modular9.json)

Modular9 adds its own metadata alongside the Anthropic standard:

```json
{
  "id": "sales",
  "icon": "handshake",
  "color": "#22c55e",
  "category": "knowledge-work"
}
```

- `id` — unique slug used for routing and registry
- `icon` — Lucide icon name (mapped in `plugin-library.tsx` and specialist node)
- `color` — hex color for sidebar card and node header strip
- `category` — one of: `knowledge-work`, `financial-services`, `frontend-design`, `code-quality`, `backend-devops`, `integrations`

---

## All Plugins in the Anthropic Repo (17 directories)

| # | Plugin | Skills | Commands | MCP Connectors |
|---|--------|--------|----------|----------------|
| 1 | productivity | task-management, memory-management, dashboard.html | start, update | Slack, Notion, Asana, Linear, Atlassian, M365, Monday, ClickUp, Google Calendar, Gmail |
| 2 | sales | account-research, call-prep, competitive-intelligence, create-an-asset, daily-briefing, draft-outreach | call-summary, forecast, pipeline-review | HubSpot, Close, Clay, Zoominfo, Notion, Atlassian, Fireflies, M365, Apollo, Outreach, Google Calendar, Gmail, SimilarWeb |
| 3 | customer-support | customer-research, escalation, knowledge-management, response-drafting, ticket-triage | (commands exist) | Intercom, HubSpot, Guru, Jira, Notion, Slack |
| 4 | product-management | competitive-analysis, feature-spec, metrics-tracking, roadmap-management, stakeholder-comms, user-research-synthesis | write-spec, roadmap-update, stakeholder-update, sprint-planning, competitive-brief, synthesize-research, metrics-review | Linear, Amplitude, Pendo, Intercom, Fireflies |
| 5 | marketing | brand-voice, campaign-planning, competitive-analysis, content-creation, performance-analytics | draft-content, brand-review, campaign-plan, seo-audit, performance-report, email-sequence, competitive-brief | Canva, HubSpot, Amplitude, Ahrefs, Klaviyo, Figma |
| 6 | legal | canned-responses, compliance, contract-review, legal-risk-assessment, meeting-briefing, nda-triage | (commands exist) | Box, Egnyte, Jira, M365, Slack |
| 7 | finance | audit-support, close-management, financial-statements, journal-entry-prep, reconciliation, variance-analysis | journal-entry, income-statement, reconciliation, sox-testing, variance-analysis | Snowflake, Databricks, BigQuery, Slack, M365, Google Calendar, Gmail |
| 8 | data | data-context-extractor, data-exploration, data-validation, data-visualization, interactive-dashboard-builder, sql-queries, statistical-analysis | (commands exist) | Snowflake, Databricks, BigQuery, Hex, Amplitude |
| 9 | enterprise-search | knowledge-synthesis, search-strategy, source-management | (commands exist) | Slack, Notion, Guru, Atlassian, Asana, M365, Google Calendar, Gmail |
| 10 | bio-research | instrument-data-to-allotrope, nextflow-development, scientific-problem-selection, scvi-tools, single-cell-rna-qc | (commands exist) | (domain-specific) |
| 11 | design | (standard structure) | (commands exist) | (design tools) |
| 12 | engineering | (standard structure) | (commands exist) | (dev tools) |
| 13 | human-resources | (standard structure) | (commands exist) | (HR tools) |
| 14 | operations | (standard structure) | (commands exist) | (ops tools) |
| 15 | cowork-plugin-management | cowork-plugin-customizer, create-cowork-plugin | (commands exist) | Any MCP-compatible tool |
| 16 | partner-built/ | Contains: apollo, brand-voice, common-room, slack | — | — |

---

## Modular9 Implementation Status

### What's aligned with Anthropic format

| Aspect | Anthropic Standard | Modular9 Status |
|--------|-------------------|---------------|
| Manifest location | `.claude-plugin/plugin.json` | Aligned (all 45 plugins) |
| Skill format | `skills/skill-name/SKILL.md` | Aligned (148 skills) |
| Commands | `commands/*.md` | Aligned (financial services plugins have commands) |
| MCP config | `.mcp.json` | Aligned (declared for plugins with connectors) |

### What Modular9 adds

| Extension | Purpose |
|-----------|---------|
| `modular9.json` | UI metadata (icon, color, category) |
| Category system | 6 categories for sidebar grouping |
| Dual-format registry | Loads both Anthropic-aligned and legacy formats |
| `loadAllSkillsContent()` | Combines all skills into single LLM system prompt |

### Current execution status

| Layer | Status | Details |
|-------|--------|---------|
| Skills (knowledge) | **Working** | LLM receives full domain expertise during execution |
| Commands (actions) | **Scaffolded** | Files loaded by registry, no execution UI yet |
| MCP connectors (tools) | **Declared** | `.mcp.json` files exist, no MCP server execution yet |

---

## Implications for Modular9 Marketplace (n8n Community Node Style)

Key observations:
1. Plugins are **entirely file-based** (markdown + JSON) — no code, no infrastructure, no build steps
2. This makes them perfect for a marketplace: download a folder, it works
3. The `cowork-plugin-management` plugin is the meta-plugin for creating/customizing/forking plugins
4. `partner-built/` shows the beginning of a community ecosystem (Apollo, Common Room, Slack have contributed plugins)
5. No `marketplace.json` exists in the Anthropic repo — marketplace metadata would need to be designed separately
