# Vulpin Modular

## What This Is

An agentic visual scripting SaaS platform where each node is a full AI specialist — not a simple operation. Users chain domain-specialist agents (Marketing, Sales, Data Analyst, etc.) on a visual canvas, with AI-powered look-ahead intelligence filtering data between nodes. The platform targets technically savvy users ("vibe coders") who find tools like n8n too complex and need powerful AI workflows without writing code or JSON expressions.

## Core Value

Users can build sophisticated multi-agent AI workflows by wiring together specialist nodes on a visual canvas — each node is a complete AI agent with domain skills, commands, and tool connections — without touching code.

## Requirements

### Validated

(None yet — ship to validate)

### Active

- [ ] Visual hybrid canvas with drag-and-drop node placement (default linear, supports branching/parallel)
- [ ] Node component: each node represents a full AI specialist plugin with three selectors (Plugin, Skill, Model)
- [ ] JSON editor per node for advanced plugin/skill configuration
- [ ] AI-powered look-ahead intelligence that filters/summarizes data between nodes via LLM
- [ ] Hybrid execution engine: AI handles reasoning/decisions, deterministic steps run as code
- [ ] Plugin system based on markdown + JSON structure (skills, commands, MCP connectors)
- [ ] 4 built-in plugins for MVP: Marketing, Sales, Data Analyst, Productivity
- [ ] Sidebar plugin library for browsing, searching, and dragging plugins onto canvas
- [ ] Global settings panel: BYOK API keys, default LLM models, connected accounts
- [ ] Workflow manager: save, load, duplicate workflows with version history
- [ ] Execution monitor: live view of running workflows, active nodes, data flow, logs
- [ ] Manual run trigger (click "Run")
- [ ] Chat interface trigger (conversational prompt routes to first node)
- [ ] Scheduled triggers (cron/timer)
- [ ] Webhook/event triggers (external events kick off workflows)
- [ ] User authentication and account management
- [ ] Hosted SaaS deployment
- [ ] Docker self-host option
- [ ] Multi-provider LLM support: OpenAI, Anthropic, Google, OpenRouter, HuggingFace, NVIDIA API

### Out of Scope

- Community plugin marketplace — defer until platform has traction
- Plugin Management Plugin (build-your-own) — post-MVP, requires stable plugin spec first
- Mobile app — web-first
- Real-time collaboration (multiple users editing same workflow) — v2
- Billing/subscription system — MVP is pre-revenue or invite-only

## Context

### Competitive Landscape
- **n8n**: Closest competitor — TypeScript/Vue.js, 400+ integrations, LangChain AI. But nodes are simple operations, not specialists. Requires JSON expressions, complex for target audience. Has security vulnerabilities (sandbox escape CVEs).
- **Kestra**: Java backend, YAML workflows, MCP integration, AI Copilot/Agents. Enterprise-focused, not targeting "vibe coders."
- **Node-RED**: Node.js, visual drag-and-drop, strong in IoT. Limited AI integration.

### Key Differentiators
1. **Nodes are specialists, not operations** — each node contains an entire AI agent with skills, commands, and tool connections (vs n8n's simple function nodes)
2. **AI-powered look-ahead** — LLM filters/summarizes data between nodes, reducing noise and token waste
3. **No code exposure** — plugin structure is markdown + JSON, no TypeScript classes or execute() methods
4. **Domain-specific plugins** — Marketing, Sales, Data Analyst, etc. with pre-wired tool connections (HubSpot, Canva, Snowflake, etc.)

### Existing Assets
- Plugin specifications in `docs/cowork-plugins/` — Marketing, Sales, Data Analyst, Customer Support, Productivity, Finance/Accounting, Legal, Bio Research, Enterprise Search, Product Management, Plugin Management
- Visual scripting competitive research in `docs/visual-scripting-research.pdf`
- Architecture discussion transcription in `docs/Modular_SaaS_Architecture.md`
- Initial development plan in `docs/Development_Plan.md`
- Marketing node UI mockup in `docs/marketing-node.png`

### Plugin Architecture (from cowork-plugins)
Each plugin is file-based:
- `plugin.json` — manifest (name, version, author)
- `.mcp.json` — tool connections
- `commands/` — explicit slash commands user triggers
- `skills/` — domain knowledge AI draws on automatically

A plugin = Skills (auto-activated domain knowledge) + Commands (explicit actions) + Connectors (MCP tool wiring). The plugin makes the AI a specialist for a specific role.

### Node UI Anatomy
- **JSON button** (top-left): edit plugin/skill JSON configuration
- **Settings gear** (top-right): advanced node settings
- **IN port** (left): incoming data from previous node
- **OUT port** (right): outgoing data to next node
- **Look-ahead ports** (hidden): bottom-right outgoing, top-left receiving — AI intelligence layer between nodes
- **Three tabs** (bottom): Plugin selector | Skill selector | Model selector (BYOK from settings)

## Constraints

- **Timeline**: 2-week MVP — aggressive, requires ruthless scope prioritization
- **Execution model**: Hybrid — AI for reasoning/decisions, code for deterministic steps (API calls, data transforms)
- **Deployment**: Must support both hosted SaaS and Docker self-host from launch
- **LLM Provider**: BYOK (Bring Your Own Key) — provider-agnostic, user configures in settings
- **Plugin format**: Markdown + JSON files, no compiled code — must remain accessible to non-developers

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Nodes are full AI specialists, not simple operations | Core differentiator from n8n — chain agents, not functions | — Pending |
| AI-powered look-ahead (not schema-based) | Smarter filtering justifies latency/cost trade-off for the target audience | — Pending |
| Hybrid execution (AI + deterministic code) | Pure AI is slow/expensive for simple steps; pure code loses the AI advantage | — Pending |
| Both SaaS and self-host from day one | Maximizes addressable market; Docker makes self-host feasible | — Pending |
| BYOK model selection | Avoids provider lock-in; users bring their own API keys | — Pending |
| 4 MVP plugins (Marketing, Sales, Data Analyst, Productivity) | Covers broadest use cases while keeping scope manageable | — Pending |
| Hybrid canvas (linear default + branching) | Clean UX for simple flows, flexibility for power users | — Pending |

---
*Last updated: 2026-02-24 after initialization*
