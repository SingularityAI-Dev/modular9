# Project Research Summary

**Project:** Vulpin Modular
**Domain:** Agentic Visual Scripting SaaS Platform
**Researched:** 2026-02-24
**Confidence:** MEDIUM-HIGH

## Executive Summary

Vulpin Modular is an agentic visual scripting platform where each canvas node is a full AI specialist (not a simple operation), wired together with a proprietary AI-powered look-ahead that filters inter-node data before it reaches the next agent. The product competes with n8n, Dify, Flowise, and Gumloop, but differentiates fundamentally on three vectors: (1) nodes as declarative agent context packages (markdown + JSON, no compiled code), (2) AI look-ahead between every node edge to reduce noise and token waste, and (3) domain-specialist plugins pre-wired with real tool connectors. The recommended build path is a Next.js 16 monorepo (app + worker), PostgreSQL + BullMQ + Redis for durable execution, and the Vercel AI SDK v6 for multi-provider LLM abstraction. Self-host via Docker Compose and SaaS hosted mode must be maintained in parallel from day one — divergence post-launch is expensive to reconcile.

The core architectural insight from research is that workflow execution must be entirely queue-backed and deterministic: LLMs reason within bounded decision points, but all routing, retry, and state management is deterministic code. This prevents the "orchestration as prompting" anti-pattern that makes production systems non-reproducible. The plugin-as-context model (markdown + JSON skills, not executable TypeScript classes) is the primary moat — it lowers plugin authoring to a non-developer task and makes every plugin AI-generatable. MCP connectors declared in `.mcp.json` are spawned per-execution per-node with user credentials, never shared across tenants.

The most critical risks are: (1) sandbox escape via expression evaluation in plugin content (direct analogue to n8n CVE-2025-68613, CVSS 9.9), (2) runaway LLM execution causing "denial of wallet" for BYOK users, (3) context token explosion in the look-ahead layer when large payloads pass through without a hard ceiling, and (4) BYOK API keys stored or logged insecurely. All four are pre-launch blockers — they cannot be retrofitted without breaking changes, data migrations, or security disclosures. The execution state model, key encryption, per-user context isolation, and plugin schema validation must be designed correctly in the first sprint, not after traction.

## Key Findings

### Recommended Stack

The stack is fully self-hostable and built around a Next.js 16 monorepo with tRPC for type-safe API calls, Drizzle ORM over PostgreSQL, BullMQ + Redis for durable job execution, and better-auth for user management — all chosen because the Docker self-host requirement eliminates managed-SaaS alternatives (Clerk, Inngest, Neon in serverless mode). The Vercel AI SDK v6 is the LLM unification layer, covering OpenAI, Anthropic, Google, OpenRouter, HuggingFace, and NVIDIA through a single interface with BYOK key injection per request. React Flow v12 (`@xyflow/react`) renders the canvas with full React 19 and SSR support. Zustand manages canvas state. All versions are verified current as of 2026-02-24.

**Core technologies:**
- `Next.js 16.1.6`: Full-stack framework — App Router + Turbopack; RSC for server-rendered pages, client islands for canvas
- `@xyflow/react 12.10.1`: Visual canvas — industry standard for node-based UIs; custom node components per specialist
- `ai (Vercel AI SDK) 6.0.97`: LLM unification — single API for all providers, BYOK-native, streaming SSE, MCP tool support
- `@modelcontextprotocol/sdk 1.27.0`: MCP client + server — per-execution, per-node tool connections declared in plugin `.mcp.json`
- `Zod 4.3.6`: Schema validation — 14x faster than v3; validates plugin manifests, node configs, and LLM structured outputs
- `tRPC 11.10.0` + `@tanstack/react-query 5.x`: Type-safe API layer — no codegen, full-stack TypeScript, RSC-compatible
- `Drizzle ORM 0.45.1`: Database access — lightweight (~7.4KB), SQL-first, serverless-safe, works with JSONB for workflow graphs
- `BullMQ 5.70.1` + `ioredis 5.9.3` + Redis 7: Durable job queue — all workflow execution is async; in-memory state is a non-starter
- `better-auth 1.4.19`: Auth — fully self-hostable, stores all data in PostgreSQL, OAuth + MFA + RBAC out of the box
- `Zustand 5.0.11`: Canvas state — slice pattern; isolates canvas, execution, and settings state cleanly
- `shadcn/ui` + `Tailwind CSS 4.2.1`: UI components — Radix-based primitives; no style injection conflicts with React Flow custom nodes

