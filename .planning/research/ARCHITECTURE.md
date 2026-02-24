# Architecture Research

**Domain:** Agentic Visual Scripting SaaS Platform
**Researched:** 2026-02-24
**Confidence:** MEDIUM-HIGH (ecosystem patterns verified across Flowise, n8n, Dify; Vulpin-specific innovations LOW confidence)

---

## Standard Architecture

### System Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                        BROWSER (Client)                              │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │  Canvas Layer (ReactFlow)                                     │   │
│  │  ┌────────┐  ┌────────┐  ┌────────┐  ┌──────────────────┐   │   │
│  │  │ Node A │→ │LookAhd │→ │ Node B │→ │  ... Node N      │   │   │
│  │  │(Agent) │  │(Filter)│  │(Agent) │  │                  │   │   │
│  │  └────────┘  └────────┘  └────────┘  └──────────────────┘   │   │
│  └──────────────────────────────────────────────────────────────┘   │
│  ┌─────────────────┐  ┌──────────────┐  ┌───────────────────────┐  │
│  │  Sidebar        │  │  Exec Monitor│  │  Settings / BYOK      │  │
│  │  (Plugin Lib)   │  │  (Live Logs) │  │  (API Keys / Models)  │  │
│  └─────────────────┘  └──────────────┘  └───────────────────────┘  │
└─────────────────────────────────────────────────────────────────────┘
                              │ REST + WebSocket/SSE
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│                        API SERVER (Node.js)                          │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────────┐  │
│  │ Auth / JWT   │  │ Workflow CRUD │  │ Plugin Registry          │  │
│  └──────────────┘  └──────────────┘  │ (loads plugins/ dir)     │  │
│  ┌──────────────┐  ┌──────────────┐  └──────────────────────────┘  │
│  │ Trigger Mgr  │  │ SSE Streamer │  ┌──────────────────────────┐  │
│  │(cron/webhook)│  │ (live output)│  │ LLM Gateway (multi-prov) │  │
│  └──────────────┘  └──────────────┘  └──────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────┘
                              │
              ┌───────────────┴───────────────┐
              ▼                               ▼
┌─────────────────────────┐    ┌──────────────────────────────────┐
│   EXECUTION ENGINE      │    │         JOB QUEUE (Redis/BullMQ) │
│   (Orchestrator)        │    │  ┌──────────┐  ┌──────────┐      │
│                         │◄───┤  │ Worker 1 │  │ Worker 2 │  ... │
│   - DAG traversal       │    │  └──────────┘  └──────────┘      │
│   - Node sequencing     │    │   Each worker: spawns Agent       │
│   - Look-ahead invoke   │    │   Runner per node, calls LLM      │
│   - Error/retry logic   │    └──────────────────────────────────┘
└─────────────────────────┘
              │
              ▼
