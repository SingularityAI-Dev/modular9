# Feature Research

**Domain:** Agentic visual scripting / AI workflow SaaS platform
**Researched:** 2026-02-24
**Confidence:** MEDIUM — competitive analysis based on multiple public sources; product-specific claims verified across 3+ sources

---

## Feature Landscape

### Table Stakes (Users Expect These)

Features that every workflow builder in this category provides. Missing these makes the product feel broken or incomplete. Users don't give credit for having them — they penalize for missing them.

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Visual drag-and-drop canvas | Every competitor (n8n, Dify, Flowise, LangFlow, Gumloop) has this — it's the defining trait of the category | MEDIUM | Must feel fluid; clunky canvas is a deal-breaker. Linear default + branching covers most needs. |
| Node-based workflow composition | Users expect to wire components together visually, not write YAML or JSON by hand | MEDIUM | IN/OUT port model is the standard mental model across all tools |
| Manual run trigger | Debug-first workflow: click a button to test | LOW | Required before any automation triggers; without it there's no testability |
| Save and load workflows | Users cannot lose work; persistence is a baseline expectation | LOW | Must support at least save/load; version history is a differentiator |
| Basic execution log / run history | When a workflow fails users need to know which node failed and why | MEDIUM | Dify, n8n, Flowise all provide this; Dify's per-node logging is the current high bar |
| Multiple trigger types | Manual, scheduled (cron), and webhook are the baseline trio | MEDIUM | n8n documents 6 trigger types; missing webhook means can't receive external events |
| LLM provider connectivity | Workflows without an LLM attached are just automation tools | LOW | At minimum: OpenAI. Multi-provider is differentiating but single-provider is table stakes. |
| Self-host option | The technically savvy target audience expects Docker deploy as a trust/control signal | MEDIUM | n8n, Dify, Flowise all support Docker self-host. Absence here is a trust issue for the ICP. |
| User authentication | Login, account, session management | MEDIUM | No SaaS ships without auth; Supabase Auth simplifies this |
| Error visibility | When a node fails, users must see what failed and why — raw or human-readable | MEDIUM | n8n pain point: errors point to raw API stack traces. Modular9 should surface human-readable errors |
| Basic node configuration | Users expect to click a node and configure its parameters without writing code | LOW | Three-selector model (Plugin / Skill / Model) fulfills this for Modular9's architecture |
| Integration with at least one external tool per domain | Users expect Marketing nodes to connect to marketing tools, not be generic | HIGH | Domain-specific connectors (HubSpot, Canva, Snowflake) are load-bearing for specialist plugins |

### Differentiators (Competitive Advantage)

Features that set Modular9 apart. Users don't arrive expecting these — but they become the reason users stay and evangelize.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Nodes as full AI specialists (not operations) | n8n nodes do one thing (HTTP request, transform). Modular9 nodes ARE an agent — with skills, commands, memory, and tool wiring baked in. Fundamentally different mental model. | HIGH | The core product bet. Each node is a plugin with Skills + Commands + MCP connectors. Must be clear in the UI. |
| AI look-ahead between nodes | LLM filters and summarizes what the next node actually needs from the previous node's output — reduces noise, reduces token waste, makes flows more reliable | HIGH | No competitor offers this. Closest analogs are "reasoning panels" (Make.com) or field extraction (n8n) — neither is LLM-driven look-ahead. Latency cost must be acceptable. |
| Plugin-as-markdown+JSON (no compiled code) | Plugin authors write markdown skills + JSON connectors, not TypeScript classes. Vastly lower barrier than n8n's custom node SDK or Flowise's LangChain wrappers. | MEDIUM | This makes the plugin spec auditable, human-readable, and AI-generatable. Strong moat once the spec is stable. |
| BYOK multi-provider LLM selection per node | Users can assign a different model to each node (GPT-4o for analysis, Claude for writing, Gemini for cost). AgenticFlow, JetBrains already offer BYOK; per-node selection is rare. | MEDIUM | Provider-agnostic from day one. OpenAI, Anthropic, Google, OpenRouter, HuggingFace, NVIDIA API. |
| Chat interface trigger | Users type a conversational prompt that routes to the first node — not just a button click or webhook. Feels like talking to a specialist team, not running a script. | MEDIUM | Dify has this; n8n has a Chat Trigger node. Modular9's version routes through plugin-aware first node. |
| Domain-specialist plugins with pre-wired tool connections | Marketing plugin ships already knowing about Canva, HubSpot, Buffer — users don't wire up 50 integrations first. The specialist comes ready to work. | HIGH | 4 MVP plugins (Marketing, Sales, Data Analyst, Productivity) each pre-wired. This is the "ready for work out of the box" claim. |
| Hybrid execution engine (AI reasoning + deterministic code) | Pure AI pipelines are slow and expensive for simple steps. Pure code loses intelligence. Modular9 routes: reasoning/decisions through LLM, deterministic steps (API calls, transforms) through code. | HIGH | No visual builder explicitly markets this split. It's architectural but surfaces as speed and cost reliability to users. |
| Execution monitor with live data flow visualization | Real-time view of running nodes, what data is flowing, which node is active. Goes beyond logs — shows the workflow "thinking" in real time. | HIGH | Dify's 1.5.0 added node-level variable inspection. Modular9's version should show look-ahead activity and node state. |
| Sidebar plugin library with drag-to-canvas | Browse domain specialists, search, drag directly onto canvas. Faster than n8n's node search (which requires knowing what you want). | LOW | Discovery-first vs search-first. Target audience includes users who don't know the exact tool they need yet. |
| Plugin format supports AI generation | Because plugins are markdown+JSON, a user can ask an LLM to write them a plugin. This is a community growth flywheel. | MEDIUM | Post-MVP potential but architecture must support it from day one |
| Workflow template gallery | Start from proven patterns (e.g., "Marketing Campaign Pipeline", "Sales Lead Qualifier"). Reduces cold-start friction massively. | LOW | Template gallery is a community feature; MVP can ship 4 templates (one per plugin domain) |