**Avoid:** `langchain.js` (unstable API, clashes with node-based execution model), `reactflow` old package name, `tailwindcss-animate` (deprecated March 2025), `NextAuth.js`, `Inngest` (managed SaaS only), `Redux Toolkit` (overkill for canvas state).

### Expected Features

The MVP must ship 16 P1 features. The two features that define the product — nodes as full AI specialists, and AI look-ahead between nodes — have no competitor analogues and must ship even at v0.1. The plugin system (markdown + JSON) is load-bearing infrastructure for everything else.

**Must have (table stakes):**
- Visual drag-and-drop canvas with linear default layout
- Node component with Plugin / Skill / Model selectors and IN/OUT ports
- Plugin system: markdown skills + JSON config + MCP connectors, no compiled code
- 4 domain-specialist plugins: Marketing, Sales, Data Analyst, Productivity
- Plugin library sidebar: browse, search, drag to canvas
- Manual trigger: prerequisite for any workflow testing
- Sequential execution engine with data passing between nodes
- Execution monitor: live node status, data flow visibility, run logs
- BYOK API key settings (OpenAI + Anthropic minimum at launch)
- Workflow save and load
- User authentication and account management
- Docker self-host (single `docker compose up`) + hosted SaaS deployment
- Webhook trigger, scheduled (cron) trigger, chat interface trigger

**Should have (competitive differentiators):**
- AI look-ahead between nodes — primary differentiator; must ship as v0.1 even if basic
- Per-node model selector (different LLM per node)
- Workflow version history with rollback (v1.x, after users report "I broke my workflow")
- Branching / parallel execution paths (v1.x, when use cases emerge)
- Template gallery with 4 domain starter workflows (v1.x)
- Additional LLM providers: Google, OpenRouter, HuggingFace, NVIDIA (v1.x per user demand)
- Human-in-the-loop approval step (v2)

**Defer (v2+):**
- Community plugin marketplace — plugin spec must stabilize before review infrastructure
- Plugin builder GUI — dependent on stable spec
- Real-time multi-user collaboration — CRDT/OT complexity; doubles frontend effort for a solo-use v1
- Billing and subscription system — invite-only phase first
- AI-generated complete workflows from natural language — quality too low for trust
- Enterprise SSO / SAML — target is individual "vibe coders", not IT departments
- Mobile app — canvas is fundamentally a desktop task

### Architecture Approach

The system is a layered architecture: a React Flow + Zustand canvas in the browser communicates via REST + SSE to a Next.js API server, which enqueues workflow jobs into BullMQ. Workers execute workflows as a DAG traversal — for each node, a look-ahead LLM call filters upstream output before the Agent Runner loads the plugin context (skills as system prompt fragments, MCP servers as tool providers) and calls the user's selected model via the LLM gateway. Progress events publish through Redis pub/sub and stream to the browser via SSE. PostgreSQL persists all durable state; Redis handles the queue and SSE fan-out. The plugin registry loads from the filesystem at startup and hot-reloads on change.

**Major components:**
1. **Canvas (ReactFlow + Zustand)** — renders nodes/edges, manages drag-drop, wires to execution state via SSE subscription; all node components wrapped in `React.memo` from day one
2. **API Server (Next.js + tRPC)** — CRUD for workflows, auth, plugin registry API, trigger routing, SSE endpoint; never runs LLM calls in-process
3. **Execution Engine (DAG Runner)** — deterministic graph traversal; topological sort; invokes look-ahead filter per edge, then Agent Runner per node; all routing logic is code, not LLM output
4. **Look-Ahead Filter** — lightweight LLM call (GPT-4o-mini / Claude Haiku) per edge; hard 8K token ceiling on payload; caches results by content hash + user namespace
5. **Agent Runner** — per-node: loads plugin context (skills, commands, MCP config), spawns MCP clients with user credentials, calls user-selected model via LLM gateway, returns structured output
6. **LLM Gateway** — adapter layer over Vercel AI SDK providers; resolves BYOK keys from encrypted credential store per user + provider; applies per-provider token counting
7. **Job Queue (BullMQ + Redis)** — all workflow execution is async; workers publish progress to Redis pub/sub channel; never in-memory execution state
8. **Plugin Registry** — filesystem scan of `packages/plugins/`; Zod-validates each `plugin.json` at load time; rejects unknown keys; serves metadata via API
9. **Trigger Manager** — cron (BullMQ scheduler), webhook (HMAC-verified Express endpoints), chat (LLM-routed to first node), manual
10. **Data Layer** — PostgreSQL (users, workflows, encrypted credentials, execution history) + Redis (queue, session cache, SSE pub/sub) + filesystem (plugin files)

