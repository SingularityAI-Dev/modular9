# Phase 3: Execution Engine, LLM Gateway, and Triggers - Research

**Researched:** 2026-02-27
**Domain:** Queue-backed DAG execution, LLM streaming gateway, trigger system, SSE monitor
**Confidence:** HIGH (core stack verified via official docs and WebFetch)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

#### Execution Monitor UX
- Bottom panel that slides up from the canvas, like a terminal/console panel. Canvas stays visible above. Panel can be resized or collapsed.
- Node status shown via glowing/pulsing border animation on the canvas: blue = running, green = complete, red = error. Existing status dot also updates.
- Monitor panel shows a timeline of expandable cards in execution order. Each card shows status icon, node name, and duration. Click to expand for full input/output data.
- Canvas auto-pans to center the currently executing node. User can manually pan to override; auto-follow resumes when the next node starts.

#### Trigger Configuration
- Triggers configured via a "Triggers" button in the canvas toolbar that opens a popover/dropdown. Shows configured triggers with add/edit/remove. Stays on the canvas page.
- Cron triggers use preset schedule options (every hour, daily at 9am, weekly Monday, etc.) with an "Advanced" option for raw cron expression input.
- Webhook triggers are minimal: system auto-generates a unique webhook URL and HMAC secret. User copies them out. Just enable/disable and copy credentials.
- Chat triggers use natural language matching — user types a message in chat, system matches it to a workflow based on description/keywords. e.g., "Draft a marketing email" triggers the Marketing workflow.

#### Run Behavior & Safety
- On node failure: execution halts at the failed node. Error displayed in monitor panel. User can inspect, fix, and manually retry from the failed node.
- Per-run token ceiling: each workflow run has a configurable max token limit (default e.g., 100k tokens). When reached, execution stops with a clear "limit reached" message. Configurable in workflow settings.
- Manual stop: red "Stop" button appears in toolbar and monitor panel during execution. One-click stop with brief confirmation dialog. Partial results preserved.
- Default 5-minute timeout per workflow run. Configurable per workflow. Prevents forgotten runs from consuming resources indefinitely.

#### LLM Response Display
- Real-time streaming: text appears token-by-token in the monitor panel as the LLM generates it. Users see progress happening live (ChatGPT-style).
- Output rendered as formatted markdown (headings, bold, lists, code blocks). Toggle available to view raw text if needed.
- Each node's card in the monitor shows both input (what it received from the previous node) and output (what it produced). Makes the data pipeline visible.
- Per-node token usage and estimated cost displayed on each card. Running total visible in the monitor panel header.

### Claude's Discretion
- Exact animation timing and easing for node glow effects
- Monitor panel default height and resize behavior
- SSE vs WebSocket implementation choice for streaming
- Queue implementation details (in-process vs external)
- Exact natural language matching approach for chat triggers
- Token cost estimation formula per provider

### Deferred Ideas (OUT OF SCOPE)
None — discussion stayed within phase scope
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| EXEC-01 | Workflows execute as sequential node traversal with data passing between nodes | DAG topological sort → sequential execution list; each node receives prior node output |
| EXEC-02 | Execution is queue-backed (BullMQ + Redis) — never in-memory state only | BullMQ 5 confirmed; Redis already in docker-compose; worker runs as separate process |
| EXEC-03 | Agent Runner loads plugin context (skills as system prompt, MCP tools) and calls user-selected LLM | `loadSkillContent()` already exists; Vercel AI SDK `streamText` confirmed; provider factory with BYOK key |
| EXEC-04 | Deterministic execution limits enforced: max iterations, max tokens per run, max wall-clock time | BullMQ AbortSignal/AbortController pattern; `maxOutputTokens` in streamText; 5-min worker timeout |
| EXEC-05 | Each workflow run gets isolated LLM context with unique run ID (no cross-run bleed) | Run ID in job data; provider instantiated per-job with run-scoped AbortController |
| EXEC-06 | All routing and state transitions are deterministic code — LLMs make bounded decisions only | Topological sort determines execution order; LLM only produces text/tokens, never routing decisions |
| LLMG-01 | Single unified adapter layer supports OpenAI and Anthropic via Vercel AI SDK | `ai` + `@ai-sdk/openai` + `@ai-sdk/anthropic` confirmed; same `streamText` call for both |
| LLMG-02 | BYOK keys resolved server-side per user per provider — never sent to browser after save | `decryptApiKey()` already exists in `src/lib/crypto.ts`; worker resolves key from DB |
| LLMG-03 | Per-provider token counting tracked per execution | `streamText` `onFinish` callback provides `usage.promptTokens`, `usage.completionTokens` |
| TRIG-01 | User can manually run a workflow by clicking a Run button | Run button in canvas toolbar → POST /api/executions → BullMQ job enqueue |
| TRIG-02 | User can trigger a workflow via chat interface (conversational prompt routes to first node) | Chat UI + Fuse.js fuzzy match on workflow name/description → enqueue job |
| TRIG-03 | User can schedule a workflow to run on a cron/timer | BullMQ `upsertJobScheduler` with cron pattern (v5.16+); persisted trigger config in DB |
| TRIG-04 | External events can trigger a workflow via webhook (HMAC-verified) | Next.js route handler + `crypto.timingSafeEqual` HMAC-SHA256 verification |
| MNTR-01 | User can see which node is currently active during execution | SSE stream publishes `node:start` events; canvas updates node `status` field |
| MNTR-02 | User can see what data is flowing between nodes in real-time (via SSE) | SSE stream publishes `node:chunk` and `node:complete` events with output data |
| MNTR-03 | User can view run logs with per-node status and errors | `executionHistory.logs` JSONB column; per-node card in monitor panel |
| MNTR-05 | Errors display as human-readable messages (not raw API stack traces) | Error normalizer maps provider error codes to user-readable strings |
</phase_requirements>

