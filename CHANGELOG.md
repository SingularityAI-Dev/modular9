# Changelog

> Rolling log of last 20 notable changes. Full history in git.

## [Unreleased]

### Added
- **Trivial filter detection** -- `isTrivialFilterInstruction()` regex detector skips LLM calls for pass-through edge instructions like "Pass output to next node", eliminating 60-120s dead time between nodes
- **Shiki syntax highlighting in workflow outputs** -- fenced code blocks render with VS Code Dark+ theming via `ShikiCodeBlock` client component in Output drawer and Execution Monitor
- **quick-5: Render worker deployment** -- BullMQ worker on Render free tier with Upstash TLS, HTTP keepalive, self-ping, `render.yaml` blueprint
- **quick-4: SSE reconnection** -- event IDs, `/state` + `/events` catch-up endpoints, visibility-aware reconnect with exponential backoff
- **quick-3: In-app docs** -- `/docs` route with MDX pages (Getting Started, Core Concepts, Guides), search, TOC, footer nav
- **M6 Claude Code Plugin** -- 5 slash commands, MCP server config, 4 workflow templates
- **StoryForge Renderer connector** -- video rendering via StoryForge API with polling

### Changed
- **Parallel edge filter loop** -- outgoing edges now processed via `Promise.all` instead of sequential `for...await`; fan-out cost is `max(durations)` not `sum(durations)`
- **Hoisted `resolveFilterModel()`** -- DB query runs once per execution run instead of once per edge
- **Default workflow timeout bumped from 5 to 15 minutes** -- NVIDIA Llama 70B on free tier needs more wall-clock time for multi-node workflows
- **Execution routing: Vercel always enqueues to Render worker** -- `shouldRunInline()` only honors `FORCE_INLINE_EXECUTION` now
- **Worker logs raw errors before normalizing** -- unredacted diagnosis available in Render logs

### Fixed
- **Artifacts Builder white iframe** -- non-HTML output was always routed through `ArtifactsIframe` (bg-white); `extractHtml()` now returns null for non-HTML content so it falls through to dark-themed `MarkdownOutput`
- **Timeout error surfaced to user** -- `normalizeError` now matches `msg.includes("timed out")` instead of falling through to generic message
- **EventSource `onerror` clobbering real errors** -- preserves `prev.status === 'error'` so actual error text surfaces
- `@logic-md/core` `ERR_PACKAGE_PATH_NOT_EXPORTED` on Render -- added `main`/`types` fallbacks and `default` export condition
- BullMQ/ioredis connection errors now logged with `[queue]`/`[worker]` prefixes instead of silently swallowed

### Infrastructure
- Render worker `modular9-worker` live at `https://modular9-worker.onrender.com`
- Vercel env vars: added `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`
- Render env vars: added `ENCRYPTION_KEY` (was blocking credential decryption)

## [v1.3] - 2026-04-05

### MCP Server (Phases 17-19)
- `packages/mcp/` ESM package with stdio + StreamableHTTP transports
- 7 MCP tools: parse, validate, lint, list_templates, compile_step, compile_workflow, init
- Path traversal guard with realpath symlink check
- 2 resources: `logic-md://schema`, `logic-md://spec`
- 18 integration tests including security tests

## [v1.2] - 2026-04-04

### CLI Extension (Phases 12-16)
- `logic-md` CLI: validate, lint, compile, fmt, init, test, watch, diff, completion
- 12 built-in agent archetype templates
- Interactive init wizard, DAG simulation, semantic diff

## [v1.1] - 2026-04-03

### Logic-MD Reasoning Middleware (Phases 8-11)
- LogicMiddleware with three-layer merge cascade
- Contract validation, quality gates, circuit breaker
- Visual LOGIC.md editor with strategy selector and gate builder
- Execution trace with TraceCollector and TraceInspector UI