### Anti-Features (Commonly Requested, Often Problematic)

Features that seem valuable but would slow the project, dilute focus, or harm the target user experience.

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| Real-time multi-user collaboration (Google Docs style) | Teams want to co-build workflows | Massive architectural complexity (CRDT/OT sync, conflict resolution, presence indicators). Doubles frontend complexity for a v1 feature that most users use solo anyway. | Support duplicate workflow + share by link. Teams work on their own copies. Explicitly deferred to v2. |
| Community plugin marketplace | Plugin ecosystem seems like a growth flywheel | Requires plugin review, versioning, security audit, abuse prevention infrastructure before plugin spec is stable. Building the marketplace before the spec solidifies creates technical debt. | Ship 4 curated plugins. Document the plugin spec openly. Let early adopters submit via GitHub. Marketplace is post-traction. |
| Plugin builder (GUI for creating plugins) | Power users want to build their own plugins without leaving the app | Plugin spec must stabilize before the builder can be built. Building the builder first creates a coupled system that's hard to refactor. | Document the markdown+JSON spec clearly. Let technical users author plugins in their editor. Plugin Management Plugin is post-MVP. |
| Billing and subscription system | Platform needs revenue | Pre-traction billing infrastructure is wasted complexity. Invite-only or free MVP lets product risk get resolved before business model risk. | Ship invite-only. Add billing in v1.x when you have validated users who want to pay. |
| Mobile app | Users want access anywhere | Canvas-based visual scripting requires precise mouse interaction — it's fundamentally a desktop task. Touch targets for node wiring are not solved by any competitor. | Responsive viewing of execution status (read-only) on mobile is enough. Full canvas is desktop-only. |
| Unlimited workflow complexity (any graph topology) | Power users want directed acyclic graphs, loops, parallel branches | Target audience is "vibe coders" who find n8n too complex. Unlimited topology = unlimited complexity. n8n's pain point is exactly this — too many branching paths that are hard to debug. | Linear default with optional branching (2-3 parallel tracks). Keep the mental model simple. Add loop support post-MVP when use cases justify it. |
| Self-hosted managed team accounts | Enterprises want on-prem with SSO | Enterprise auth (SAML, SCIM provisioning) is a 3-month feature on its own. MVP target is individual "vibe coders" not enterprise IT. | Ship single-user Docker self-host. Team features after product-market fit. |
| AI-generated complete workflows from natural language | "Just describe what you want and AI builds the workflow" | Sounds like the future but requires deeply understanding the plugin space, valid sequences, and user intent. Produces low-quality results that need heavy editing. Creates trust issues when generated flows fail silently. | AI assistance within nodes (e.g., help with prompt in a skill config) is valuable. Full auto-generation is premature optimization. |
| Built-in vector database / RAG pipeline | Data Analyst plugin users want to query their own documents | Adds database infrastructure (Qdrant, Weaviate, Pinecone) with embedding management, chunking, and retrieval tuning. Each is a product unto itself. | Data Analyst plugin can connect to external vector stores via MCP. Don't own the database layer — let users bring their own. |

