# Vulpin Modular — Plugin Abilities (Cowork Vision)

Analysis of each plugin's full abilities as defined by the Anthropic cowork plugin reference images. These images represent the **complete vision** — skills + commands + MCP connectors working together.

> **Source images:** `docs/cowork-plugins/*.png`
> **See also:** `docs/plugins/PLUGIN-SKILLS.md` for the current skill-level implementation details

---

## What Are Plugins?

**"Baskets of superpowers for Claude"** — A plugin is a bundle of three things:

1. **Skills** — Domain knowledge Claude draws on automatically (e.g., Codebase Analysis, Financial Modeling, Legal Research). These fire without the user explicitly invoking them.
2. **Commands** — Explicit slash-actions you trigger (e.g., `/summarize_meeting`, `/fix_bug`, `/deploy`, `/create_report`, `/translate`).
3. **Connectors** — Wires to external tools via MCP (e.g., CRM Integration, Database Access, Project Management Tool Link).

The plugin makes Claude a **SPECIALIST for a specific role** — the skills, commands, and connectors combine into a single "basket of superpowers" that transforms Claude into a domain expert.

---

## Plugin Structure

**"Just markdown files — no code required"**

```
plugin-name/
  .claude-plugin/
    plugin.json      -> Manifest (name, version, author)
    .mcp.json        -> Tool connections
  commands/          <- Slash commands you invoke
    /call-summary.md
    /forecast.md
  skills/            <- Domain knowledge (auto-activated)
    account-research/
      SKILL.md
    call-prep/
      SKILL.md
```

**Key Points:**
- Everything is **FILE-BASED** (markdown + JSON) — no code, no infrastructure, no build steps
- **Skills fire AUTOMATICALLY** when relevant context is detected
- **Commands are EXPLICIT** actions the user triggers with `/slash`
- The distinction matters: skills = passive knowledge, commands = active invocation

---

## 1. Customer Support Plugin

**Tagline:** *"Triage, respond, escalate — faster"*

**Full Workflow:**
1. **Ticket Arrives** -> **Triage & Prioritize** into 4 buckets: P1-Critical, P2-High, P3-Medium, P4-Low
2. **Response Path:** Research Answer (multi-source from KB, Docs, Previous Tickets) -> Draft Response (professional tone via AI) -> Send
3. **Escalation Path:** Escalate (full context package) -> Engineering / Tier 3
4. **Knowledge Capture:** Document for KB (article creation) -> Searchable KB Article

**Commands:**
- `/triage` — Auto-categorize priority, route to correct tier, draft initial response (e.g., "P2-High, route to Tier 2, draft initial response")
- `/escalate` — Package full context for engineering handoff
- `/kb-article` — Turn a resolved issue into a searchable knowledge base doc

**Connected Tools:** Intercom, HubSpot, Guru, Jira, Notion, Slack

**What it does:** End-to-end ticket lifecycle automation. A ticket comes in, the plugin triages it by severity, researches an answer by pulling from multiple sources (KB, previous tickets, docs), drafts a response in the right professional tone, and if it can't be resolved, packages a complete escalation brief for engineering. After resolution, it writes a KB article so the same issue doesn't require a human next time. It's a complete support ops automation layer.

---

## 2. Sales Plugin

**Tagline:** *"Research, prep, close — on autopilot"*

**4-Stage Pipeline:**
1. **Prospecting & Research** — Prospect research & outreach drafting. Drafts outreach that's actually personalized (research-first, not template-spam)
2. **Call Prep & Engagement** — Call prep with full account context, competitive intelligence briefing
3. **Deal Management & Closing** — Pipeline review & forecasting, log summaries, track pipeline health
4. **Follow-Up & Growth** — Draft follow-up sequences, maintain deal momentum

**Commands:**
- `/forecast` — Weighted projections with best/likely/worst scenarios
- `/call-summary` — Extract action items from a call transcript, auto-draft follow-up

**Connected Tools:** HubSpot, Close, Clay, Zoominfo, Fireflies, Slack