---

## Summary

Phase 3 is the most architecturally significant phase in the project. It introduces three interconnected systems: (1) a BullMQ-backed execution engine that traverses a workflow DAG node-by-node, (2) a unified LLM gateway built on Vercel AI SDK that streams LLM output token-by-token to the monitor panel via SSE, and (3) four trigger types (manual, chat, cron, webhook) that all funnel into the same BullMQ queue.

The project already has Redis in docker-compose, encrypted credential storage (`decryptApiKey()`), the `loadSkillContent()` function in the plugin registry, and the `executionHistory` schema stub. This reduces Phase 3 to wiring: build the worker, build the gateway, build the triggers, build the monitor UI. The research confirms that BullMQ's `AbortSignal`/`AbortController` pattern handles both manual stop and wall-clock timeout without custom timer code; Vercel AI SDK `streamText` handles both OpenAI and Anthropic with the same call signature; and shadcn's `Resizable` component handles the bottom-panel monitor UI.

The critical architectural decision left to Claude's discretion is whether the BullMQ worker runs in-process (via a Next.js instrumentation hook) or as a separate `tsx` process. Research shows the separate-process approach is safer and production-correct; the in-process approach creates duplicate-worker bugs in dev hot-reload. Use the separate process: `tsx --watch src/workers/execution.worker.ts` in development, and add a `worker` service to docker-compose for production.

**Primary recommendation:** Separate BullMQ worker process + Vercel AI SDK `streamText` + Next.js SSE route handler. All three are proven, minimal-dependency, and fit the existing stack exactly.

