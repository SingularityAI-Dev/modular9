# Pitfalls Research

**Domain:** Agentic Visual Scripting SaaS Platform (AI-node workflow engine)
**Researched:** 2026-02-24
**Confidence:** MEDIUM-HIGH (multi-source, verified against real CVEs, academic research, and production incident reports)

---

## Critical Pitfalls

### Pitfall 1: Sandbox Escape via Expression/Plugin Evaluation

**What goes wrong:**
User-supplied plugin definitions (markdown + JSON) or node configuration data get evaluated in a context with host access. Even "safe" declarative formats become attack surfaces when the platform evaluates them dynamically. n8n suffered CVE-2025-68613 (CVSS 9.9) — expression injection in workflow definitions allowed arbitrary code execution on the server. CVE-2025-68668 used Python's `_pyodide._base.eval_code()` to escape a Wasm sandbox. On a multi-tenant SaaS, a single authenticated user can breach all other customers' data and steal every stored API key.

**Why it happens:**
Developers treat markdown + JSON as "safe" declarative formats, but they wire those files into an execution pipeline. The moment any field gets dynamically interpolated (template strings, mustache syntax, expression engines), the attack surface opens. The n8n incidents specifically happened because the expression engine evaluated user content server-side with process-level privileges.

**How to avoid:**
- Never eval or dynamically interpolate plugin content in a privileged runtime context. Parse plugin manifests as pure data structures.
- Skill and command content (the markdown portions) must only be used as LLM system prompt material — never executed.
- JSON config from nodes must be schema-validated before use; reject unknown keys.
- If any form of scripting in plugins is added later, it must run in an isolated sandbox (Deno's `--allow-none` or a separate container) with no network or filesystem access by default.
- Apply Content Security Policy and sanitize any markdown rendered in the UI (DOMPurify or equivalent).

**Warning signs:**
- Plugin fields being string-interpolated into prompts using template literals without sanitization
- Any `eval()`, `new Function()`, or `vm.runInContext()` calls in the plugin loading path
- Markdown rendered in the browser without a sanitizer
- Plugin files being read and their content passed to `JSON.parse()` without schema validation

**Phase to address:** Plugin System (MVP) — must be settled before first plugin is loaded into the execution engine. Non-negotiable gate before launch.

---

### Pitfall 2: Runaway AI Execution — "Denial of Wallet" via Infinite Loops

**What goes wrong:**
A workflow with a feedback loop, or a node that receives its own output as input, causes the execution engine to call LLMs indefinitely. In a pay-per-token model, this can cost thousands of dollars in minutes. Attackers can intentionally craft workflows that trigger recursive agent loops. For the platform itself, a single runaway workflow can exhaust the budget of a BYOK user (burning their API key quota) or, in a hosted model, consume platform compute without bound.

**Why it happens:**
LLMs operate probabilistically and can re-trigger steps when termination signals are ambiguous. Without external, deterministic loop guards, the agent's own judgment about "done" cannot be trusted. The platform's visual canvas makes it trivially easy to wire an output back to an earlier node's input — a valid pattern (retry loops) that also enables infinite cycles.

**How to avoid:**
- Implement hard execution limits as a system-level control, not a prompt instruction: max iterations per workflow run, max total tokens per run, max wall-clock time per run.
- Add cycle detection at workflow validation time: warn (not block) when a graph has edges that could form cycles, and require explicit cycle-breaking configuration (max iterations, condition to exit).
- Implement a sliding-window repetition detector: if the same tool is called with identical arguments N times in a row, terminate and surface an error.
- Add per-node token budgets configurable in node settings, with hard limits enforced by the execution engine.
- All limits must be deterministic code, not LLM instructions ("stop after 10 steps").

**Warning signs:**
- No `max_iterations` or `max_tokens_per_run` field in the execution engine
- Workflows that reference their own output node as an input with no condition check
- Missing cost/token tracking in the execution monitor
- No circuit-breaker pattern in the run controller

**Phase to address:** Execution Engine (MVP) — implement limits before any workflow can be run. Required before beta users touch the product.

---

### Pitfall 3: Context Token Explosion Between Nodes (Look-Ahead Overload)

**What goes wrong:**
The AI-powered look-ahead feature summarizes/filters data between nodes using an LLM call. If the inter-node data payload is large (a full sales CRM export, a large document, a 10,000-row CSV), the look-ahead call sends the entire payload to the LLM. This causes: (1) context overflow when payloads exceed the model's context window, (2) latency spikes because large inputs take time to process, (3) cost explosion because input tokens dominate the bill. Multiply by 5 nodes in a chain: the problem compounds at every edge.

**Why it happens:**
The look-ahead is architecturally positioned "between nodes" and receives whatever the upstream node outputs. It's tempting to pass the raw output because it's simple. Developers underestimate how large real-world data payloads are — a single Marketing node analyzing a campaign might return gigabytes of analytics data.

**How to avoid:**
- Enforce a hard byte/token ceiling on the data that passes through any look-ahead call. Default: 8K tokens of payload. Configurable per edge, but hard-capped at model context - system prompt overhead.
- Implement tiered summarization: if payload exceeds threshold, chunk and summarize before passing to look-ahead.
- Design the look-ahead to receive metadata + sample (first N rows, first N chars) rather than full payload by default.
- Track and surface token cost per edge in the execution monitor so users can see which edges are expensive.
- Cache look-ahead results when the same data is passed to the same downstream node configuration (content hash key).

**Warning signs:**
- Look-ahead receives raw node output without size check
- No token counting before look-ahead LLM call
- No execution monitor column for "tokens used at edge X"
- Large file inputs (CSV upload, document) wired directly to look-ahead with no chunking layer

**Phase to address:** Look-Ahead System (MVP) — design the ceiling before implementing look-ahead, not after the first 100K token bill arrives.

---

### Pitfall 4: "Bag of Agents" — No Coordination Topology

**What goes wrong:**
Each node is a full specialist agent. Without a defined coordination protocol, agents pass raw outputs to each other with no structure. The receiver agent gets noisy, unfiltered context from the previous agent and makes poor decisions. Error rates compound multiplicatively — if each node has a 10% error rate, a 5-node chain has a 41% chance of at least one failure. This is the documented "17x error trap" in multi-agent systems: adding more agents amplifies errors rather than resolving them.

**Why it happens:**
The look-ahead is intended to mitigate this, but if it's treated as optional or only summarizes without validating, downstream agents still receive garbled inputs. Teams focus on individual node quality and ignore inter-node coordination contracts.

**How to avoid:**
- Define a typed inter-node data contract: each node declares what it emits (schema) and what it accepts (schema). Mismatches surface as warnings in the canvas editor, not silent failures at runtime.
- The look-ahead's primary job is schema normalization, not just summarization: it maps upstream output to the downstream node's expected input schema.
- Implement a "validation mode" that lets users test a single edge's look-ahead without running the full workflow.
- Use structured output (JSON mode) for all inter-node data, not free-form text.
- In the execution monitor, show per-node confidence/validity scores when available.

**Warning signs:**
- Look-ahead outputs free-form text with no schema enforced
- No input schema declaration in the plugin spec format
- Downstream node receiving null or unrecognized keys silently without error
- No way to test a single edge in isolation

**Phase to address:** Plugin System + Look-Ahead System (MVP) — schemas must be in the plugin spec before plugins are built.

---

### Pitfall 5: BYOK Key Exposure — API Keys Stored or Transmitted Insecurely

**What goes wrong:**
Users bring their own API keys for OpenAI, Anthropic, Google, etc. If these keys are stored in plaintext in the database, logged in execution traces, transmitted in client-side requests, or embedded in plugin configurations, they become high-value targets. A single breach exposes every user's keys across every provider they've configured. On self-hosted instances, keys stored in environment variables or config files without encryption are trivially readable by anyone with server access.

**Why it happens:**
BYOK feels simple — store the key, retrieve it when making calls. Developers ship the fast path first. Keys end up in: application logs (when API calls fail and the full request is logged), browser local storage (convenient caching), the workflow definition JSON (users paste keys into node configs), and database columns without encryption.

**How to avoid:**
- Encrypt all API keys at rest using a server-side secret (AES-256-GCM minimum). Never store plaintext keys.
- Never log API keys. Strip them from all execution logs, error messages, and debug traces. Use a log scrubber middleware.
- Keys must only ever be accessed server-side, in the execution engine process. Never transmitted to or accessible from the browser after initial entry.
- Validate that plugin JSON config fields are not being used to store API keys — provide a dedicated secrets store with reference syntax (e.g., `${secrets.openai_key}`) instead.
- For self-host Docker deployments: generate a secrets encryption key at first-run bootstrap, stored separately from the app config.
- Implement key validation on entry (test call with minimal scope) so users know immediately if a key is wrong, rather than failing silently at execution time.

**Warning signs:**
- API key visible in network tab during workflow execution
- API key appears in any log line (even truncated)
- Plugin config JSON has a free-text field that accepts "apiKey" as a key
- Keys stored in `localStorage` or `sessionStorage`
- No encryption column annotation in the database schema for the API keys table

**Phase to address:** Auth + Settings (MVP) — before any user can enter a key, the storage and transmission path must be secure. This is pre-launch blocking.

---

### Pitfall 6: LLM Context Bleed Between Workflow Runs (Data Privacy Failure)

**What goes wrong:**
Multi-agent systems share data between agents as part of normal operation. In a multi-tenant SaaS platform, a scheduling agent passing a "clean" summary to the next node was found to include the patient's complete record in its delegation message in documented healthcare workflow audits (AgentLeak benchmark). On this platform: User A's workflow output could leak into User B's workflow context if execution state is shared, cached, or if the look-ahead LLM is given a shared conversation history that includes prior runs.

**Why it happens:**
LLM context is global to the API call. If the execution engine reuses conversation threads across runs (for efficiency or continuity), prior run data persists in the context. Prompt caching optimizations on providers like Anthropic/OpenAI cache the prefix, meaning prior content can influence future calls even when the developer intends isolation.

**How to avoid:**
- Each workflow run gets a fresh, isolated LLM conversation context. No shared state between runs of different users, and no shared state between runs of the same user unless explicitly enabled with a "memory" node.
- Implement strict per-run context isolation: generate a unique run ID, and all LLM calls within that run use that ID as a namespace. Never reuse conversation IDs across users.
- For the look-ahead specifically: it must operate on the current edge's data only, with no access to historical look-ahead outputs from other runs.
- Audit logs must capture what data each LLM call received as input (for compliance), but strip PII before storing.

**Warning signs:**
- Execution engine reusing a `thread_id` or conversation history object across multiple users
- Look-ahead caching keyed only on content hash without user namespace
- No per-run context isolation in the execution state model
- Prompt caching enabled without verifying that cached prefixes don't contain user-specific data

**Phase to address:** Execution Engine (MVP) — context isolation must be a first-class design constraint, not a retrofit.

---

### Pitfall 7: Canvas Performance Collapse With Large Workflows

**What goes wrong:**
React-based canvas implementations (React Flow / xyflow) re-render all nodes on every state change by default. A workflow with 20+ nodes causes noticeable lag during dragging, zooming, and editing. At 50+ nodes, the canvas becomes unusable. Nodes outside the viewport still incur layout cost because browsers calculate layout for transformed elements even when not visible.

**Why it happens:**
The default React Flow setup passes nodes and edges as component state. Any update (drag position, connection highlight, execution status) triggers a full re-render of every node. Developers building the MVP don't optimize because performance is acceptable with 5 test nodes, then users build complex real workflows and the problem surfaces post-launch.

**How to avoid:**
- Wrap all custom node components in `React.memo` from day one to prevent unnecessary re-renders.
- Enable `onlyRenderVisibleElements` on the React Flow instance for large graphs (viewport culling).
- Never access `nodes` or `edges` arrays directly inside node components — use selector hooks to subscribe only to the specific data a component needs.
- Separate global canvas state (viewport position, zoom) from node-local state (execution status, selected) using distinct stores.
- For execution status updates streaming in during a run, update only the specific node's state, not the entire `nodes` array.

**Warning signs:**
- Node components not wrapped in `React.memo`
- `useStore((state) => state.nodes)` used inside node components (subscribes to full array)
- `onlyRenderVisibleElements` not set
- Execution status updates replacing the entire `nodes` array rather than patching individual node state

**Phase to address:** Canvas (MVP) — set the optimization patterns from the first node component written. Retrofitting is painful.

---

### Pitfall 8: Treating Orchestration as a Prompting Problem

**What goes wrong:**
The flow of execution between nodes (routing, retries, error handling, fallbacks) is controlled by LLM output rather than deterministic code. The LLM decides whether to proceed to the next node, which branch to take, and whether to retry. This makes the system non-reproducible, non-auditable, and fragile in production — the same workflow can produce different execution paths on identical inputs.

**Why it happens:**
It's architecturally elegant to have AI govern AI. A single LLM call can "decide" routing. But LLMs are probabilistic. When a production workflow fails on a Tuesday, the inability to reproduce the exact execution path makes debugging impossible. OWASP and the Hatchworks production report both identify "policy in prompts" and "hidden state" as critical anti-patterns.

**How to avoid:**
- The orchestration layer (routing between nodes, edge traversal, retry logic) must be deterministic code — a state machine or graph traversal algorithm.
- LLMs make decisions only within bounded decision points: "classify this input as type A, B, or C" (limited output space). The orchestrator then acts on that classification deterministically.
- All execution state (current node, input data, output data, retry count, run status) lives in durable storage (database/queue), not in LLM conversation history.
- Every workflow execution produces a deterministic, replayable audit log: node ID, input hash, output hash, timestamp, model used, tokens consumed.

**Warning signs:**
- Execution flow described as "the LLM will decide when to move to the next node"
- No state machine or graph traversal code in the execution engine
- Workflow execution logs contain only LLM response text, not structured state
- Retry logic implemented as a prompt instruction ("if the previous step failed, try again")

**Phase to address:** Execution Engine (MVP) — the state machine must be designed before node execution is implemented.

---

### Pitfall 9: Multi-Provider LLM Abstraction Breaks on Hidden Token Overhead

**What goes wrong:**
Different LLM providers inject hidden tokens that don't appear in the visible message list: role markers, system prompt formatting, tool definition tokens, and provider-specific wrappers. A workflow that runs within context limits on OpenAI GPT-4o silently fails on Anthropic Claude because the token overhead is calculated differently. Token counting in the platform is based on visible content, but actual billing and context window consumption includes the hidden overhead. Users hit "context exceeded" errors with no clear explanation.

**Why it happens:**
Developers build and test against one provider (usually OpenAI). The abstraction layer passes messages uniformly. Each provider's tokenizer (tiktoken for OpenAI, provider-specific for Anthropic/Google) calculates tokens differently, and tool/function definitions consume additional tokens that aren't visible in the message array.

**How to avoid:**
- Use provider-specific token counting libraries for each provider, not a single universal estimator. Never use character count as a proxy.
- Apply a conservative safety margin (15-20%) when enforcing context limits to account for hidden overhead.
- Test every workflow configuration against all supported providers, not just the development default.
- Surface the estimated token usage per node per provider in the model selector UI, so users can make informed choices before running.
- Abstract the LLM call behind an interface, but implement the token counting logic per-provider, not shared.

**Warning signs:**
- Single `countTokens(text)` function used for all providers
- Context limit checks done on message text length rather than provider tokenizer output
- No provider-specific integration tests
- Tool/function definitions not included in pre-call token estimates

**Phase to address:** LLM Integration Layer (MVP) — before multi-provider support is wired up, the per-provider abstraction and token counting must exist.

---

### Pitfall 10: 2-Week MVP Timeline Creates Security and Architecture Debt That Blocks Scale

**What goes wrong:**
Under a 2-week timeline, teams skip: proper encryption for stored keys, structured execution state (using in-memory instead of durable queue), observability (no execution logs), and input validation on plugin manifests. The MVP ships and gets traction. Now those shortcuts are production code with live users, and the cost to fix them triples: database migrations, breaking API changes, user-visible downtime. Specifically for this platform: skipping the execution state machine in favor of a simple async function means adding resumability, retries, and proper error recovery later requires a rewrite.

**Why it happens:**
Aggressive timelines incentivize solving the visible problem (make it work) over the invisible one (make it safe and structured). The architecture decisions that are hardest to change later (state management, security model, plugin schema) feel optional in week one because no users are harmed yet.

**How to avoid:**
- Identify the "load-bearing" architectural decisions that are expensive to change post-launch: execution state model, plugin schema format, API key storage, user isolation model. These get proper implementation even in MVP.
- Accept shortcuts only in areas that are genuinely reversible: UI polish, plugin library breadth, non-security-related features.
- The execution state machine, API key encryption, and per-user context isolation are non-negotiable even at MVP.
- Write the Docker self-host compose file in parallel with SaaS development — divergence between the two deployment targets is painful to reconcile later.

**Warning signs:**
- Execution state stored in a JavaScript object in memory (process restart loses all running workflows)
- API keys in plaintext in the development database schema
- Plugin loading with no schema validation ("just JSON.parse it")
- SaaS and Docker deployments diverging in their environment variable surface area

**Phase to address:** Architecture foundations (pre-coding) — these constraints must be set before any feature implementation begins.

---

## Technical Debt Patterns

Shortcuts that seem reasonable but create long-term problems.

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| In-memory execution state | Simpler to implement, no queue infra needed | Workflow state lost on restart, can't scale horizontally, no resumability | Never — use durable state even at MVP |
| Single LLM provider (OpenAI only) for dev/test | Faster development, no abstraction layer needed | Every provider added later requires retrofitting token counting, error handling, schema differences | Only if MVP explicitly excludes multi-provider |
| Unencrypted API key storage in dev | Simpler schema | Cannot ship to production. One dev env breach exposes test keys | Only in local dev with no real keys, never in staging/production |
| No input/output schema on plugin specs | Faster plugin authoring | Inter-node data becomes unvalidated free text; look-ahead quality degrades; debugging impossible | Never — schema is the plugin spec's core value |
| Plain HTTP for execution status updates (polling) | Simpler than WebSockets/SSE | Poor UX for long-running workflows; users can't see live progress | Only for MVP if workflow runs complete in <5 seconds |
| Direct database queries in execution engine | No ORM overhead | Unmaintainable as schema evolves; no audit trail | Never — use repository pattern from day one |
| Flat filesystem plugin loading | Simple to implement | No version management, no conflict resolution, path traversal risk | MVP only, with planned migration path to versioned registry |

---

## Integration Gotchas

Common mistakes when connecting to external services.

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| OpenAI API | Using `max_tokens` as context limit check | Count tokens before call using tiktoken; `max_tokens` controls output, not input |
| Anthropic Claude | Assuming same error codes as OpenAI | Anthropic uses different error structures; handle each provider's error format separately |
| Google Gemini | Treating context window as equivalent to OpenAI's | Gemini has a very large context window but different pricing tiers; token cost model differs |
| OpenRouter | Trusting that provider availability is reliable | OpenRouter routes to multiple backends; implement fallback logic for model unavailability |
| MCP tool connectors (HubSpot, Canva, Snowflake) | OAuth tokens stored in same table as API keys without expiry handling | Store OAuth tokens with expiry timestamps; implement refresh flow before token expiry |
| Cron/Scheduled triggers | Using Node.js `setInterval` for scheduling | Use a durable job scheduler (BullMQ, pg-boss) — process restarts lose in-memory schedules |
| Webhook triggers | No signature verification | Always verify webhook signatures (HMAC) before processing; without this, anyone can trigger workflows |

---

## Performance Traps

Patterns that work at small scale but fail as usage grows.

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| Look-ahead on every node connection | $50+ bills from simple test workflows | Implement look-ahead as opt-in per edge, not default on all edges | At 5+ users running multi-node workflows simultaneously |
| Synchronous LLM calls blocking the HTTP request thread | API timeouts on long workflows; frontend hangs | Execute all LLM calls in background workers; use job queue + SSE/WebSocket for status | Immediately when a node takes >30 seconds |
| Loading all plugins from filesystem on every request | Slow response times as plugin library grows | Cache parsed plugin manifests in memory; invalidate on file change (watch) or on restart | At 20+ plugins |
| Storing full workflow execution logs in primary database | Database storage costs explode; query performance degrades | Separate execution log storage (time-series DB or blob storage) from workflow definition storage | At 100 workflow runs per user |
| No connection pooling for LLM provider HTTP clients | New TCP connection overhead per LLM call; hitting connection limits | Use HTTP keep-alive and connection pooling; share a single axios/fetch instance per provider | At 10+ concurrent workflow runs |
| React Flow nodes accessing full store state | Canvas lag with 15+ nodes | Selective state subscriptions; React.memo on all node components | With 15+ nodes in a single workflow |

---

## Security Mistakes

Domain-specific security issues beyond general web security.

| Mistake | Risk | Prevention |
|---------|------|------------|
| Evaluating plugin markdown/JSON with template literals | RCE via crafted plugin files (analogous to n8n CVE-2025-68613) | Parse as pure data; never eval. Markdown → LLM prompt only, never executed |
| Prompt injection via node inputs | Attacker-controlled workflow input overwrites system prompt, causes agent to leak data or perform unauthorized actions | Implement input sanitization boundary between user data and system prompt construction; use structured inputs with typed schemas |
| Indirect prompt injection via connected tools | Malicious content in fetched web pages / documents / emails causes agents to follow hidden instructions | Treat all tool-retrieved content as untrusted; wrap in clear data boundary markers in the system prompt |
| API key in execution logs | User keys visible in server logs, especially on error paths | Implement log scrubber middleware; never log request headers or bodies without redaction; use structured logging with explicit allowlist of loggable fields |
| Docker self-host with default secrets | Users deploy without changing default SECRET_KEY or DB_PASSWORD | Generate random secrets at container first-run bootstrap; refuse to start if defaults are detected |
| Webhook trigger with no auth | Any internet actor can trigger any user's workflow | Require HMAC signature verification on all webhook triggers; provide auto-generated signing secrets per trigger |
| No tenant isolation in multi-user execution | User A's workflow can read User B's execution state or plugin configs | All database queries must be scoped to tenant/user ID at the repository layer; enforce at data access layer, not application logic |

---

## UX Pitfalls

Common user experience mistakes in this domain.

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| Showing raw LLM API errors to users | Users see "context_length_exceeded" or "rate_limit_reached" and don't know what to do | Map all LLM errors to human-readable messages with specific remediation steps ("Your workflow exceeded the model's context limit — try enabling summarization on the look-ahead between nodes 3 and 4") |
| No live execution feedback | Users click Run, see nothing for 30 seconds, assume it crashed | Stream execution status node-by-node via SSE/WebSocket; show "Node 2: Marketing Specialist — Analyzing campaign data..." in real time |
| Infinite canvas with no workflow overview | Users with 10+ node workflows can't navigate — can't find where they are | Add minimap + auto-fit-view button; show workflow breadcrumb; implement node search |
| Plugin selector with no preview | Users drag unknown plugins onto canvas, can't tell what they do | Show plugin description, skill list, and required connections on hover before dropping |
| Silent workflow failures | A look-ahead call fails quietly; downstream nodes run on empty data | All failures must be visible in the execution monitor with the specific node, error type, and whether the workflow continued or halted |
| No cost/token visibility | Users run expensive workflows unknowingly | Show estimated token cost before run (with warning threshold); show actual cost in execution log per node |
| JSON editor exposed by default | Non-technical "vibe coders" see JSON first | JSON editor should be behind the gear icon (advanced); the three selector tabs (Plugin / Skill / Model) are the default view |

---

## "Looks Done But Isn't" Checklist

Things that appear complete but are missing critical pieces.

- [ ] **Plugin loading:** Often missing schema validation — verify that unknown keys in plugin JSON are rejected, not silently ignored
- [ ] **API key settings panel:** Often missing encryption at rest — verify that keys in the database are not plaintext; check the migration file
- [ ] **Workflow execution:** Often missing durable state — verify that stopping and restarting the server doesn't lose in-progress runs
- [ ] **Look-ahead between nodes:** Often missing token ceiling — verify that a 100KB output from Node 1 is chunked before being sent to the look-ahead LLM
- [ ] **BYOK multi-provider:** Often missing per-provider error handling — verify that an Anthropic rate limit error surfaces differently from an OpenAI auth error
- [ ] **Docker self-host:** Often missing secret generation at bootstrap — verify that `docker compose up` on a fresh machine doesn't start with default/empty secrets
- [ ] **Scheduled triggers:** Often missing durability — verify that scheduled workflows survive a server restart without being lost
- [ ] **Execution monitor:** Often missing per-node token cost — verify that token usage is tracked per node, not just per workflow
- [ ] **Webhook triggers:** Often missing signature verification — verify that sending a POST with no signature header is rejected
- [ ] **Canvas performance:** Often missing `React.memo` — verify that dragging one node doesn't cause all nodes to re-render (use React DevTools Profiler)

---

## Recovery Strategies

When pitfalls occur despite prevention, how to recover.

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| Sandbox escape / RCE | HIGH | Rotate all user API keys immediately; audit execution logs for exfiltration; patch the evaluation path; notify affected users |
| Runaway cost / denial of wallet | MEDIUM | Implement kill switch to terminate all active runs; add hard token limits retroactively; refund or credit affected users; add circuit breaker before re-enabling |
| Context token explosion causing failures | LOW | Add token ceiling to look-ahead calls; redeploy; no data loss, only failed runs to re-trigger |
| API key plaintext exposure | HIGH | Encrypt existing keys (migration); rotate any keys that may have been logged; security disclosure to users |
| Canvas performance collapse at scale | MEDIUM | Add `React.memo` to node components; add `onlyRenderVisibleElements`; requires frontend-only redeploy, no data migration |
| Multi-provider token counting mismatch | LOW | Add per-provider token counting libraries; update context limit checks; redeploy; existing workflows re-run correctly |
| Execution state lost on restart | HIGH | Migrate from in-memory to durable queue; requires schema migration and data migration; all in-flight runs at time of outage are lost |

---

## Pitfall-to-Phase Mapping

How roadmap phases should address these pitfalls.

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| Sandbox escape via plugin evaluation | Plugin System (MVP) | Automated test: attempt to inject a JavaScript eval string into plugin JSON; confirm it's rejected or never executed |
| Runaway execution / denial of wallet | Execution Engine (MVP) | Integration test: create a workflow with a deliberate cycle; confirm it terminates after max_iterations with an error, not an infinite loop |
| Context token explosion in look-ahead | Look-Ahead System (MVP) | Test with a 500KB payload from Node 1; confirm look-ahead receives a truncated/chunked version |
| Bag of agents / no coordination topology | Plugin System + Look-Ahead (MVP) | Confirm plugin spec requires input/output schema; confirm look-ahead validates output matches downstream schema |
| BYOK key exposure | Auth + Settings (MVP) | Security audit: query the database; confirm keys are encrypted. Check network tab; confirm key not visible after initial save |
| LLM context bleed between runs | Execution Engine (MVP) | Integration test: run Workflow A (User 1), run Workflow B (User 2); confirm no shared LLM conversation threads |
| Canvas performance with large workflows | Canvas (MVP) | Performance test: render 30 nodes; confirm no visible lag on drag using React DevTools Profiler |
| Orchestration as prompting problem | Execution Engine (MVP) | Architecture review: confirm routing logic is deterministic code, not an LLM output |
| Multi-provider token counting mismatch | LLM Integration (MVP) | Run same workflow on OpenAI and Anthropic; confirm context limit warnings trigger at correct thresholds for each |
| MVP timeline creating unrecoverable debt | Architecture (pre-coding) | Review: execution state model, key encryption, and per-user isolation designed before feature implementation begins |

---

## Sources

- [CVE-2025-68613: Critical n8n RCE & Server Compromise | Orca Security](https://orca.security/resources/blog/cve-2025-68613-n8n-rce-vulnerability/) — HIGH confidence, official CVE documentation
- [CVE-2025-68668: n8n Sandbox Escape via Pyodide | DEV Community](https://dev.to/cverports/cve-2025-68668-n8n-sandbox-escape-when-python-breaks-the-wasm-wall-5ad3) — HIGH confidence, real CVE with reproduction steps
- [Why Your Multi-Agent System is Failing: The 17x Error Trap | Towards Data Science](https://towardsdatascience.com/why-your-multi-agent-system-is-failing-escaping-the-17x-error-trap-of-the-bag-of-agents/) — MEDIUM confidence, practitioner research
- [Orchestrating AI Agents in Production: Patterns That Actually Work | Hatchworks](https://hatchworks.com/blog/ai-agents/orchestrating-ai-agents/) — MEDIUM-HIGH confidence, production-verified patterns
- [LLM01:2025 Prompt Injection | OWASP Gen AI Security Project](https://genai.owasp.org/llmrisk/llm01-prompt-injection/) — HIGH confidence, official OWASP guidance
- [Agentic Resource Exhaustion: The Infinite Loop Attack | Medium / InstaTunnel](https://medium.com/@instatunnel/agentic-resource-exhaustion-the-infinite-loop-attack-of-the-ai-era-76a3f58c62e3) — MEDIUM confidence, documented attack pattern
- [Why AI Agents Get Stuck in Loops, and How to Prevent It | fixbrokenaiapps.com](https://www.fixbrokenaiapps.com/blog/ai-agents-infinite-loops) — MEDIUM confidence, practitioner guide
- [LLM APIs are a Synchronization Problem | Armin Ronacher](https://lucumr.pocoo.org/2025/11/22/llm-apis/) — HIGH confidence, detailed technical analysis of hidden token overhead
- [AgentLeak: A Full-Stack Benchmark for Privacy Leakage in Multi-Agent LLM Systems | arXiv](https://arxiv.org/html/2602.11510v1) — HIGH confidence, peer-reviewed research
- [AI Agent Orchestration Patterns | Azure Architecture Center / Microsoft Learn](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/ai-agent-design-patterns) — HIGH confidence, official Microsoft documentation
- [React Flow Performance Optimization | xyflow/xyflow GitHub](https://github.com/xyflow/xyflow/discussions/4975) — HIGH confidence, official library discussion
- [The Ultimate Guide to Optimize React Flow Performance | Medium](https://medium.com/@lukasz.jazwa_32493/the-ultimate-guide-to-optimize-react-flow-project-performance-42f4297b2b7b) — MEDIUM confidence, practitioner guide
- [Best Practices for AI API Cost & Throughput Management | Skywork AI](https://skywork.ai/blog/ai-api-cost-throughput-pricing-token-math-budgets-2025/) — MEDIUM confidence, multi-source synthesis

---
*Pitfalls research for: Agentic Visual Scripting SaaS Platform (Vulpin Modular)*
*Researched: 2026-02-24*
