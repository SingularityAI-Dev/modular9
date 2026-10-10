# Architecture

Modular9 is a Next.js 16 visual workflow orchestrator: a React Flow canvas, a filesystem plugin registry, and a DAG execution engine that runs identically in two deployment shapes. This document covers the moving parts and the invariants that hold them together.

<p align="center">
  <img src="assets/architecture.svg" alt="Vercel web tier enqueues a job onto Upstash Redis and returns immediately; a Render worker consumes it, executes the DAG, and publishes run events back through Redis to the browser." width="100%"/>
</p>

## Runtime topology

There is one codebase and two execution paths.

**Cloud.** The Vercel web tier validates a trigger, enqueues a BullMQ job on Upstash Redis, and returns immediately with a run id. A Render worker consumes the job and executes the workflow DAG with no serverless timeout, publishing run events to a `run:{runId}` Redis channel. A Vercel Server-Sent-Events endpoint subscribes to that channel and streams events to the browser. The worker self-pings `/health` to stay warm on Render's free tier.

**Local.** With `FORCE_INLINE_EXECUTION=true` in `.env.local`, the same DAG runs in-process through the inline executor and an in-memory event bus. No Redis is required. The inline executor is held at parity with the worker: pinned output, knowledge-base query overrides, retry-resume replay, post-complete workflow summaries, and edge-keyed fan-in all match. Parity is a maintained property, not an accident; the changelog records each gap as it was closed.

## The execution engine

The canvas is a directed acyclic graph of three node types: triggers, specialists, and connectors (plus a knowledge-base node). The engine resolves it as a DAG, not a linear chain. Independent branches execute in parallel, and several parents may converge on one child.

**Fan-in keys by edge id, never by target node id.** When a node has N incoming edges, the per-edge filtered inputs are stored under the edge id. Keying by target node id would mean only the last-written parent survived and the other N-1 contributions would be silently discarded. This is the property that makes fan-out and fan-in patterns correct, and it is enforced identically in both executors. The Adversarial Verification and Tournament Bracket templates depend on it directly.

**Connectors bridge to real services.** A node whose plugin id is in the connector set skips the LLM entirely and calls the service API through the connector executor. Delivery workflows must terminate in a connector; specialist nodes feed connectors, they do not terminate the chain.

## The LLM gateway

All model calls route through a single gateway. Model strings live in exactly one place, `src/lib/execution/default-model.ts`; nothing else in the tree hardcodes a model id. Resolution is a plain fallback chain (`selectedModel ?? user.defaultModel ?? DEFAULT_MODEL`) with no migration, validation, or sanitization layers; orphaned per-node values self-heal on mount.

Provider selection differs by call type. The Composer is reliability-first (Anthropic, then OpenAI, then NVIDIA NIM) because it is a one-shot, quality-critical, structured-JSON step. Utility calls such as summaries and prompt improvement are free-first and walk a cross-provider fallback chain, advancing past a provider on rate-limit, server error, timeout, or credential failure, so a single provider outage does not null a result for a user who holds a second key.

**Errors are classified by HTTP status, never by response text.** The error normalizer maps 401, 403, 404, 429, and 5xx per provider. It reads both the NVIDIA path's `status` field and the Vercel AI SDK's `statusCode` field, and each provider is stamped onto its error at the gateway boundary so attribution is deterministic rather than sniffed out of a message string. Missing-credential and decryption errors bypass provider mapping entirely.

## Plugins

The plugin system is filesystem-based. Each plugin is a directory under `src/plugins/` containing a Zod-validated `plugin.json` (identity, icon, colour, category, optional system prompt), an optional `COVENANT.md` design contract, and optional `SKILL.md` files. The registry discovers, validates, and loads them. A specialist node's behaviour is its plugin identity (system prompt plus skills) composed with any stacked modifier skills; per-node template overrides are display metadata and do not alter runtime behaviour.

## Reasoning layer

Specialists can attach a `LogicSpec` from `@logic-md/core` declaring a reasoning strategy, typed input and output contracts, and quality gates. The spec compiles into a structured prompt segment appended at run time. LOGIC.md is the contract format; Modular9 is the runtime that proves it in production.

**A declared output contract is generated against, not just checked.** When a node's merged spec declares `contracts.outputs`, the agent runner passes the contract's JSON Schema to the gateway, built by the same builder the contract validator uses. AI SDK providers then generate in schema mode (non-strict for OpenAI-compatible providers, because strict mode rejects the optional fields contracts routinely declare), so the reply is the JSON object itself rather than prose that must parse. NVIDIA (direct fetch) ignores the schema; a provider or model that rejects schema mode with 400 or 422 is retried once as plain text; a schema-mode reply the SDK cannot parse is returned as raw text. In every case the contract validator still judges the final text, so schema mode reduces failures without becoming a second source of truth.

## Key paths

- Canvas store: `src/lib/canvas/store.ts`
- Specialist node: `src/components/canvas/nodes/specialist-node.tsx`
- Plugin registry: `src/lib/plugins/registry.ts`
- LLM gateway: `src/lib/execution/llm-gateway.ts`
- Worker executor: `src/workers/execution.worker.ts`
- Inline executor: `src/lib/execution/inline-executor.ts`
- Agent runner: `src/lib/execution/agent-runner.ts`
- Default models (single source of truth): `src/lib/execution/default-model.ts`
- Error normalizer: `src/lib/execution/error-normalizer.ts`
- Connector executor: `src/lib/execution/connector-executor.ts`
- Templates: `src/lib/templates/index.ts`
