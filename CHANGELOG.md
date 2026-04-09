# Changelog

> Rolling log of last 20 notable changes. Full history in git.

## [Unreleased]

### Added
- **NIM model list expanded** — per-node dropdown now has ~45 models in 9 grouped sections: NVIDIA Nemotron (10 variants), Meta Llama 4/3.x, DeepSeek R1/V3, Mistral Large 3 675B + 7 others, Qwen 3.5 397B + 6 others, Gemma 4/3, Phi-4, Kimi K2, GPT OSS 120B

### Fixed
- **Model sanitization at enqueue** — `executions/route.ts` strips `nemotron-3-super-120b-a12b` from node data before queuing; no Render redeploy required
- **Auto-remap stale node models** — `agent-runner.ts` remaps any unknown `selectedModel` to user's DB default; `credentials.ts` silently migrates the broken model string
- **Artifacts Builder white iframe** — iframe `bg-white` → `bg-background`; `SKILL.md` now enforces single `\`\`\`html` fence with Tailwind CDN and dark base styles

### Changed
- **`KNOWN_VALID_MODELS`** synced to full 45-model NIM catalog; duplicate `nemotron-70b` entry in `credentials.ts` removed

---

## [v1.6.0-dev] — 2026-04-09

### Fixed
- **Double-normalization of execution errors** — node-level catch re-threw `new Error(normalizedMsg)`, stripping `status`/`provider`; now re-throws original error

### Added
- **Content Editor example dropdown** — `Select` above JSON textarea loads 2–4 curated example payloads per plugin type (~50 plugins covered)
- **Errors tab in LivePreviewDrawer** — aggregates all run-level and per-node errors; red count badge; auto-activates on failed run
- **Collapsible Input/Output in ExecutionCard** — chevron toggles; Raw/Rendered toggle preserved

### Changed
- **Default model reverted to `nvidia/llama-3.1-nemotron-70b-instruct`** — `nemotron-3-super-120b-a12b` returns 404 from NVIDIA NIM

---

## [v1.5.0] — 2026-04-05

### MCP Server (Phases 17–19)
- `packages/mcp/` ESM package with stdio + StreamableHTTP transports
- 7 MCP tools: parse, validate, lint, list_templates, compile_step, compile_workflow, init
- Path traversal guard with realpath symlink check; 18 integration tests

---

## [v1.4.0] — 2026-04-04

### CLI Extension (Phases 12–16)
- `logic-md` CLI: validate, lint, compile, fmt, init, test, watch, diff, completion
- 12 built-in agent archetype templates; interactive init wizard; DAG simulation

---

## [v1.3.0] — 2026-03-28

### Added
- **Shiki syntax highlighting** — fenced code blocks in workflow outputs render with VS Code Dark+ theming
- **Render worker deployment** — BullMQ worker on Render free tier with Upstash TLS, HTTP keepalive, self-ping, `render.yaml` blueprint
- **SSE reconnection** — event IDs, `/state` + `/events` catch-up endpoints, visibility-aware reconnect with exponential backoff
- **In-app docs** — `/docs` route with MDX pages, search, TOC, footer nav
- **Trivial filter detection** — skips LLM calls for pass-through edge instructions (saves 60–120s)
- **Parallel edge filter loop** — fan-out cost is `max(durations)` not `sum(durations)`

### Fixed
- **NVIDIA error normalizer** — per-provider 401/429/402/404/5xx; bodies no longer false-trigger generic message
- **StoryForge auth header** — corrected from `Authorization: Bearer` to `X-API-Key`
- **Artifacts Builder white iframe** — non-HTML output falls through to dark-themed `MarkdownOutput` (original fix)
- **Timeout error surfaced to user** — `normalizeError` matches `msg.includes("timed out")`
- **EventSource `onerror` clobbering real errors** — preserves `prev.status === 'error'`