---

## Feature Dependencies

```
[User Authentication]
    └──requires──> [All SaaS Features]

[Visual Canvas]
    └──requires──> [Node Component Architecture]
                       └──requires──> [Plugin System (markdown+JSON)]
                                          └──requires──> [MCP Connector Layer]

[AI Look-Ahead]
    └──requires──> [Node Component Architecture]
    └──requires──> [Multi-Provider LLM (BYOK)]
    └──enhances──> [Execution Monitor] (shows look-ahead activity in real-time)

[Execution Engine]
    └──requires──> [Node Component Architecture]
    └──requires──> [Trigger System]
    └──requires──> [Plugin System]

[Trigger System]
    └──requires──> [Execution Engine]
    ├── Manual Trigger (no deps)
    ├── Chat Trigger (requires Execution Engine + LLM)
    ├── Scheduled Trigger (requires cron infrastructure)
    └── Webhook Trigger (requires HTTP listener infrastructure)

[Execution Monitor]
    └──requires──> [Execution Engine]
    └──enhances──> [AI Look-Ahead] (visualizes look-ahead decisions)

[Workflow Manager (save/load/duplicate)]
    └──requires──> [User Authentication]
    └──requires──> [Visual Canvas]

[Plugin Library Sidebar]
    └──requires──> [Plugin System]
    └──enhances──> [Visual Canvas] (drag-to-canvas)

[BYOK Multi-Provider LLM]
    └──requires──> [User Authentication] (keys stored per user)
    └──required-by──> [AI Look-Ahead]
    └──required-by──> [Chat Trigger]
    └──required-by──> [Node Model Selector]

[Domain Plugins (Marketing, Sales, Data Analyst, Productivity)]
    └──requires──> [Plugin System]
    └──requires──> [MCP Connector Layer]

[4 MVP Plugins conflict-free — can be built in parallel]

[Docker Self-Host]
    └──requires──> [All core features working]
    └──enhances──> [Trust with ICP] (technically savvy users want self-host)
```

### Dependency Notes

- **Plugin System requires Node Component Architecture:** The three-selector model (Plugin/Skill/Model) only works if the node component can load and render plugin metadata. Build the node component first, then plug in plugins.
- **AI Look-Ahead requires BYOK LLM:** The look-ahead intelligence calls an LLM to filter/summarize inter-node data. Without a configured provider, look-ahead cannot function. BYOK settings must exist before look-ahead can be tested.
- **Execution Monitor requires Execution Engine:** The monitor visualizes state emitted by the engine. Build the engine execution events first; build the monitor as a consumer of those events. This decoupling enables the monitor to be added without touching engine logic.
- **Chat Trigger requires Execution Engine + LLM:** Chat trigger routes conversational input to the first node via the execution engine. Both must exist. Don't build the chat trigger before the engine runs at all.
- **Workflow Manager requires Auth:** Workflows saved per user. Without auth, saving is anonymous/fragile. Auth must come first.
- **All 4 MVP plugins are independent of each other** — they share the plugin spec but have no cross-plugin dependencies. They can be built in parallel across team members.

---

## MVP Definition

### Launch With (v1) — 2-Week MVP

Minimum viable product: validates the "nodes as specialists" concept and completes at least one end-to-end workflow.

- [x] Visual canvas with drag-and-drop node placement (linear default) — without this there is no product
- [x] Node component with Plugin / Skill / Model selectors + IN/OUT ports — core interaction model
- [x] Plugin system (markdown+JSON structure) — the plugin spec must exist for nodes to be meaningful
- [x] 4 built-in plugins: Marketing, Sales, Data Analyst, Productivity — each node must have a specialist to embody
- [x] Plugin library sidebar (browse + drag to canvas) — discovery without knowing the exact tool name
- [x] AI look-ahead between nodes (basic data filtering via LLM) — the primary differentiator; must ship even as v0.1
- [x] Manual run trigger — needed to test any workflow; debugging prerequisite
- [x] Execution engine: sequential node execution with data passing — the thing that makes it "run"
- [x] Execution monitor: which node is active, what data is flowing, run logs — can't debug without this
- [x] BYOK API key settings (OpenAI, Anthropic at minimum) — required for any LLM-powered node to function
- [x] Workflow save and load — users cannot lose their work
- [x] User authentication and account management — SaaS requires auth
- [x] Hosted SaaS deployment + Docker self-host option — both from day one per project constraints
- [x] Webhook trigger — required for "real" production workflows triggered by external events
- [x] Scheduled trigger — needed for autonomous, unattended operation
- [x] Chat interface trigger — conversational entry point; key differentiator