**Build order (from architecture research):** Data Layer → Auth → Plugin SDK + Registry → LLM Gateway → Agent Runner → Look-Ahead → DAG Engine → Job Queue → SSE Streamer → API Routes → Trigger Manager. Canvas can be built in parallel with backend steps 3-11 once the shared types package is defined.

### Critical Pitfalls

1. **Sandbox escape via plugin evaluation** — Plugin markdown and JSON fields must be treated as pure data, never interpolated with template literals or passed to `eval()` / `new Function()`. Skills are LLM system prompt material only. JSON config is Zod-validated with unknown key rejection. This is a pre-launch gate — n8n CVE-2025-68613 (CVSS 9.9) came from exactly this pattern. *Address in: Plugin System (Phase 2).*

2. **Runaway execution / "denial of wallet"** — Hard execution limits must be deterministic code in the execution engine: max iterations per run, max tokens per run, max wall-clock time. Cycle detection at workflow validation time. Sliding-window repetition detector. These are system-level controls, not prompt instructions. *Address in: Execution Engine (Phase 3).*

3. **Context token explosion in look-ahead** — Hard byte/token ceiling (default 8K) on the payload entering any look-ahead call. Tiered summarization for large payloads. Surface per-edge token cost in the execution monitor. Cache look-ahead results by content hash + user namespace. *Address in: Look-Ahead System (Phase 4).*

4. **BYOK key exposure** — AES-256-GCM encryption at rest for all API keys. Log scrubber middleware on all paths — keys must never appear in any log line. Keys resolved server-side only, never transmitted to the browser after initial save. Self-host: generate random secrets at first-run bootstrap; refuse to start with defaults. *Address in: Auth + Settings (Phase 1).*

5. **Orchestration as a prompting problem** — All routing between nodes, retry logic, and execution state transitions must be deterministic code (state machine / graph traversal). LLMs make bounded classification decisions only. All execution state lives in BullMQ + PostgreSQL — not in LLM conversation history. Every run produces a replayable audit log. *Address in: Execution Engine (Phase 3).*

6. **LLM context bleed between runs** — Each workflow run gets a fresh, isolated LLM context with a unique run ID namespace. No shared conversation threads across users or runs. Look-ahead cache keys must include user namespace. Prompt caching optimization must not cross user boundaries. *Address in: Execution Engine (Phase 3).*

7. **Canvas performance collapse with large workflows** — All node components wrapped in `React.memo` from the first component written. `onlyRenderVisibleElements` enabled. Node components subscribe only to their own state, never to the full nodes array. Execution status updates patch individual node state — never replace the full array. *Address in: Canvas (Phase 2, day one).*

## Implications for Roadmap

Based on combined research findings and the build order dependencies identified in ARCHITECTURE.md, the recommended phase structure is as follows. The architecture's explicit dependency chain (data layer → auth → plugin system → LLM layer → execution engine → canvas) is the primary ordering constraint.

### Phase 1: Foundation — Auth, Data Layer, and Secure Credential Storage

**Rationale:** Everything else depends on authentication (workflows are per-user), the database schema (workflows and encrypted credentials), and the BullMQ + Redis queue (execution state must be durable from day one). This phase also establishes the BYOK key encryption pattern — the one that cannot be retrofitted without a migration and security disclosure. Pitfall 10 (MVP timeline creating unrecoverable debt) explicitly names this phase as non-negotiable.

**Delivers:** Working user registration / login (better-auth + PostgreSQL), encrypted API key settings (BYOK entry, AES-256-GCM storage), Docker Compose dev environment (Postgres + Redis), Drizzle schema + migrations, Next.js + tRPC project scaffold.

**Addresses:** User authentication (table stakes), BYOK API key settings (P1 feature), Docker self-host foundation.