**What it does:** Full B2B sales cycle automation. It starts by researching prospects and writing personalized outreach (not generic templates). Before calls, it builds full account briefs with competitive landscape. During pipeline management, it runs weighted forecasting across scenarios. After calls, it extracts action items from transcripts and generates follow-ups. The HubSpot MCP means it could pull live CRM data into all of this.

---

## 3. Productivity Plugin

**Tagline:** *"Your AI colleague that remembers everything"*

**Core Abilities:**
1. **Task Management via TASKS.md** — Manages tasks in a persistent markdown file
2. **Workplace Memory** — Claude learns your shorthand, remembers context across interactions
3. **Visual HTML Dashboard** — Board view showing task status and what Claude knows
4. **Morning Sync & Triage** — Daily briefing of what needs attention

**How It Works:** Claude learns your shorthand -> Manages tasks -> Syncs with tools -> Dashboard shows status

**Key Use Cases:**
- "Ask Todd to do the PSR for Oracle" -> Claude knows who Todd is, what a PSR is, which deal is Oracle — it understands your team's shorthand
- `/update` — Scans email, calendar, chat for action items
- Dashboard = board view + what Claude knows about each item

**Connected Tools:** Slack, Notion, Asana, Linear, Jira, Microsoft 365

**What it does:** A persistent AI assistant that remembers everything about your team, projects, and workflows. It tracks tasks, remembers context between sessions (workplace memory), generates morning briefings calibrated to actual available time, and syncs across all your productivity tools. The killer feature is contextual awareness — it knows your team members, your acronyms, your deal names.

---

## 4. Product Management Plugin

**Tagline:** *"Specs, roadmaps, stakeholder updates — done"*

**Full Workflow:**
1. **Problem Statement** -> **Feature Specs & PRDs** -> **Roadmap Planning & Prioritization** (Q1-Q4 timeline with High/Medium/Low priority sorting) -> **Stakeholder Update Generation** -> **Stakeholders & Team** (informed, aligned, updated)
2. **User Research Synthesis** feeds into the problem statement
3. **Competitive Analysis** feeds into roadmap prioritization

**Commands:**
- `/write-spec "Add SSO for enterprise"` — Generates a full PRD with requirements from a one-line description
- `/synthesize-research` — Extract themes from 8 interview transcripts
- `/stakeholder-update` — Weekly exec summary auto-generated

**Connected Tools:** Linear, Amplitude, Pendo, Intercom, Fireflies

**What it does:** Automates the entire PM workflow from research to stakeholder communication. Takes user research transcripts and synthesizes themes. Generates complete PRDs from feature descriptions. Manages roadmap prioritization across quarters. Auto-generates weekly stakeholder updates tailored by audience (exec vs engineering vs cross-functional). Connects to analytics (Amplitude, Pendo) for data-informed decisions.

---

## 5. Marketing Plugin

**Tagline:** *"Content, campaigns, brand — on point"*

**Circular Workflow:**
Brief -> Draft Content -> **Brand Review** (central hub, brand voice guardian) -> Content Drafting -> Campaign Calendar -> Performance Tracking -> Performance Reporting -> SEO Audits & Optimization -> back to Brief

**Commands:**
- `/draft-content` — Generates a 1200-word blog post with SEO subheadings
- `/brand-review` — Check any draft against your style guide
- `/campaign-plan` — 6-week launch plan with $25k budget allocation

**Connected Tools:** Canva, HubSpot, Amplitude, Ahrefs, Klaviyo, Figma

**What it does:** A complete marketing operations loop. Brand Review sits at the center of everything — all content passes through brand voice validation. Content drafting produces SEO-optimized long-form. Campaign planning handles multi-channel strategy with budget allocation. Performance tracking closes the loop so the next brief is informed by real data. The Ahrefs integration enables real SEO analysis, and Amplitude/HubSpot provide performance data.

---

## 6. Legal Plugin

**Tagline:** *"Contract review against YOUR playbook"*

**Core Flow:**
Incoming Contract -> Review vs. Playbook -> Flag Deviations -> Generate Redlines -> Track Vendor Agreements