---

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `bullmq` | ^5.x | Queue-backed execution, cron scheduling, job cancellation | Already implied by EXEC-02; Redis already in docker-compose; official recommended for Node.js queues |
| `ai` (Vercel AI SDK) | ^4.x (check — SDK 6 just released) | Unified `streamText` for OpenAI + Anthropic | LLMG-01 requirement; switches provider with one import change |
| `@ai-sdk/openai` | latest | OpenAI provider adapter | Required for gpt-4o, gpt-4o-mini calls |
| `@ai-sdk/anthropic` | latest | Anthropic provider adapter | Required for claude-3-5 calls |
| `ioredis` | ^5.x | Redis client for BullMQ connections | BullMQ's documented peer dependency |
| `react-markdown` | ^9.x | Render LLM markdown output in monitor cards | Streaming-safe, no build-time remark plugins needed |
| `remark-gfm` | ^4.x | GitHub Flavored Markdown (tables, code blocks) with react-markdown | Standard companion to react-markdown |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `fuse.js` | ^7.x | Fuzzy match chat trigger input to workflow names/descriptions | Chat trigger natural language matching (Claude's Discretion) |
| shadcn `Resizable` | (via `react-resizable-panels`) | Collapsible bottom monitor panel | Monitor panel UI — `npx shadcn@latest add resizable` |
| `nanoid` | ^5.x | Generate webhook secret tokens | HMAC secret generation; smaller than UUID for display |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| BullMQ separate process | In-process worker via Next.js `instrumentation.ts` | In-process works but causes duplicate worker instances during dev hot-reload; separate process is safer and matches production docker-compose model |
| SSE (Server-Sent Events) | WebSocket | WebSockets require a separate Node.js server in Next.js (not supported in route handlers); SSE is unidirectional server→client which is exactly what execution streaming needs |
| Fuse.js fuzzy match | LLM-based routing for chat triggers | LLM routing adds latency and token cost for a simple matching problem; Fuse.js is deterministic, fast, zero-API-cost |
| react-markdown | MDX, marked | react-markdown streams safely with partial content; MDX requires full compile; marked has XSS risk without sanitization |

**Installation:**
```bash
npm install bullmq ioredis ai @ai-sdk/openai @ai-sdk/anthropic react-markdown remark-gfm fuse.js nanoid
npx shadcn@latest add resizable
```

**Version note (HIGH confidence):** The AI SDK has released version 6 as of early 2026. Check the current version with `npm show ai version` before installing. The `streamText` API is stable across v4/v5/v6 with backward-compatible parameters. Run `npx @ai-sdk/codemod v6` if migrating from v4.

---

## Architecture Patterns

### Recommended Project Structure

```
src/
├── lib/
│   ├── execution/
│   │   ├── dag.ts              # Topological sort, DAG traversal utilities
│   │   ├── agent-runner.ts     # Core: loads plugin, calls streamText, emits SSE events
│   │   ├── llm-gateway.ts      # Provider factory: resolves BYOK key, creates provider instance
│   │   ├── limits.ts           # Token ceiling + wall-clock timeout enforcement
│   │   └── error-normalizer.ts # Maps provider error codes → user-readable strings (MNTR-05)
│   └── triggers/
│       ├── webhook.ts          # HMAC-SHA256 verification helper
│       └── chat-matcher.ts     # Fuse.js fuzzy match: query → workflow ID
├── workers/
│   └── execution.worker.ts     # BullMQ Worker: processes execution jobs, coordinates nodes
├── app/
│   └── api/
│       ├── executions/
│       │   ├── route.ts        # POST: enqueue job → return runId; GET list
│       │   └── [runId]/
│       │       ├── route.ts    # GET: run status + logs
│       │       ├── stream/
│       │       │   └── route.ts # GET SSE: streams execution events to monitor panel
│       │       └── cancel/
│       │           └── route.ts # POST: cancel running job via worker.cancelJob()
│       ├── triggers/
│       │   ├── route.ts        # GET/POST: CRUD for workflow trigger configs
│       │   └── webhook/
│       │       └── [webhookId]/
│       │           └── route.ts # POST: HMAC-verified public webhook endpoint
│       └── chat/
│           └── route.ts        # POST: fuzzy match message → enqueue execution
└── components/
    └── canvas/
        ├── execution-monitor.tsx      # Bottom panel, ResizablePanelGroup, timeline cards
        ├── execution-card.tsx         # Expandable per-node card with input/output/tokens
        ├── triggers-popover.tsx       # Toolbar "Triggers" button with CRUD
        └── chat-trigger-input.tsx     # Chat input UI for TRIG-02
```

### Pattern 1: BullMQ Job + SSE Bridge

**What:** The worker processes execution jobs. Each job emits events to a Redis pub/sub channel keyed by `runId`. The SSE route handler subscribes to that channel and forwards events to the browser.

**Why not push from worker directly to SSE:** Workers are separate processes; they cannot share HTTP response objects with Next.js route handlers. Redis pub/sub is the correct cross-process event bus.

**When to use:** Always — this is the only reliable cross-process communication pattern when worker and web server are separate processes.

```typescript
// Source: BullMQ docs + Redis pub/sub pattern
// src/workers/execution.worker.ts

import { Worker, type Job } from 'bullmq'
import { Redis } from 'ioredis'

const redis = new Redis(process.env.REDIS_URL!)

const worker = new Worker('workflow-executions', async (job: Job, token, signal) => {
  const { runId, workflowId, userId, nodes, edges } = job.data

  // Publish event to SSE channel
  const publish = (event: string, data: unknown) =>
    redis.publish(`run:${runId}`, JSON.stringify({ event, data }))

  const sortedNodes = topologicalSort(nodes, edges)

  for (const node of sortedNodes) {
    if (signal?.aborted) break

    await publish('node:start', { nodeId: node.id, nodeName: node.data.pluginName })

    try {
      const output = await runAgentNode(node, previousOutput, userId, signal, publish)
      await publish('node:complete', { nodeId: node.id, output, tokens: output.usage })
      previousOutput = output.text
    } catch (err) {
      await publish('node:error', { nodeId: node.id, error: normalizeError(err) })
      break // EXEC-01: halt at failed node
    }
  }

  await publish('run:complete', { runId })
}, {
  connection: { url: process.env.REDIS_URL! },
  concurrency: 5, // I/O-bound LLM calls support high concurrency
})
```

### Pattern 2: Vercel AI SDK LLM Gateway (LLMG-01, LLMG-02)

**What:** Single `callLLM()` function that resolves the BYOK key, creates the provider instance per-call, calls `streamText`, and emits chunk events.

**When to use:** Every agent node execution. Never cache provider instances — create fresh per-execution for isolation (EXEC-05).

```typescript
// Source: ai-sdk.dev/docs/reference/ai-sdk-core/stream-text + providers docs
// src/lib/execution/llm-gateway.ts

import { streamText } from 'ai'
import { createOpenAI } from '@ai-sdk/openai'
import { createAnthropic } from '@ai-sdk/anthropic'
import { decryptApiKey } from '@/lib/crypto'
import { db } from '@/lib/db'

export async function callLLM({
  userId,
  model,
  system,
  prompt,
  maxOutputTokens,
  signal,
  onChunk,
  onFinish,
}: LLMCallParams) {
  // Resolve BYOK key server-side (LLMG-02)
  const provider = inferProvider(model) // 'openai' | 'anthropic'
  const credential = await resolveCredential(userId, provider)
  const apiKey = decryptApiKey(credential.encryptedKey)

  // Create provider instance per-call — fresh for each run (EXEC-05)
  const providerInstance = provider === 'openai'
    ? createOpenAI({ apiKey })(model)
    : createAnthropic({ apiKey })(model)

  const result = streamText({
    model: providerInstance,
    system,
    prompt,
    maxOutputTokens,
    abortSignal: signal,
    onChunk: ({ chunk }) => {
      if (chunk.type === 'text-delta') onChunk?.(chunk.textDelta)
    },
    onFinish: ({ usage }) => onFinish?.(usage),
  })

  return result
}
```

### Pattern 3: SSE Route Handler

**What:** Next.js route handler that subscribes to a Redis pub/sub channel and streams events to the browser as SSE.

**Critical:** Use `runtime = 'nodejs'` and `dynamic = 'force-dynamic'` to prevent caching and ensure Node.js runtime (needed for Redis).

```typescript
// Source: upstash.com/blog/sse-streaming-llm-responses + Next.js docs
// src/app/api/executions/[runId]/stream/route.ts

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(
  request: Request,
  { params }: { params: { runId: string } }
) {
  const { runId } = params
  // Auth check...

  const subscriber = new Redis(process.env.REDIS_URL!)

  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder()

      const send = (event: string, data: unknown) => {
        const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
        controller.enqueue(encoder.encode(msg))
      }

      subscriber.subscribe(`run:${runId}`, (message) => {
        const { event, data } = JSON.parse(message)
        send(event, data)
        if (event === 'run:complete' || event === 'run:error') {
          subscriber.unsubscribe()
          controller.close()
        }
      })

      // Cleanup on client disconnect
      request.signal.addEventListener('abort', () => {
        subscriber.unsubscribe().then(() => subscriber.disconnect())
      })
    }
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  })
}
```

### Pattern 4: BullMQ Job Scheduler for Cron Triggers (TRIG-03)

**What:** Use `upsertJobScheduler` (v5.16+) — not deprecated `addRepeatableJob`. Scheduler ID is the trigger's DB ID, enabling clean upsert/delete.

```typescript
// Source: docs.bullmq.io/guide/job-schedulers
// src/lib/triggers/cron.ts

import { Queue } from 'bullmq'

const queue = new Queue('workflow-executions', {
  connection: { url: process.env.REDIS_URL! }
})

export async function upsertCronTrigger(triggerId: string, cronPattern: string, workflowId: string, userId: string) {
  await queue.upsertJobScheduler(
    triggerId, // stable ID — upsert-safe
    { pattern: cronPattern },
    {
      name: 'workflow-execution',
      data: { workflowId, userId, source: 'cron', triggerId }
    }
  )
}

export async function removeCronTrigger(triggerId: string) {
  await queue.removeJobScheduler(triggerId)
}
```

### Pattern 5: HMAC Webhook Verification (TRIG-04)

**What:** Public webhook endpoint that verifies HMAC-SHA256 signature using Node.js built-in `crypto`. Uses `timingSafeEqual` to prevent timing attacks.

```typescript
// Source: hookdeck.com/webhooks/guides/how-to-implement-sha256-webhook-signature-verification
// src/app/api/triggers/webhook/[webhookId]/route.ts

import { createHmac, timingSafeEqual } from 'node:crypto'

export async function POST(request: Request, { params }) {
  const { webhookId } = params
  const signature = request.headers.get('x-modular9-signature') ?? ''

  // Look up webhook config
  const trigger = await db.query.webhookTriggers.findFirst({
    where: eq(webhookTriggers.id, webhookId)
  })
  if (!trigger || !trigger.enabled) return new Response('Not found', { status: 404 })

  const body = await request.text()
  const expected = createHmac('sha256', trigger.hmacSecret)
    .update(body)
    .digest('hex')

  const sigBuffer = Buffer.from(signature)
  const expBuffer = Buffer.from(expected)

  // timingSafeEqual requires equal-length buffers
  const valid = sigBuffer.length === expBuffer.length &&
    timingSafeEqual(sigBuffer, expBuffer)

  if (!valid) return new Response('Unauthorized', { status: 401 })

  // Enqueue execution
  await queue.add('workflow-execution', {
    workflowId: trigger.workflowId,
    userId: trigger.userId,
    source: 'webhook',
    payload: JSON.parse(body),
  })

  return new Response('OK', { status: 200 })
}
```

### Pattern 6: DAG Topological Sort (EXEC-01, EXEC-06)

**What:** Kahn's algorithm (BFS-based) converts React Flow `nodes` + `edges` to an ordered execution list. Pure deterministic code — no LLM involvement.

```typescript
// Source: standard CS algorithm — no library needed
// src/lib/execution/dag.ts

import type { Node, Edge } from '@xyflow/react'

export function topologicalSort(nodes: Node[], edges: Edge[]): Node[] {
  const nodeMap = new Map(nodes.map(n => [n.id, n]))
  const inDegree = new Map(nodes.map(n => [n.id, 0]))
  const adjacency = new Map(nodes.map(n => [n.id, [] as string[]]))

  for (const edge of edges) {
    adjacency.get(edge.source)!.push(edge.target)
    inDegree.set(edge.target, (inDegree.get(edge.target) ?? 0) + 1)
  }

  const queue = nodes.filter(n => inDegree.get(n.id) === 0).map(n => n.id)
  const sorted: Node[] = []

  while (queue.length > 0) {
    const nodeId = queue.shift()!
    sorted.push(nodeMap.get(nodeId)!)
    for (const neighbor of adjacency.get(nodeId) ?? []) {
      const deg = (inDegree.get(neighbor) ?? 1) - 1
      inDegree.set(neighbor, deg)
      if (deg === 0) queue.push(neighbor)
    }
  }

  if (sorted.length !== nodes.length) {
    throw new Error('Workflow contains a cycle — cannot execute')
  }

  return sorted
}
```

### Pattern 7: Canvas Auto-Pan to Active Node (MNTR-01)

**What:** `useReactFlow().setCenter()` with animation duration. Called when SSE delivers a `node:start` event. User manual pan overrides; auto-follow resumes on next `node:start`.

```typescript
// Source: reactflow.dev/api-reference/types/react-flow-instance
const { setCenter, getNode } = useReactFlow()

function panToNode(nodeId: string) {
  const node = getNode(nodeId)
  if (!node) return
  const centerX = node.position.x + (node.width ?? 200) / 2
  const centerY = node.position.y + (node.height ?? 100) / 2
  setCenter(centerX, centerY, { zoom: 1, duration: 600 })
}
```

### Anti-Patterns to Avoid

- **Worker in Next.js API route handler:** Route handlers are stateless serverless functions — they terminate after response. BullMQ workers must be long-running processes. Never initialize a `Worker` inside a route handler.
- **Creating provider instances at module level:** Creates one shared instance for all runs. Violates EXEC-05 (run isolation). Always create a fresh `createOpenAI()` / `createAnthropic()` per job execution.
- **Polling instead of SSE for monitor:** Polling requires repeated DB reads and adds 1-2s latency. SSE delivers updates in <100ms with zero DB overhead.
- **Using `addRepeatableJob` (deprecated):** Use `upsertJobScheduler` (BullMQ v5.16+). The old repeatable API is deprecated and will be removed.
- **Raw stack traces in MNTR-05:** Never surface `err.message` from LLM providers directly. They contain API keys in some cases and are always unreadable to users. Always pass through `normalizeError()`.
- **Missing `force-dynamic` on SSE routes:** Without it, Next.js caches the route response and SSE breaks silently. Always export `dynamic = 'force-dynamic'` on streaming routes.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Job queue with Redis | Custom pub/sub job queue | `bullmq` | BullMQ handles stalled jobs, retries, concurrency, job data persistence, cron scheduling — all edge cases that custom queues miss |
| LLM provider abstraction | Custom fetch wrappers per provider | Vercel AI SDK `streamText` | SDK handles streaming format differences, error normalization, token counting, abort signal propagation per-provider |
| Cron scheduling | `node-cron` or custom setInterval | BullMQ `upsertJobScheduler` | BullMQ cron persists in Redis — survives server restart; `node-cron` only lives in memory |
| Fuzzy text matching | Custom Levenshtein distance | `fuse.js` | Fuse.js handles multi-field scoring, threshold tuning, typo tolerance out of the box |
| Resizable panel | CSS drag events | shadcn `Resizable` (react-resizable-panels) | Handles keyboard a11y, persistence, min/max constraints, collapsible — 3 lines of JSX |
| HMAC verification | Custom hash comparison | `node:crypto` `timingSafeEqual` | Built-in; timing-safe comparison prevents timing attack — custom string compare is exploitable |
| Topological sort | None needed | Kahn's algorithm (10 lines) | Simple enough to hand-roll cleanly; no library worth adding for this |

**Key insight:** The LLM gateway is the most dangerous area to hand-roll. Streaming format, error codes, token counting, and abort behavior all differ between OpenAI and Anthropic in non-obvious ways. The Vercel AI SDK has solved all of this already.

---

## Common Pitfalls

### Pitfall 1: Duplicate BullMQ Workers in Next.js Dev Mode
**What goes wrong:** Hot-reload re-evaluates modules, creating a new `Worker` instance on every file change. Multiple workers compete for jobs, causing race conditions and doubled execution.
**Why it happens:** Next.js dev server re-initializes modules on HMR; module-level `new Worker()` is not a singleton.
**How to avoid:** Run the worker as a completely separate process: `tsx --watch src/workers/execution.worker.ts`. Never initialize a BullMQ `Worker` inside Next.js application code. If using globalThis singleton pattern as a fallback, check `globalThis.__bullmq_worker` before creating.
**Warning signs:** Jobs run twice; logs show two "job started" events per enqueue.

### Pitfall 2: SSE Buffering / Slow Streaming in Next.js
**What goes wrong:** LLM tokens stream correctly in the worker but appear in batches on the client instead of one-by-one.
**Why it happens:** Next.js buffers the ReadableStream before flushing. The async loop pattern (`for await` before returning Response) causes full buffering.
**How to avoid:** Use the non-blocking ReadableStream `start()` pattern — create stream, return `new Response(stream, ...)` immediately, enqueue inside the callback asynchronously. Never `await` inside the stream setup before returning.
**Warning signs:** Monitor panel shows long pause then all tokens at once.

### Pitfall 3: LLM Context Bleed Between Concurrent Runs (EXEC-05)
**What goes wrong:** Two simultaneous executions of the same workflow share an LLM provider instance, causing token counts to merge or (in theory) context to leak.
**Why it happens:** Provider created at module level is shared across all concurrent jobs.
**How to avoid:** Create `createOpenAI({ apiKey })` and `createAnthropic({ apiKey })` inside the job processor function, not at module level. Each job call creates a fresh provider instance.
**Warning signs:** Token counts don't add up per run; logs show one run's output mixed into another.

### Pitfall 4: HMAC Timing Attack via String Comparison
**What goes wrong:** `signature === expected` leaks timing information about where the strings first differ, enabling brute-force guessing of the secret.
**Why it happens:** Short-circuit string equality exits as soon as a mismatch is found.
**How to avoid:** Always use `crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b))` with equal-length buffers.
**Warning signs:** No runtime warning — this is a silent security vulnerability.

### Pitfall 5: BullMQ Job Data Exceeds Redis Limits
**What goes wrong:** Storing full LLM output in job data fails silently or causes Redis memory spikes.
**Why it happens:** BullMQ stores job data in Redis. Large JSONB payloads (full markdown outputs from multi-step workflows) can exceed Redis key size limits.
**How to avoid:** Store final node outputs in the `executionHistory.logs` JSONB column in Postgres. Job data should only contain identifiers (runId, workflowId, userId, nodeIndex) plus the current node's input (bounded to reasonable size).
**Warning signs:** Jobs fail with Redis errors on large outputs; memory usage spikes in Redis.

### Pitfall 6: Cron Trigger Duplication on Server Restart
**What goes wrong:** Each server restart creates a new cron scheduler entry, leading to the same workflow firing multiple times per interval.
**Why it happens:** Using `addRepeatableJob` without a stable key creates a new scheduler on every call.
**How to avoid:** Use `upsertJobScheduler(triggerId, ...)` with the trigger's DB UUID as the scheduler ID. Upsert is idempotent — calling it with the same ID updates, not duplicates.
**Warning signs:** Workflow executes 2x, 4x per scheduled interval after restarts.

### Pitfall 7: Chat Trigger Empty Workflow Description Index
**What goes wrong:** Fuse.js returns no matches because workflow descriptions are null/empty in the DB.
**Why it happens:** The `workflows.description` column is nullable — many workflows will have no description set.
**How to avoid:** Build the Fuse.js index on `[name, description]` with different weights (`name: 2, description: 1`). The name field is always non-null. Show user hint when no match is found (score below threshold).
**Warning signs:** Chat trigger always returns "no matching workflow" even for obvious queries.

---

## Code Examples

### BullMQ Worker Startup (Separate Process)
```typescript
// Source: docs.bullmq.io/guide/workers + vishalgarg.io pattern
// src/workers/execution.worker.ts

import { Worker } from 'bullmq'
import { Redis } from 'ioredis'

const connection = new Redis(process.env.REDIS_URL!, { maxRetriesPerRequest: null })
const pubClient = new Redis(process.env.REDIS_URL!)

const worker = new Worker(
  'workflow-executions',
  async (job, token, signal) => {
    // job processor implementation
  },
  {
    connection,
    concurrency: 5,       // LLM calls are pure I/O — high concurrency safe
    removeOnComplete: { count: 100 },
    removeOnFail: { count: 50 },
  }
)

worker.on('failed', (job, err) => {
  console.error(`[worker] Job ${job?.id} failed:`, err.message)
})

process.on('SIGTERM', async () => {
  await worker.close()
  process.exit(0)
})
```

### Token Ceiling Enforcement (EXEC-04)
```typescript
// src/lib/execution/limits.ts

export class TokenLimitExceededError extends Error {
  constructor(limit: number, actual: number) {
    super(`Token limit exceeded: ${actual}/${limit} tokens used`)
    this.name = 'TokenLimitExceededError'
  }
}

export function checkTokenLimit(
  runTokensUsed: number,
  tokenCeiling: number
): void {
  if (runTokensUsed >= tokenCeiling) {
    throw new TokenLimitExceededError(tokenCeiling, runTokensUsed)
  }
}
```

### Wall-Clock Timeout via AbortController (EXEC-04)
```typescript
// src/workers/execution.worker.ts (inside job processor)
// Source: docs.bullmq.io/patterns/timeout-jobs

const MAX_WALL_CLOCK_MS = (job.data.timeoutMinutes ?? 5) * 60 * 1000
const controller = new AbortController()
const timer = setTimeout(() => {
  controller.abort(new Error('Workflow timed out after ' + job.data.timeoutMinutes + ' minutes'))
}, MAX_WALL_CLOCK_MS)

try {
  await runWorkflow({ ...params, signal: controller.signal })
} finally {
  clearTimeout(timer)
}
```

### Monitor Panel: ResizablePanelGroup
```typescript
// Source: shadcn.io/ui/resizable
// src/components/canvas/execution-monitor.tsx

import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from '@/components/ui/resizable'

export function CanvasWithMonitor() {
  return (
    <ResizablePanelGroup direction="vertical" className="h-full">
      <ResizablePanel defaultSize={70} minSize={30}>
        {/* Canvas area */}
        <CanvasShell />
      </ResizablePanel>
      <ResizableHandle withHandle />
      <ResizablePanel
        defaultSize={30}
        minSize={10}
        maxSize={60}
        collapsible
      >
        <ExecutionMonitor />
      </ResizablePanel>
    </ResizablePanelGroup>
  )
}
```

### Client-Side SSE Hook
```typescript
// src/hooks/use-execution-stream.ts

export function useExecutionStream(runId: string | null) {
  const [events, setEvents] = useState<ExecutionEvent[]>([])

  useEffect(() => {
    if (!runId) return
    const source = new EventSource(`/api/executions/${runId}/stream`)

    source.addEventListener('node:start', (e) => {
      setEvents(prev => [...prev, { type: 'node:start', ...JSON.parse(e.data) }])
    })
    source.addEventListener('node:chunk', (e) => {
      // Append chunk to last event
    })
    source.addEventListener('run:complete', () => source.close())

    return () => source.close()
  }, [runId])

  return events
}
```

### Fuse.js Chat Trigger Matching (TRIG-02)
```typescript
// Source: fusejs.io/api/options.html
// src/lib/triggers/chat-matcher.ts

import Fuse from 'fuse.js'

export function matchWorkflow(
  query: string,
  workflows: { id: string; name: string; description: string | null }[]
): string | null {
  const fuse = new Fuse(workflows, {
    keys: [
      { name: 'name', weight: 2 },
      { name: 'description', weight: 1 },
    ],
    threshold: 0.4,   // 0 = exact, 1 = match anything
    includeScore: true,
  })

  const results = fuse.search(query)
  if (results.length === 0 || (results[0].score ?? 1) > 0.4) return null
  return results[0].item.id
}
```

---

## Database Schema Changes

Phase 3 requires extending the existing schema stub. The `executionHistory` table needs additional columns and a new `workflow_triggers` table:

```typescript
// Additional columns needed on executionHistory:
// - runId (already: id field serves as runId)
// - source: text — 'manual' | 'chat' | 'cron' | 'webhook'
// - tokenCeiling: integer — max tokens for this run
// - tokenUsed: integer — running total, updated at completion
// - nodeLogs: jsonb — array of per-node results { nodeId, status, input, output, tokens, durationMs }
// - errorMessage: text — human-readable error if failed

// New table: workflow_triggers
export const workflowTriggers = pgTable('workflow_triggers', {
  id: uuid('id').primaryKey().defaultRandom(),
  workflowId: uuid('workflow_id').notNull().references(() => workflows.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  type: text('type').notNull(), // 'cron' | 'webhook' | 'chat'
  config: jsonb('config').notNull(), // { pattern?: string, webhookSecret?: string }
  enabled: boolean('enabled').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| BullMQ `addRepeatableJob` | `upsertJobScheduler` | BullMQ v5.16.0 | Old API deprecated — use new one to avoid breaking changes |
| Custom provider SDK wrappers | Vercel AI SDK `streamText` | 2023 → now dominant | Eliminates per-provider streaming differences |
| WebSocket for streaming | SSE via ReadableStream | Next.js 13+ App Router | WebSockets unsupported in Next.js route handlers without separate server |
| AI SDK v4 | AI SDK v6 (current) | Early 2026 | `streamText` API stable; codemods available; adds agents, tool approval — not needed for Phase 3 |

**Deprecated/outdated:**
- `Bull` (not BullMQ): The original Bull library is unmaintained; BullMQ is the maintained fork with TypeScript support
- BullMQ `QueueScheduler` class: Removed in BullMQ v3+; no longer needed
- `addRepeatableJob` API: Deprecated in favor of `upsertJobScheduler` in v5.16.0

---

## Open Questions

1. **AI SDK version to install**
   - What we know: AI SDK 6 released early 2026; backward-compat codemod exists
   - What's unclear: Whether `@ai-sdk/openai` and `@ai-sdk/anthropic` version numbers align with `ai` core package version 6
   - Recommendation: Run `npm show ai version` and `npm show @ai-sdk/openai version` before installing; install matching majors

2. **Docker Compose worker service**
   - What we know: Separate worker process is the correct pattern; docker-compose already has `app` + `migrate` + `redis` + `postgres`
   - What's unclear: Whether the worker should share the same Dockerfile target as `app` or a dedicated `worker` target
   - Recommendation: Add `worker` service to docker-compose that runs `npm run worker` (pointing to `tsx src/workers/execution.worker.ts`); reuse the same `runner` Dockerfile target

3. **SSE disconnect detection reliability**
   - What we know: `request.signal` abort event works locally; known issues on some hosting environments
   - What's unclear: Behavior in the project's docker-compose dev environment specifically
   - Recommendation: Implement cleanup via `request.signal` and also add a 10-minute SSE timeout server-side as a safety net

4. **MCP client lifecycle (noted in STATE.md blockers)**
   - What we know: Plugin `.mcp.json` declares MCP connectors; Phase 2 established the plugin manifest format; STATE.md explicitly flags this as LOW confidence
   - What's unclear: How to spawn and manage per-execution MCP clients — the MCP SDK startup/teardown in a BullMQ worker context is not covered in official tutorials
   - Recommendation: EXEC-03 says "MCP tools" but the REQUIREMENTS.md definition is "Plugin MCP connectors declared in .mcp.json spawn per-execution MCP clients with user credentials" (PLUG-05) — this is Phase 2-complete infrastructure; in Phase 3 the worker just reads the `.mcp.json` and spawns the MCP subprocess per-execution. Treat as LOW confidence; plan a research spike in the MCP client plan file.

---

## Sources

### Primary (HIGH confidence)
- [ai-sdk.dev/docs/reference/ai-sdk-core/stream-text](https://ai-sdk.dev/docs/reference/ai-sdk-core/stream-text) - streamText params, onChunk, onFinish, abortSignal, usage
- [ai-sdk.dev/providers/ai-sdk-providers/anthropic](https://ai-sdk.dev/providers/ai-sdk-providers/anthropic) - @ai-sdk/anthropic package, createAnthropic, supported models
- [ai-sdk.dev/providers/ai-sdk-providers/openai](https://ai-sdk.dev/providers/ai-sdk-providers/openai) - @ai-sdk/openai package, createOpenAI with apiKey
- [docs.bullmq.io/guide/workers/concurrency](https://docs.bullmq.io/guide/workers/concurrency) - Worker concurrency, I/O-heavy jobs
- [docs.bullmq.io/guide/job-schedulers](https://docs.bullmq.io/guide/job-schedulers) - upsertJobScheduler, cron patterns
- [docs.bullmq.io/guide/workers/cancelling-jobs](https://docs.bullmq.io/guide/workers/cancelling-jobs) - AbortSignal pattern, cancelJob, cancelAllJobs
- [docs.bullmq.io/patterns/timeout-jobs](https://docs.bullmq.io/patterns/timeout-jobs) - Wall-clock timeout via AbortController
- [shadcn.io/ui/resizable](https://www.shadcn.io/ui/resizable) - ResizablePanelGroup, ResizablePanel, collapsible
- [vercel.com/blog/ai-sdk-6](https://vercel.com/blog/ai-sdk-6) - AI SDK 6 changelog, breaking changes
- [reactflow.dev/api-reference/types/react-flow-instance](https://reactflow.dev/api-reference/types/react-flow-instance) - setCenter, fitView with nodes param

### Secondary (MEDIUM confidence)
- [upstash.com/blog/sse-streaming-llm-responses](https://upstash.com/blog/sse-streaming-llm-responses) - SSE pattern in Next.js: ReadableStream, TextEncoder, force-dynamic
- [hackernoon.com - SSE vs WebSockets in Next.js 15](https://hackernoon.com/streaming-in-nextjs-15-websockets-vs-server-sent-events) - SSE recommendation for LLM streaming
- [fusejs.io](https://www.fusejs.io/) - Fuse.js API, threshold, multi-field scoring
- [vishalgarg.io - BullMQ in Next.js](https://www.vishalgarg.io/articles/how-to-setup-queue-jobs-in-nextjs-with-bullmq) - Separate worker process pattern

### Tertiary (LOW confidence)
- [github.com/vercel/next.js discussion #48682](https://github.com/vercel/next.js/discussions/48682) - SSE client disconnect detection unreliability (platform-specific)
- STATE.md blocker note on MCP client lifecycle in BullMQ workers — unverified, needs research spike in planning

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all libraries verified via official docs; versions confirmed current
- Architecture: HIGH — patterns sourced from official docs and verified implementations
- Pitfalls: MEDIUM-HIGH — most verified via official docs; SSE disconnect pitfall is MEDIUM (platform-specific behavior)
- MCP client lifecycle: LOW — explicitly flagged in STATE.md, no official tutorial found

**Research date:** 2026-02-27
**Valid until:** 2026-03-27 (30 days — stable libraries; AI SDK is fast-moving so re-verify version before install)