**Avoids:** Pitfall 5 (BYOK key exposure), Pitfall 10 (unrecoverable security debt from day-one shortcuts).

**Research flag:** Standard patterns — well-documented stack choices; no phase-level research needed.

---

### Phase 2: Plugin System, Canvas, and Node Component

**Rationale:** The plugin SDK and plugin registry must exist before any node on the canvas means anything. The `IPlugin` / `ISkill` / `ICommand` TypeScript interfaces are the shared contract between the canvas, the agent runner, and the plugin files — defining them here prevents type drift. The canvas can be built in parallel with the plugin SDK once shared types are locked. Canvas performance patterns (React.memo, selective state subscriptions) must be established on the first node component written, not retrofitted.

**Delivers:** Plugin SDK (`packages/plugin-sdk/`), Plugin Registry (Zod-validated filesystem loader), 4 domain plugins (Marketing, Sales, Data Analyst, Productivity), React Flow canvas with AgentNode component (Plugin/Skill/Model selectors, IN/OUT ports), Zustand canvas store, Plugin Library Sidebar (browse + drag to canvas), workflow save/load (serialize nodes + edges to PostgreSQL JSONB).

**Addresses:** Visual canvas (table stakes), node component architecture (P1), plugin system (P1), 4 MVP plugins (P1), plugin library sidebar (P1), workflow save/load (P1).

**Avoids:** Pitfall 1 (sandbox escape — Zod validation with unknown key rejection at plugin load time), Pitfall 4 (bag of agents — input/output schema declared in plugin spec from day one), Pitfall 7 (canvas performance — React.memo and selective subscriptions from first component).

**Research flag:** Canvas performance optimization patterns are well-documented (React Flow official docs); standard patterns apply. Plugin spec design is novel to Vulpin — this phase may benefit from a brief `/gsd:research-phase` focused on the `plugin.json` + skills schema format before implementation.

---

### Phase 3: Execution Engine, LLM Gateway, and Trigger System

**Rationale:** The execution engine is the most architecturally sensitive component. Its design determines whether the system is reproducible, auditable, and recoverable. It must be built after the plugin system (it loads plugins) and after auth (it resolves BYOK keys), but before the look-ahead filter (which is a sub-component of edge execution). The LLM gateway adapter pattern must be established here so all subsequent LLM calls route through it. Per-provider token counting must be implemented in this phase, not later — adding it retroactively requires touching every LLM call site.

**Delivers:** DAG execution engine (topological sort, deterministic graph traversal, state machine — no LLM routing), BullMQ job queue integration, SSE streamer (Redis pub/sub fan-out to browser), LLM Gateway (Vercel AI SDK, per-provider adapter, BYOK key resolution, per-provider token counting), Agent Runner (plugin context assembly, MCP client spawning, LLM call), Trigger Manager (manual, webhook with HMAC verification, scheduled cron via BullMQ), Execution Monitor (live node status via SSE, run logs, per-node token cost).

**Addresses:** Sequential execution engine (P1), execution monitor (P1), BYOK multi-provider (P1), webhook trigger (P1), scheduled trigger (P1), manual trigger (P1), chat trigger (P1 — add in this phase after execution engine exists).

**Avoids:** Pitfall 2 (runaway execution — max iterations, max tokens, wall-clock limits as deterministic guards), Pitfall 6 (LLM context bleed — per-run isolation with unique run ID namespace), Pitfall 8 (orchestration as prompting — state machine is the router, LLM is not), Pitfall 9 (multi-provider token counting mismatch — per-provider counting implemented here before multi-provider is wired).

**Research flag:** This phase needs `/gsd:research-phase`. The Agent Runner + MCP client lifecycle (spawn per-execution, credential injection, graceful close) is a novel pattern not covered in standard tutorials. MCP SDK 1.x stdio vs HTTP transport trade-offs need resolution. BullMQ worker concurrency tuning for I/O-bound LLM calls is not well-documented in official sources (single-source LOW confidence in research).

---

### Phase 4: AI Look-Ahead System

**Rationale:** The look-ahead is built as a distinct phase because it requires the execution engine (Phase 3) and the plugin system (Phase 2) to be in place — it needs to read both the upstream node output and the downstream plugin's input schema. It is the primary differentiator and must ship before any public release, but its design (token ceiling, caching, schema normalization) is complex enough to warrant isolated implementation and testing.