### Add After Validation (v1.x)

Features to add once core is working and users are providing feedback.

- [ ] Workflow version history with rollback — add when users report "I broke my workflow" complaints
- [ ] Workflow duplicate + template gallery — add when users start asking for starting points
- [ ] Additional LLM providers (Google, OpenRouter, HuggingFace, NVIDIA API) — add per user requests
- [ ] JSON editor per node (advanced plugin config) — add when power users request it; the three-selector covers most cases
- [ ] Branching/parallel execution paths — add when users need conditional logic or parallel agents
- [ ] Error retry logic on node failure — add when users report flaky webhook-triggered workflows
- [ ] Human-in-the-loop approval step — add when users need workflows that pause for human review

### Future Consideration (v2+)

Features to defer until product-market fit is established.

- [ ] Community plugin marketplace — defer until plugin spec is stable and adoption justifies review infrastructure
- [ ] Plugin builder / Plugin Management Plugin — defer until plugin spec solidifies
- [ ] Real-time multi-user collaboration — defer until team use cases are validated
- [ ] Billing and subscription system — defer until invite-only phase proves paying intent
- [ ] Mobile app (read-only execution status) — defer; canvas is inherently desktop
- [ ] AI-generated complete workflows from natural language — defer; quality bar too low for v1
- [ ] Enterprise SSO / SAML — defer; target is individual vibe coders not enterprise IT
- [ ] A2A protocol support (agent-to-agent inter-workflow communication) — defer; MCP is enough for v1

---

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| Visual canvas + drag-and-drop | HIGH | MEDIUM | P1 |
| Node component (Plugin/Skill/Model selectors) | HIGH | MEDIUM | P1 |
| Plugin system (markdown+JSON) | HIGH | MEDIUM | P1 |
| 4 MVP plugins | HIGH | HIGH | P1 |
| AI look-ahead between nodes | HIGH | HIGH | P1 |
| Manual run trigger | HIGH | LOW | P1 |
| Sequential execution engine | HIGH | HIGH | P1 |
| Execution monitor (live view) | HIGH | MEDIUM | P1 |
| BYOK API key settings | HIGH | LOW | P1 |
| Workflow save/load | HIGH | LOW | P1 |
| User authentication | HIGH | LOW | P1 |
| SaaS hosted deployment | HIGH | MEDIUM | P1 |
| Docker self-host | HIGH | LOW | P1 |
| Webhook trigger | MEDIUM | MEDIUM | P1 |
| Scheduled trigger | MEDIUM | LOW | P1 |
| Chat interface trigger | MEDIUM | MEDIUM | P1 |
| Plugin library sidebar | HIGH | LOW | P1 |
| Workflow version history | MEDIUM | MEDIUM | P2 |
| Workflow duplicate / templates | MEDIUM | LOW | P2 |
| Additional LLM providers (Google, OpenRouter, etc.) | MEDIUM | LOW | P2 |
| JSON editor per node | MEDIUM | LOW | P2 |
| Branching/parallel paths | MEDIUM | HIGH | P2 |
| Error retry logic | MEDIUM | MEDIUM | P2 |
| Human-in-the-loop approval | LOW | HIGH | P3 |
| Community plugin marketplace | HIGH | HIGH | P3 |
| Plugin builder GUI | MEDIUM | HIGH | P3 |
| Real-time collaboration | LOW | HIGH | P3 |
| Billing/subscription | HIGH | HIGH | P3 |
| AI workflow auto-generation | MEDIUM | HIGH | P3 |

**Priority key:**
- P1: Must have for 2-week MVP launch
- P2: Should have, add when core is working
- P3: Nice to have, future consideration

---

## Competitor Feature Analysis