┌─────────────────────────────────────────────────────────────────────┐
│                     AGENT RUNTIME LAYER                              │
│  Per-node agent process:                                             │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │  Plugin Loader → Skill Injector → MCP Client → LLM Call      │   │
│  │  (loads plugin.json, skills/*.md, commands/)                  │   │
│  └──────────────────────────────────────────────────────────────┘   │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │  MCP Servers (per plugin .mcp.json)                           │   │
│  │  ┌──────────┐  ┌──────────┐  ┌──────────────────────────┐   │   │
│  │  │HubSpot   │  │Snowflake │  │ Custom Tool / API         │   │   │
│  │  │MCP Server│  │MCP Server│  │ MCP Server                │   │   │
│  │  └──────────┘  └──────────┘  └──────────────────────────┘   │   │
│  └──────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────┘
              │
              ▼
┌─────────────────────────────────────────────────────────────────────┐
│                        DATA LAYER                                    │
│  ┌──────────────────┐  ┌───────────────┐  ┌─────────────────────┐  │
│  │  PostgreSQL       │  │  Redis Cache  │  │  File System        │  │
│  │  - Users          │  │  - Queue      │  │  - Plugin files     │  │
│  │  - Workflows      │  │  - Session    │  │  - Static assets    │  │
│  │  - Exec history   │  │  - SSE pub/sub│  │                     │  │
│  │  - Credentials    │  └───────────────┘  └─────────────────────┘  │
│  └──────────────────┘                                               │
└─────────────────────────────────────────────────────────────────────┘
```

### Component Responsibilities

| Component | Responsibility | Typical Implementation |
|-----------|----------------|------------------------|
| Canvas (ReactFlow) | Render nodes/edges, drag-drop, selection, undo/redo | ReactFlow + Zustand store |
| Sidebar / Plugin Library | Browse plugins, search, drag onto canvas | React component, reads plugin registry API |
| Execution Monitor | Real-time stream of node states, logs, data flow | SSE connection to API, status polling |
| Settings Panel | BYOK API keys, default LLM, connected accounts | Form → encrypted credential store |
| API Server | REST + SSE gateway; auth, CRUD, trigger routing | Node.js / Express or Fastify |
| Trigger Manager | Cron, webhook, chat, and manual run routing | Bull cron jobs, Express webhook endpoints |
| Plugin Registry | Discover, validate, and serve plugin metadata | File watcher + in-memory registry map |
| LLM Gateway | Normalize calls across OpenAI, Anthropic, Google, etc. | Adapter pattern; reads BYOK keys per-user |
| Execution Engine | DAG traversal, node sequencing, look-ahead invocation | Graph traversal algorithm; state machine |
| Job Queue | Async execution dispatch, worker load balancing | BullMQ + Redis |
| Agent Runner | Spawn per-node agent: load plugin, inject skills, call LLM | Node.js worker process or Lambda |
| MCP Client | Connect to MCP servers declared in plugin .mcp.json | Official MCP SDK (TypeScript) |
| MCP Servers | Tool implementations (HubSpot, Snowflake, web, custom) | Separate processes, stdio or HTTP transport |
| PostgreSQL | Persistent state: users, workflows, execution history | TypeORM / Drizzle ORM |
| Redis | Job queue backing, SSE pub/sub, session cache | BullMQ requires Redis; also used for SSE fan-out |

---

## Recommended Project Structure

```
vulpin-modular/
├── apps/
│   ├── web/                      # Frontend SPA
│   │   ├── src/
│   │   │   ├── canvas/           # ReactFlow canvas, node components
│   │   │   │   ├── nodes/        # AgentNode, LookAheadNode, TriggerNode
│   │   │   │   ├── edges/        # Custom edge renderers
│   │   │   │   └── store/        # Zustand workflow state
│   │   │   ├── sidebar/          # Plugin library panel
│   │   │   ├── monitor/          # Execution monitor (SSE consumer)
│   │   │   ├── settings/         # BYOK keys, model defaults
│   │   │   ├── triggers/         # Manual, chat, schedule UI
│   │   │   └── api/              # API client (typed fetch wrappers)
│   │   └── package.json
│   └── server/                   # Backend API + engine
│       ├── src/
│       │   ├── api/              # Express routes (workflows, executions, plugins)
│       │   ├── auth/             # JWT, session, user management
│       │   ├── execution/        # DAG engine, look-ahead logic
│       │   ├── queue/            # BullMQ setup, worker definitions
│       │   ├── agent/            # Agent Runner: plugin load, LLM call
│       │   ├── llm/              # LLM Gateway: provider adapters, BYOK
│       │   ├── triggers/         # Cron, webhook, chat trigger handlers
│       │   ├── sse/              # SSE streaming for live execution
│       │   └── db/               # TypeORM entities, migrations
│       └── package.json
├── packages/
│   ├── plugins/                  # First-party plugin definitions
│   │   ├── marketing/
│   │   │   ├── plugin.json
│   │   │   ├── .mcp.json
│   │   │   ├── skills/
│   │   │   └── commands/
│   │   ├── sales/
│   │   ├── data-analyst/
│   │   └── productivity/
│   ├── plugin-sdk/               # Shared types: IPlugin, ISkill, ICommand
│   └── shared/                   # Shared types between web + server
├── docker/
│   ├── docker-compose.yml        # SaaS compose: api + worker + redis + postgres
│   ├── docker-compose.self-host.yml
│   └── Dockerfile.server
└── package.json                  # Turborepo / pnpm workspace root
```

### Structure Rationale

- **apps/web vs apps/server:** Hard frontend/backend separation; server can scale horizontally, web is a static SPA served from CDN or same process.
- **packages/plugins/:** First-party plugins co-located in repo. The plugin-sdk defines the shared interface. This prevents type drift between what the Plugin Registry expects and what plugins export.
- **packages/plugin-sdk/:** Defines `IPlugin`, `ISkill`, `ICommand`, `IMcpConfig`. Both plugins and the Agent Runner import from here — single source of truth for the plugin contract.
- **server/agent/:** Isolated from the API layer. Agent Runner is invoked by queue workers, not directly by HTTP handlers. Keeps LLM execution out of the request/response cycle.
- **docker/:** Self-host compose is a standalone concern. Separating it from local dev compose prevents configuration bleed.

---

## Architectural Patterns

### Pattern 1: DAG Execution Engine with Look-Ahead Intercept

**What:** The execution engine traverses the workflow graph as a Directed Acyclic Graph (DAG). Between each pair of connected nodes, a Look-Ahead agent fires before the downstream node receives data. The Look-Ahead reads the downstream node's plugin/skill context and uses an LLM call to summarize/filter the upstream output to only what the downstream node needs.

**When to use:** Always — this is the core differentiator. Every edge in the graph has an implicit look-ahead step.

**Trade-offs:** Adds one LLM call per edge (latency + cost). Use a fast, cheap model (GPT-4o-mini, Haiku) for look-ahead calls, not the full model. Configurable: users can disable look-ahead per edge for deterministic pipelines.

**Example:**
```typescript
// execution/dag-runner.ts
async function executeEdge(
  upstream: NodeResult,
  edge: WorkflowEdge,
  downstreamPlugin: PluginContext
): Promise<FilteredPayload> {
  if (edge.lookAheadEnabled) {
    return await lookAheadFilter(upstream.output, downstreamPlugin);
  }
  return upstream.output as FilteredPayload;
}

async function lookAheadFilter(
  data: unknown,
  targetPlugin: PluginContext
): Promise<FilteredPayload> {
  const prompt = buildLookAheadPrompt(data, targetPlugin.skills);
  const filtered = await llmGateway.complete({
    model: 'fast', // cheap/fast tier
    system: 'Filter and summarize this data for the downstream agent.',
    user: prompt,
  });
  return JSON.parse(filtered.content);
}
```

### Pattern 2: Plugin-as-Agent-Context (not Plugin-as-Code)

**What:** A plugin is not executable code — it is a context package. When an Agent Runner fires for a node, it loads the plugin's `skills/*.md` as system prompt fragments, `commands/` as available slash-command definitions, and `.mcp.json` as the list of MCP servers to connect. The underlying LLM is then called with this assembled context.

**When to use:** All nodes. This is what separates Vulpin from n8n (where nodes are TypeScript classes) and Dify (where plugins require Python code). The plugin is declarative.

**Trade-offs:** Non-code plugins can't implement arbitrary logic — complex transformations need command handlers (thin server-side functions). This is a feature, not a bug: keeps plugins accessible to non-devs.

**Example:**
```typescript
// agent/agent-runner.ts
async function runAgentNode(nodeConfig: AgentNodeConfig): Promise<AgentResult> {
  const plugin = await pluginRegistry.load(nodeConfig.pluginId);
  const skill = plugin.skills.find(s => s.id === nodeConfig.skillId);

  const systemPrompt = [
    plugin.baseSystemPrompt,
    skill.markdown,            // domain knowledge injected
    buildCommandManifest(plugin.commands),
  ].join('\n\n');

  const mcpClients = await connectMcpServers(plugin.mcpConfig);

  const result = await llmGateway.complete({
    provider: nodeConfig.selectedProvider,
    model: nodeConfig.selectedModel,
    system: systemPrompt,
    user: nodeConfig.inputPayload,
    tools: mcpClients.flatMap(c => c.tools),  // MCP tools exposed as LLM tools
  });

  await mcpClients.forEach(c => c.close());
  return result;
}
```

### Pattern 3: Queue-Backed Execution with SSE Fan-Out

**What:** Workflow execution is never synchronous from the HTTP request. The API enqueues a job via BullMQ. Workers pick up jobs, execute nodes, and publish progress events to Redis pub/sub. The API server subscribes to Redis and fans out events to the relevant client's SSE connection.

**When to use:** All workflow executions. Never run LLM calls in-process with the HTTP handler — they are too slow and will exhaust connection pools.

**Trade-offs:** Adds Redis as a required dependency even in the Docker self-host image. Acceptable — Redis is lightweight and widely understood. Alternative: in-process queue for single-user self-host (future optimization).

**Example:**
```typescript
// api/routes/executions.ts
router.post('/workflows/:id/execute', async (req, res) => {
  const executionId = await executionQueue.add({
    workflowId: req.params.id,
    userId: req.user.id,
    trigger: { type: 'manual', input: req.body.input },
  });
  res.json({ executionId });  // client connects SSE with this ID
});

// queue/worker.ts
executionQueue.process(async (job) => {
  const engine = new DagEngine(job.data);
  engine.on('node:start', (event) => pubsub.publish(job.data.userId, event));
  engine.on('node:complete', (event) => pubsub.publish(job.data.userId, event));
  await engine.run();
});
```

### Pattern 4: LLM Gateway Adapter with Per-User BYOK

**What:** A single internal LLM Gateway module accepts `{provider, model, user}` and resolves the correct API key from the encrypted credential store. The gateway normalizes provider APIs (OpenAI, Anthropic, Google, HuggingFace, OpenRouter, NVIDIA) behind a common interface.

**When to use:** All LLM calls — agent runners, look-ahead filter, and any future AI-powered features. Never call provider SDKs directly from application code.

**Trade-offs:** Adds an abstraction layer. Worth it: BYOK is a core product requirement and provider normalization prevents vendor lock-in. Use LiteLLM as the underlying normalizer (supports 100+ models) rather than building adapters manually.

**Example:**
```typescript
// llm/gateway.ts
export class LlmGateway {
  async complete(params: LlmRequest): Promise<LlmResponse> {
    const credential = await credentialStore.getForUser(
      params.userId,
      params.provider
    );
    return litellm.completion({
      model: `${params.provider}/${params.model}`,
      api_key: credential.apiKey,
      messages: params.messages,
      tools: params.tools,
    });
  }
}
```

---

## Data Flow

### Workflow Execution Flow

```
User clicks "Run"
    ↓
POST /api/v1/executions (API Server)
    ↓
BullMQ: enqueue ExecutionJob
    ↓ (async)
Worker picks up job
    ↓
DagEngine: load workflow graph from DB
    ↓
For each node (topological sort):
    ├─ Fetch input from previous node result (or trigger input)
    ├─ Look-Ahead Filter (if edge.lookAheadEnabled):
    │       LLM call (fast model) → filtered payload
    ├─ Agent Runner:
    │       Load plugin context (plugin.json, skills/*.md, .mcp.json)
    │       Connect MCP servers
    │       LLM call (user-selected model, BYOK key)
    │       Tool calls dispatched through MCP clients
    │       Return agent result
    └─ Store node result in Redis (keyed to executionId + nodeId)
    ↓
Publish progress events: Redis pub/sub → SSE Streamer → Browser
    ↓
On completion: persist full execution record to PostgreSQL
```

### Canvas State Management (Frontend)

```
Zustand Store (nodes[], edges[], selectedNodeId, execState)
    ↓ (subscribe)
ReactFlow component ←→ onNodesChange / onEdgesChange → Zustand mutations
    │
    ├─ User saves workflow → POST /api/v1/workflows (serialize nodes+edges to JSON)
    ├─ User loads workflow → GET /api/v1/workflows/:id → deserialize into store
    └─ Execution starts → SSE connection → update execState per nodeId in store
```

### Plugin Look-Ahead Data Flow

```
Node A Output (raw, verbose)
    ↓
Look-Ahead Agent:
    Input:  Node A output + Node B plugin/skill context
    System: "Summarize this data retaining only what Node B needs"
    Model:  Fast/cheap (GPT-4o-mini / Claude Haiku)
    Output: Filtered, compact JSON payload
    ↓
Node B Input (lean, relevant)
    ↓
Node B Agent Runner
```

### Trigger Data Flow

```
Manual:   User click → POST /execute → BullMQ job
Chat:     User message → POST /chat/:workflowId → job with input text
Schedule: Trigger Manager cron fires → BullMQ job (no user input)
Webhook:  POST /webhooks/:workflowId/:secret → validate → BullMQ job with body
```

### Key Data Flows

1. **Plugin loading:** Server startup → scan `packages/plugins/` → build in-memory registry → serve plugin metadata via `/api/v1/plugins`. Plugins are never executed; they are context packages.
2. **Credential resolution:** Every LLM call → LLM Gateway reads `userId + provider` → queries encrypted credential table → decrypts with server-side key → passes API key to LiteLLM.
3. **Execution result streaming:** Worker → Redis pub/sub channel `exec:{executionId}` → API SSE handler fans out to connected browser client.

---

## Scaling Considerations

| Scale | Architecture Adjustments |
|-------|--------------------------|
| 0-500 users | Single-process API + single BullMQ worker. Redis in same docker-compose. SQLite acceptable for self-host, Postgres for SaaS. |
| 500-10K users | Separate API and worker processes. Multiple workers scaled horizontally. Redis cluster or managed Redis (Upstash). Postgres connection pooling (PgBouncer). |
| 10K+ users | API stateless behind load balancer. Worker autoscaling (ECS/K8s HPA on queue depth). SSE fan-out via Redis pub/sub works at this scale. Consider per-tenant execution queues to prevent noisy-neighbor. |

### Scaling Priorities

1. **First bottleneck: LLM call latency.** Each node run takes 2-30 seconds for LLM completion. Workers block on I/O. Fix: increase worker concurrency (workers are I/O-bound, not CPU-bound). 20+ concurrent workers per process is practical.
2. **Second bottleneck: Redis queue throughput.** BullMQ on a single Redis instance handles ~10K jobs/sec. Only a problem at very high scale. Fix: Redis Cluster or partition queues per tenant.
3. **Third bottleneck: SSE connection count.** Each active execution holds one SSE connection. Fix: HTTP/2 (multiplexed), or move to WebSocket with explicit subscription model.

---

## Anti-Patterns

### Anti-Pattern 1: Executing LLM Calls in HTTP Request Handlers

**What people do:** `router.post('/execute', async (req, res) => { const result = await llm.complete(...); res.json(result); })`

**Why it's wrong:** LLM calls take 5-60 seconds. This holds an HTTP connection and a worker thread for the full duration, exhausting server capacity under any real load. n8n learned this and built a full queue mode.

**Do this instead:** Enqueue a job, return `executionId` immediately, let the client connect via SSE/polling to receive progress.

### Anti-Pattern 2: Plugins as Compiled Code

**What people do:** Implement plugins as TypeScript classes with an `execute()` method that the runtime imports and calls.

**Why it's wrong:** Breaks the no-code promise. Non-developers cannot author or modify plugins. Requires a build step. Flowise and n8n both do this and it is the primary source of their complexity ceiling.

**Do this instead:** Plugins are markdown + JSON. Skills are `.md` files injected as system prompt context. Commands are thin server-side handlers declared in JSON and implemented in a `commands/` directory only when deterministic code is genuinely needed.

### Anti-Pattern 3: One MCP Server Per Platform (Shared)

**What people do:** Spin up a single shared MCP server for all users and all plugin types.

**Why it's wrong:** MCP sessions are stateful. Sharing a session across tenants risks context bleed. A HubSpot MCP server authenticated as User A could serve User B if session management is wrong.

**Do this instead:** MCP clients are spawned per-execution, per-node, with the user's own OAuth tokens or API credentials loaded from the credential store at execution time.

### Anti-Pattern 4: Look-Ahead with the Full/Expensive Model

**What people do:** Use the same powerful model (GPT-4o, Claude Opus) for look-ahead filtering that they use for the actual agent reasoning.

**Why it's wrong:** Look-ahead fires on every edge. In a 6-node flow, that is 5 look-ahead calls. At $15/million tokens with a 4K context each, costs balloon fast.

**Do this instead:** Use a dedicated fast-and-cheap model for look-ahead (GPT-4o-mini at $0.15/M, Claude Haiku at $0.25/M). Look-ahead does not require deep reasoning — just summarization and filtering.

### Anti-Pattern 5: Storing Raw LLM API Keys in DB without Encryption

**What people do:** Store BYOK keys in a plaintext column or environment-variable-encrypted blob that uses the same key for all users.

**Why it's wrong:** A single DB exfiltration compromises all user API keys, which directly translates to financial liability for users.

**Do this instead:** Encrypt credentials with AES-256, using a server-side key that is itself stored in a secrets manager (AWS Secrets Manager, Doppler, or environment variable at minimum). Flowise does this with `FLOWISE_SECRETKEY_OVERWRITE`. Match this pattern from day one.

---

## Integration Points

### External Services

| Service | Integration Pattern | Notes |
|---------|---------------------|-------|
| LLM Providers (OpenAI, Anthropic, Google, etc.) | LiteLLM gateway adapter, BYOK key per request | Never store provider keys globally; always per-user |
| MCP Servers (HubSpot, Snowflake, etc.) | stdio or HTTP transport, MCP TypeScript SDK | Spawn per execution, not shared between users |
| Redis | BullMQ (queue) + pub/sub (SSE fan-out) | Single Redis instance sufficient for MVP; required dependency |
| PostgreSQL | TypeORM / Drizzle, connection pool | Stores workflows, credentials (encrypted), executions |
| Webhook sources | Express endpoint `/webhooks/:id/:secret` | HMAC signature validation; queue-backed, not synchronous |

### Internal Boundaries

| Boundary | Communication | Notes |
|----------|---------------|-------|
| Web (SPA) ↔ API Server | REST (CRUD) + SSE (streaming execution events) | No WebSocket needed; SSE is simpler and sufficient |
| API Server ↔ Queue | BullMQ job enqueue | API enqueues, never processes LLM work itself |
| Worker ↔ Agent Runner | In-process function call (same worker process) | Agent Runner is a module, not a separate service |
| Agent Runner ↔ MCP Servers | MCP SDK client → stdio subprocess or HTTP | MCP servers are child processes; lifetime scoped to execution |
| Worker ↔ SSE Streamer | Redis pub/sub | Worker publishes events; API subscribes and streams to browser |
| Plugin Registry ↔ File System | File scan at startup + watch | Plugins live in `packages/plugins/`; registry hot-reloads on change |

---

## Build Order Implications

These component dependencies determine the safe build sequence:

```
1. Data Layer (PostgreSQL schema, Redis)
        ↓
2. Auth System (user model, JWT)
        ↓
3. Plugin SDK + Plugin Registry (IPlugin interface, file loader)
        ↓
4. LLM Gateway (adapter layer, BYOK credential resolution)
        ↓
5. Agent Runner (uses Plugin Registry + LLM Gateway)
        ↓
6. Look-Ahead Filter (uses LLM Gateway + plugin context)
        ↓
7. DAG Execution Engine (orchestrates Agent Runner + Look-Ahead)
        ↓
8. Job Queue + Workers (wraps DAG Engine in async job)
        ↓
9. SSE Streamer (fan-out to client)
        ↓
10. API Routes (CRUD + trigger endpoints + SSE endpoint)
        ↓
11. Trigger Manager (cron, webhook receivers)
        ↓
12. Canvas (ReactFlow + Zustand) — can build in parallel with 3-9
        ↓
13. Plugin Library Sidebar — depends on Plugin Registry API (step 10)
        ↓
14. Execution Monitor — depends on SSE Streamer (step 9)
        ↓
15. Settings / BYOK Panel — depends on Auth + Credential API
```

**Parallelism opportunity:** Frontend canvas (step 12) can be built simultaneously with backend steps 3-11, as long as the API contract (types from `packages/shared/`) is agreed on first.

---

## Sources

- n8n Runtime Architecture and Process Models: https://deepwiki.com/n8n-io/n8n/1.2-architecture-overview (MEDIUM confidence — DeepWiki analysis)
- Flowise Server Architecture: https://deepwiki.com/FlowiseAI/Flowise/2.1-server-architecture (MEDIUM confidence — DeepWiki analysis)
- MCP Architecture Specification: https://modelcontextprotocol.io/specification/2025-06-18/architecture (HIGH confidence — official spec)
- BullMQ for AI Workflows: https://dev.to/lbd/using-bullmq-to-power-ai-workflows-with-observability-in-mind-1ieh (LOW confidence — single source)
- ReactFlow State Management: https://reactflow.dev/learn/advanced-use/state-management (HIGH confidence — official docs)
- Dify Plugin System Design: https://dify.ai/blog/dify-plugin-system-design-and-implementation (MEDIUM confidence — official blog)
- Multi-Agent Orchestration Patterns: https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/ai-agent-design-patterns (MEDIUM confidence — Microsoft Learn)
- Agentic Workflows 2026 Guide: https://www.vellum.ai/blog/agentic-workflows-emerging-architectures-and-design-patterns (LOW confidence — vendor blog)
- Flowise Queue Mode Architecture: https://docs.flowiseai.com/using-flowise/agentflowv2 (MEDIUM confidence — official docs)
- SaaS Tenant Isolation: https://docs.aws.amazon.com/whitepapers/latest/saas-architecture-fundamentals/tenant-isolation.html (HIGH confidence — official AWS whitepaper)

---

*Architecture research for: Agentic Visual Scripting SaaS Platform (Vulpin Modular)*
*Researched: 2026-02-24*