**Commands:**
- `/review-contract` — Traffic light system: GREEN (OK), YELLOW (Review needed), RED (Risk)
- `/triage-nda` — Instant classification: Instant Approval / Needs Review / Escalate
- `/brief daily` — Morning summary of all pending requests and deadlines

**What It Does:**
- Contract review against your negotiation playbook
- NDA triage with GREEN/YELLOW/RED classification
- Compliance workflows (GDPR, CCPA)
- Templated responses for common legal requests
- Legal briefings for meetings

**Connected Tools:** Box, Egnyte, Jira, Microsoft 365, Slack

**What it does:** Automates legal ops by reviewing every incoming contract against your company's specific negotiation playbook (not generic rules). Flags deviations, generates redline suggestions, and tracks all vendor agreements. The NDA triage alone saves hours — standard NDAs get instant approval, edge cases get flagged for review. Daily briefings keep the legal team on top of deadlines. Compliance coverage spans GDPR and CCPA.

---

## 7. Finance & Accounting Plugin

**Tagline:** *"Month-end close, automated"*

**Sequential Flow:**
Close Checklist -> JE Prep -> Reconciliations -> Financial Statements -> Variance Analysis -> Audit Support

**What It Does:**
- Journal entry preparation (AP accruals, depreciation, prepaids, payroll)
- Account reconciliation (bank rec, GL to subledger, intercompany)
- Financial statement generation (Income Statement, Balance Sheet, Cash Flow)

**Key Use Cases:**
- Journal entry AP-accrual -> Generate A/P accrual entries automatically
- `/reconciliation cash` — Bank reconciliation with reconciling items identified
- `/variance-analysis revenue` — Revenue waterfall breakdown by component (price/volume/mix/timing/currency)

**Connected Tools:** Snowflake, Databricks, BigQuery, Microsoft 365, Slack

**What it does:** Automates the entire month-end close process from checklist through audit prep. Each step feeds the next — journal entries feed reconciliations, reconciliations feed financial statements, statements feed variance analysis, variance analysis feeds audit support. This is CPA-grade automation that understands GAAP/IFRS, ASC 606 revenue recognition, SOX 404 compliance, and proper three-way variance decomposition.

---

## 8. Data Analyst Plugin

**Tagline:** *"Query, visualize, validate — end to end"*

**6-Step Pipeline:**
Question -> Query Data Warehouse -> Analyze Results -> Visualize -> Validate -> Share

**Abilities:**
1. **SQL Query Writing (Any Dialect)** — PostgreSQL, BigQuery, Snowflake, Redshift
2. **Data Exploration & Profiling** — Register data sources, flag quality issues, suggest key dimensions
3. **Visualization Creation & Interactive Dashboard Building** — Chart selection matched to question type
4. **Analysis Validation Before Sharing** — Multi-dashboard with automated validation

**Commands:**
- `explore-data-source` — Register a data source, flag data quality issues, suggest key dimensions
- `/analyze` — "Monthly revenue by region, include trend + year-over-year"

**Connected Tools:** Snowflake, Databricks, BigQuery, Hex, Amplitude

**What it does:** Complete data analysis workflow from question to shareable insight. Writes production-quality SQL for any warehouse dialect. Profiles datasets for quality issues before analysis. Designs visualizations matched to the question type (not just default bar charts). Validates results before sharing to prevent bad data from reaching stakeholders. The PostgreSQL MCP enables direct query execution against live databases.

---

## 9. Enterprise Search Plugin

**Tagline:** *"One query, all your tools"*

**Flow:**
Natural language query -> Search across chat, email, docs, wikis simultaneously -> Query decomposition per source -> Deduplicate & Synthesize answer with citations -> Daily/weekly activity digests

**Key Use Cases:**
- "What did we decide about API redesign?" -> Finds the Slack thread + email + doc and synthesizes them with citations
- `/digest --weekly` — Grouped summary of the week's activity with action items flagged
- "Who knows about Kubernetes?" -> Identifies experts from message history (Expert A, B, C)

**Connected Tools:** Slack, Notion, Guru, Jira, Asana, Microsoft 365