| Feature | n8n | Dify | Flowise | Gumloop | Modular9 (planned) |
|---------|-----|------|---------|---------|-----------------|
| Visual drag-and-drop canvas | Yes (node-based) | Yes (infinite canvas) | Yes | Yes | Yes (linear default + branching) |
| Node = full AI specialist | No (operations/functions) | Partial (agent nodes exist) | Partial (LangChain agents) | No (task blocks) | YES — core differentiator |
| AI look-ahead between nodes | No | No | No | No | YES — core differentiator |
| Plugin format (no-code authoring) | TypeScript SDK required | Python SDK required | LangChain wrappers | Proprietary | Markdown + JSON — no code |
| Multi-provider LLM per node | Partial | Yes (node-level) | Yes | Yes (built-in keys) | Yes (BYOK per node) |
| Domain-specialist plugins | No (generic operations) | No (generic agents) | No (generic chains) | No | YES — Marketing, Sales, Data Analyst, Productivity |
| Manual trigger | Yes | Yes | Yes | Yes | Yes |
| Scheduled trigger | Yes | Yes | No | Yes | Yes |
| Webhook trigger | Yes | Yes | Yes | Yes | Yes |
| Chat trigger | Yes (Chat Trigger node) | Yes | Partial | Yes | Yes |
| Execution monitor / live logs | Yes (run logs) | Yes (per-node, v1.5.0) | Partial | Yes | Yes (+ look-ahead visualization) |
| Self-host (Docker) | Yes | Yes (complex: 12 containers) | Yes | No | Yes (single container target) |
| Version history | No (community requested) | Partial | No | No | Planned v1.x |
| Template gallery | Yes (community library) | Partial | No | Yes | Planned v1.x |
| Plugin marketplace | Yes (limited) | Yes (marketplace) | No | No | Post-traction (v2) |
| BYOK API keys | Yes | Yes | Yes | No (managed keys) | Yes |
| Human-in-the-loop | No (limited) | No | Partial (Flowise Agentflows) | No | Planned v2 |
| JSON configuration per node | Yes (required, pain point) | No | No | No | Optional (power user escape hatch) |
| Complexity level for target user | HIGH (too complex) | MEDIUM | MEDIUM-HIGH | LOW-MEDIUM | LOW (target) |

---

## Sources

- [n8n vs. Flowise: AI Agent Frameworks Comparison](https://oxylabs.io/blog/n8n-vs-flowise) — MEDIUM confidence, third-party analysis
- [Dify vs. n8n vs. Flowise: LLM Application Low-Code Platform Workflow Comparison](https://www.api2o.com/en/blog/lowcode-platform-compare-dify-n8n-flowise) — MEDIUM confidence, multi-platform comparison
- [Comparing Agentic AI Automation Tools: n8n | LangFlow | Flowise AI](https://www.intellisoft.com.sg/comparing-agentic-ai-automation-tools-n8n-langflow-flowise-ai.html) — MEDIUM confidence
- [The Best AI Agent Builders in 2026: A Complete Guide](https://www.relay.app/blog/best-ai-agent-builders) — MEDIUM confidence
- [Top 12 AI Workflow Platforms](https://www.vellum.ai/blog/top-ai-workflow-platform) — MEDIUM confidence (Vellum's own blog, slight bias)
- [Dify: Leading Agentic Workflow Builder](https://dify.ai/) — HIGH confidence (official)
- [n8n Chat Trigger node documentation](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-langchain.chattrigger/) — HIGH confidence (official docs)
- [AgenticFlow BYOK feature announcement](https://community.agenticflow.ai/t/8-bring-your-own-key-byok/29) — MEDIUM confidence
- [Human-in-the-loop in AI workflows: Meaning and patterns](https://zapier.com/blog/human-in-the-loop/) — MEDIUM confidence
- [n8n user experience pain points](https://www.activepieces.com/blog/n8n-alternatives-workflow-automation-tools) — MEDIUM confidence (competitor analysis, slight bias)
- [Top 9 AI Agent Frameworks as of February 2026](https://www.shakudo.io/blog/top-9-ai-agent-frameworks) — MEDIUM confidence
- [7 Agentic AI Trends to Watch in 2026](https://machinelearningmastery.com/7-agentic-ai-trends-to-watch-in-2026/) — MEDIUM confidence

---

*Feature research for: agentic visual scripting / AI workflow SaaS platform (Modular9)*
*Researched: 2026-02-24*
