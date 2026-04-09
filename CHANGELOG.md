# Changelog

> Rolling log of last 20 notable changes. Full history in git.

## [Unreleased]

### Fixed
- **Double-normalization of execution errors** — node-level catch re-threw `new Error(normalizedMsg)`, stripping `status`/`provider` fields so run-level `normalizeError` always fell back to the generic message; now re-throws original error in both `inline-executor.ts` and `execution.worker.ts`

### Added
- **Content Editor example dropdown** — `Select` above JSON textarea loads 2–4 curated example payloads per plugin type (~50 plugins covered across all packs)
- **Errors tab in LivePreviewDrawer** — aggregates all run-level and per-node errors; red count badge; auto-activates on failed run
- **Collapsible Input/Output in ExecutionCard** — chevron toggles for Input and Output sections; Output collapse sits next to existing Raw/Rendered toggle
- **Trivial filter detection** — `isTrivialFilterInstruction()` skips LLM calls for pass-through edge instructions, eliminating 60–120s dead time
- **Shiki syntax highlighting in workflow outputs** — fenced code blocks render with VS Code Dark+ theming via `ShikiCodeBlock`
- **quick-5: Render worker deployment** — BullMQ worker on Render free tier with Upstash TLS, HTTP keepalive, self-ping, `render.yaml` blueprint
- **quick-4: SSE reconnection** — event IDs, `/state` + `/events` catch-up endpoints, visibility-aware reconnect with exponential backoff
- **quick-3: In-app docs** — `/docs` route with MDX pages (Getting Started, Core Concepts, Guides), search, TOC, footer nav
- **StoryForge Renderer connector** — video rendering via StoryForge API with polling

### Changed
- **Default model reverted to `nvidia/llama-3.1-nemotron-70b-instruct`** — `nemotron-3-super-120b-a12b` returns 404 from NVIDIA NIM
- **Parallel edge filter loop** — outgoing edges via `Promise.all`; fan-out cost is `max(durations)` not `sum(durations)`
- **Default workflow timeout 5→15 minutes** — NVIDIA models on free tier need more wall-clock time
- **Execution routing: Vercel always enqueues to Render worker** — `shouldRunInline()` only honors `FORCE_INLINE_EXECUTION`

### Fixed
- **Connectors tab clipped off-screen** — tab bar spacing tightened to fit all 5 tabs in 320px drawer
- **NVIDIA error normalizer** — per-provider 401/429/402/404/5xx; error bodies no longer false-trigger generic message
- **StoryForge auth header** — corrected from `Authorization: Bearer` to `X-API-Key`
- **Artifacts Builder white iframe** — non-HTML output falls through to dark-themed `MarkdownOutput`
- **Timeout error surfaced to user** — `normalizeError` matches `msg.includes("timed out")`
- **EventSource `onerror` clobbering real errors** — preserves `prev.status === 'error'`
- `@logic-md/core` `ERR_PACKAGE_PATH_NOT_EXPORTED` on Render — added `main`/`types` fallbacks

## [v1.5.0] - 2026-04-05

### MCP Server (Phases 17-19)
- `packages/mcp/` ESM package with stdio + StreamableHTTP transports
- 7 MCP tools: parse, validate, lint, list_templates, compile_step, compile_workflow, init
- Path traversal guard with realpath symlink check; 18 integration tests

## [v1.4.0] - 2026-04-04

### CLI Extension (Phases 12-16)
- `logic-md` CLI: validate, lint, compile, fmt, init, test, watch, diff, completion
- 12 built-in agent archetype templates; interactive init wizard; DAG simulation