**What it does:** Unified search across every company tool. You ask a natural language question, and it simultaneously searches Slack, email, docs, wikis, and project trackers. It decomposes your query into source-specific searches, deduplicates results, and synthesizes a single answer with inline citations. The expert-finding feature analyzes message history to identify who has deep knowledge on any topic. Weekly digests provide an automated summary of what happened across all channels.

---

## 10. Plugin Management Plugin

**Tagline:** *"Build plugins for YOUR workflows"*

**Capabilities:**
1. **Create from scratch** — Build entirely new plugins
2. **Customize existing** — Fork and modify any existing plugin
3. **Adapt templates** — Start from templates and tailor to your needs

**Flow:** Define Workflow -> Create skills & commands -> Configure connectors -> Deploy to Team

**Key Use Cases:**
- Fork the productivity plugin, add your company's specific terms
- Create a custom plugin for a unique workflow
- Configure connectors for your specific tool stack

**Connected Tools:** Any MCP-compatible tool — integrate with your existing stack via MCP

**What it does:** The meta-plugin. This lets users create their own plugins without code — just markdown files and JSON config. You can fork existing plugins and customize them (e.g., adding company-specific terminology to the productivity plugin), build entirely new specialist roles from scratch, or adapt templates to match your team's workflows. Everything connects to external tools via MCP, so any tool with an MCP server becomes a potential connector.

---

## Implementation Status: Cowork Vision vs. Vulpin Current State

| Plugin | Image Vision (Commands + Connectors) | Vulpin Current State |
|--------|--------------------------------------|---------------------|
| **Customer Support** | `/triage`, `/escalate`, `/kb-article` + Intercom, HubSpot, Guru, Jira, Notion, Slack | 5 skills (system prompts), no commands, no MCP connectors |
| **Sales** | `/forecast`, `/call-summary` + HubSpot, Close, Clay, Zoominfo, Fireflies, Slack | 4 skills + HubSpot MCP declared (not wired) |
| **Productivity** | `/update`, TASKS.md, dashboard + Slack, Notion, Asana, Linear, Jira, M365 | 3 skills + Linear/Notion MCP declared (not wired) |
| **Product Management** | `/write-spec`, `/synthesize-research`, `/stakeholder-update` + Linear, Amplitude, Pendo, Intercom, Fireflies | 6 skills, no commands, no MCP connectors |
| **Marketing** | `/draft-content`, `/brand-review`, `/campaign-plan` + Canva, HubSpot, Amplitude, Ahrefs, Klaviyo, Figma | 4 skills + Google Analytics MCP declared (not wired) |
| **Legal** | `/review-contract`, `/triage-nda`, `/brief daily` + Box, Egnyte, Jira, M365, Slack | 6 skills, no commands, no MCP connectors |
| **Finance & Accounting** | `/reconciliation`, `/variance-analysis` + Snowflake, Databricks, BigQuery, M365, Slack | 6 skills, no commands, no MCP connectors |
| **Data Analyst** | `/analyze`, `explore-data-source` + Snowflake, Databricks, BigQuery, Hex, Amplitude | 4 skills + PostgreSQL MCP declared (not wired) |
| **Enterprise Search** | `/digest --weekly`, expert finding + Slack, Notion, Guru, Jira, Asana, M365 | 3 skills, no commands, no MCP connectors |
| **Plugin Management** | Create/customize/fork plugins, deploy to team | **Not implemented** — planned for community/custom plugin feature |

### What's Built (Skills Layer)
- 13 plugins, 65 skills — each skill is a specialist LLM system prompt
- 4 MCP server declarations in manifests (HubSpot, Linear+Notion, Google Analytics, PostgreSQL)
- Skills are loaded at runtime and injected as system prompts into the LLM gateway

### What's Next (Commands + Connectors)
- Slash commands per plugin (the `/triage`, `/forecast`, `/analyze` etc. shown in images)
- Live MCP tool execution (wiring the declared MCP servers to actual tool calls)
- Plugin Management (custom/community plugin creation and deployment)
- Additional MCP connectors per plugin (Intercom, Jira, Slack, etc.)

---

*Source: Anthropic cowork plugin reference images in `docs/cowork-plugins/`*
*Last updated: 2026-03-11*