**Delivers:** Look-ahead filter integrated into DAG edge execution, hard token ceiling (default 8K, configurable), tiered summarization for large payloads, look-ahead result cache (Redis, keyed by content hash + user namespace), per-edge token cost surfaced in execution monitor, schema normalization (look-ahead maps upstream output to downstream node's declared input schema), opt-in/opt-out toggle per edge.

**Addresses:** AI look-ahead between nodes (primary differentiator, P1), execution monitor enhancement (shows look-ahead activity).

**Avoids:** Pitfall 3 (context token explosion — token ceiling designed before first real look-ahead call), Pitfall 4 (bag of agents — look-ahead performs schema normalization, not just summarization).

**Research flag:** Look-ahead prompt engineering and fast-model selection (GPT-4o-mini vs Claude Haiku for summarization + schema mapping) would benefit from a brief `/gsd:research-phase`. Caching strategy for look-ahead results needs validation — specifically, whether content-hash caching is safe across different user BYOK keys pointing to the same provider.

---

### Phase 5: Docker Self-Host Packaging and Deployment

**Rationale:** Self-host Docker Compose must be built alongside SaaS deployment, not after, because the two deployment targets diverge in environment variable surface, secrets management, and service topology. The research explicitly flags that SaaS + Docker divergence post-launch is painful to reconcile. This phase formalizes the Docker Compose stack (Next.js app + worker + PostgreSQL + Redis + Traefik), first-run secret bootstrap, and verifies parity between hosted and self-host deployments.

**Delivers:** `docker-compose.yml` (SaaS dev), `docker-compose.self-host.yml` (production self-host), Dockerfile for Next.js `standalone` output, Traefik reverse proxy + HTTPS (Let's Encrypt), first-run bootstrap script (generates random secrets, refuses to start with defaults), `.env` template with documentation, deployment smoke test.

**Addresses:** Docker self-host (table stakes for ICP trust), hosted SaaS deployment parity.

**Avoids:** Pitfall 10 (MVP debt — self-host written in parallel, not retrofitted), security mistake (Docker self-host with default secrets).

**Research flag:** Standard patterns — Traefik + Docker Compose is well-documented across n8n, Infisical, Supabase. No phase research needed.

---

### Phase 6: End-to-End Validation and Launch Hardening

**Rationale:** Before any external users touch the product, the "looks done but isn't" checklist from PITFALLS.md must be systematically verified. This phase is the pre-launch security and correctness gate, not a feature phase. It covers the pitfall verification tests identified in research: sandbox injection tests, runaway execution tests, look-ahead token ceiling tests, API key encryption verification, canvas performance profiling with 30+ nodes, and webhook signature rejection.

**Delivers:** Security audit (plugin sandbox injection test, key encryption database check, BYOK key network tab verification), performance test (30-node canvas drag profiling, React DevTools Profiler), execution engine validation (cycle detection test, max-iterations termination test), look-ahead validation (500KB payload truncation test), multi-provider validation (same workflow on OpenAI + Anthropic, context limit warnings correct for each), Docker self-host bootstrap test (fresh machine, no defaults accepted), human-readable error mapping for all LLM provider errors.

**Addresses:** All P1 pre-launch blocking pitfalls verified; production-readiness for both SaaS and self-host targets.

**Avoids:** All 10 critical pitfalls from PITFALLS.md — this phase is the verification gate.

**Research flag:** Standard testing patterns; no research needed. The "Looks Done But Isn't" checklist in PITFALLS.md is the test plan for this phase.

---

### Phase Ordering Rationale

- **Auth + Data Layer first:** Every other feature is gated on user identity and durable storage. BYOK key encryption is the one security decision that cannot be changed post-launch without a migration.
- **Plugin System before Execution Engine:** The agent runner loads plugin context at execution time. The `IPlugin` interface is the shared contract between canvas, registry, and agent runner — it must be stable before either side builds against it.
- **LLM Gateway within Execution Engine phase:** All LLM calls from all features (agent runner, look-ahead, chat trigger) route through the gateway. Per-provider token counting must be there from the first real LLM call.
- **Look-Ahead after Execution Engine:** Look-ahead is a sub-component of edge execution. It requires plugin context loading (plugin system) and LLM calls (gateway) — both from earlier phases.
- **Docker Self-Host alongside development, formalized in Phase 5:** Parity must be maintained. Phase 5 formalizes what was being kept in sync throughout earlier phases.
- **Hardening last:** The security and performance verification gate runs on a complete system.

### Research Flags

Phases likely needing `/gsd:research-phase` during planning:
- **Phase 2 (Plugin System):** Plugin spec format (`plugin.json` + skills schema) is novel to Vulpin. No reference implementation exists. Needs research on: what fields the plugin manifest needs, how skills are structured, how MCP config maps to the SDK's tool call format.
- **Phase 3 (Execution Engine):** Agent Runner + MCP client lifecycle is not well-documented in official sources. BullMQ worker concurrency tuning for I/O-bound LLM workloads has only LOW-confidence single-source coverage in research.
- **Phase 4 (Look-Ahead):** Prompt engineering for the look-ahead summarizer + schema normalizer. Fast-model benchmarks for summarization quality vs. cost (GPT-4o-mini vs Claude Haiku vs Gemini Flash). Look-ahead cache safety analysis.

Phases with standard, well-documented patterns (skip research-phase):
- **Phase 1 (Foundation):** better-auth + Next.js + Drizzle + Docker Compose are all extensively documented with official guides and real-world examples.
- **Phase 5 (Docker Self-Host):** Traefik + Docker Compose self-host is the established pattern for open-source SaaS tools. n8n, Infisical, and Supabase are public references.
- **Phase 6 (Hardening):** Testing patterns are standard; the specific tests are driven by the PITFALLS.md checklist, not novel research.

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | All versions verified via npm registry on 2026-02-24. Technology choices validated against official docs and multi-source web research. Version compatibility matrix cross-checked. |
| Features | MEDIUM | Competitive analysis based on 10+ sources, all third-party or community (except Dify and n8n official docs). Vulpin-specific differentiators (look-ahead, plugin-as-context) have no direct comparators to validate against. |
| Architecture | MEDIUM-HIGH | Ecosystem patterns (n8n, Flowise, Dify) verified across multiple sources. Vulpin-specific patterns (look-ahead intercept, plugin-as-agent-context) are architectural designs, not documented implementations — LOW confidence on those specific innovations. BullMQ for AI workflows is LOW confidence (single source). |
| Pitfalls | MEDIUM-HIGH | Critical security pitfalls backed by real CVEs (HIGH confidence). Multi-agent error compounding backed by peer-reviewed research (HIGH confidence). Performance and UX pitfalls from practitioner guides (MEDIUM confidence). |

**Overall confidence:** MEDIUM-HIGH

### Gaps to Address

- **Plugin spec format (`plugin.json` + skills schema):** Research confirms the concept is sound and the pattern exists in competitor tools, but no reference implementation for the Vulpin format was found. The exact fields, versioning strategy, and input/output schema syntax need to be designed and validated during Phase 2 planning.
- **MCP client lifecycle per execution:** The MCP SDK v1.27.0 is documented for server construction, but the pattern of spawning short-lived MCP clients scoped to a single workflow execution (per-node, per-user credentials) is not covered in official tutorials. Needs validation during Phase 3 planning.
- **Look-ahead cache safety with BYOK:** If two users have different API keys but send identical payloads through the same workflow structure, does content-hash caching produce correct results? The cache key strategy needs explicit design to avoid cross-user result reuse.
- **BullMQ worker concurrency for LLM workloads:** Research found only a single low-confidence source on optimal worker concurrency settings for I/O-bound LLM tasks. This needs empirical testing or a more authoritative source during Phase 3.
- **Self-host secrets bootstrap pattern:** The first-run secret generation pattern is recommended by research (analogous to Flowise's `FLOWISE_SECRETKEY_OVERWRITE`) but the exact Docker entrypoint implementation pattern needs to be verified against current Docker best practices during Phase 5.

## Sources

### Primary (HIGH confidence)
- [React Flow / xyflow official docs](https://reactflow.dev/whats-new) — v12.10.1 features, SSR support, React 19 compatibility, performance optimization
- [Vercel AI SDK docs](https://ai-sdk.dev/docs/introduction) — v6 feature set, provider list, streaming, MCP tool support
- [AI SDK 6 release blog](https://vercel.com/blog/ai-sdk-6) — December 2025 release, agent abstractions
- [MCP Architecture Specification](https://modelcontextprotocol.io/specification/2025-06-18/architecture) — official MCP architecture
- [Next.js 16 release blog](https://nextjs.org/blog/next-16) — Turbopack default, current version 16.1.6
- [tRPC v11 announcement](https://trpc.io/blog/announcing-trpc-v11) — RSC support, React Query v5 requirement
- [BullMQ docs](https://bullmq.io/) — self-host pattern, Redis requirement, MIT license
- [shadcn/ui Tailwind v4 docs](https://ui.shadcn.com/docs/tailwind-v4) — v4 + React 19 compatibility
- [CVE-2025-68613 Orca Security](https://orca.security/resources/blog/cve-2025-68613-n8n-rce-vulnerability/) — n8n RCE via expression injection, CVSS 9.9
- [CVE-2025-68668 DEV Community](https://dev.to/cverports/cve-2025-68668-n8n-sandbox-escape-when-python-breaks-the-wasm-wall-5ad3) — n8n Wasm sandbox escape
- [OWASP LLM01:2025 Prompt Injection](https://genai.owasp.org/llmrisk/llm01-prompt-injection/) — prompt injection risk guidance
- [AgentLeak arXiv](https://arxiv.org/html/2602.11510v1) — peer-reviewed multi-agent privacy leakage research
- [AWS SaaS Tenant Isolation Whitepaper](https://docs.aws.amazon.com/whitepapers/latest/saas-architecture-fundamentals/tenant-isolation.html) — tenant isolation patterns
- [npm registry](https://www.npmjs.com/) — all package version verification, 2026-02-24

### Secondary (MEDIUM confidence)
- [n8n vs Flowise comparison — Oxylabs](https://oxylabs.io/blog/n8n-vs-flowise) — competitive feature analysis
- [Dify vs n8n vs Flowise — api2o.com](https://www.api2o.com/en/blog/lowcode-platform-compare-dify-n8n-flowise) — multi-platform comparison
- [17x Error Trap — Towards Data Science](https://towardsdatascience.com/why-your-multi-agent-system-is-failing-escaping-the-17x-error-trap-of-the-bag-of-agents/) — multi-agent error compounding analysis
- [Orchestrating AI Agents — Hatchworks](https://hatchworks.com/blog/ai-agents/orchestrating-ai-agents/) — production-verified orchestration patterns
- [AI Agent Orchestration Patterns — Azure Architecture Center](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/ai-agent-design-patterns) — Microsoft reference patterns
- [n8n Architecture — DeepWiki](https://deepwiki.com/n8n-io/n8n/1.2-architecture-overview) — competitor architecture analysis
- [Flowise Server Architecture — DeepWiki](https://deepwiki.com/FlowiseAI/Flowise/2.1-server-architecture) — competitor architecture analysis
- [React Flow Performance — Medium](https://medium.com/@lukasz.jazwa_32493/the-ultimate-guide-to-optimize-react-flow-project-performance-42f4297b2b7b) — performance optimization guide
- [Drizzle vs Prisma 2026 — Bytebase](https://www.bytebase.com/blog/drizzle-vs-prisma/) — ORM comparison
- [better-auth vs Clerk — freeCodeCamp](https://www.freecodecamp.org/news/how-to-choose-the-right-nextjs-authentication-library/) — auth library comparison
- [LLM API Token Overhead — Armin Ronacher](https://lucumr.pocoo.org/2025/11/22/llm-apis/) — hidden token overhead analysis

### Tertiary (LOW confidence — needs validation)
- [BullMQ for AI Workflows — DEV.to](https://dev.to/lbd/using-bullmq-to-power-ai-workflows-with-observability-in-mind-1ieh) — BullMQ worker concurrency for LLM workloads; single source
- [Agentic Workflows 2026 — Vellum AI blog](https://www.vellum.ai/blog/agentic-workflows-emerging-architectures-and-design-patterns) — emerging patterns; vendor blog
- [Valkey vs Redis — BetterStack](https://betterstack.com/community/comparisons/redis-vs-valkey/) — Valkey as drop-in alternative; needs validation for BullMQ compatibility

---
*Research completed: 2026-02-24*
*Ready for roadmap: yes*
