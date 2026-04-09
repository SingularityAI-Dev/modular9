# Changelog

> Rolling log of last 20 notable changes. Full history in git.

## [Unreleased]

### Added
- **"Use default model" sentinel** — per-node model dropdown top item clears `selectedModel` to `null` (uses user's DB default)
- **NIM model list expanded** — per-node dropdown now has ~45 models in 9 grouped sections: NVIDIA Nemotron (10 variants), Meta Llama 4/3.x, DeepSeek R1/V3, Mistral Large 3 675B + 7 others, Qwen 3.5 397B + 6 others, Gemma 4/3, Phi-4, Kimi K2, GPT OSS 120B

### Fixed
- **Worker DB defaultModel migration** — `agent-runner.ts` validates raw DB `defaultModel` against `OUTDATED_DB_DEFAULTS` inline; remaps + persists correction on first run; resolves multi-session NVIDIA 404 when nodes are on default
- **Model dropdown height** — `max-h-[min(20rem,60vh)]` prevents overflow on small screens
- **Model sanitization at enqueue** — `executions/route.ts` strips `nemotron-3-super-120b-a12b` from node data before queuing
- **Auto-remap stale node models** — `agent-runner.ts` remaps any unknown `selectedModel` to user's DB default; `credentials.ts` silently migrates the broken model string
- **Artifacts Builder white iframe** — iframe `bg-white` → `bg-background`; `SKILL.md` enforces single ` ```html ` fence with Tailwind CDN and dark base styles

### Changed
- **CLAUDE.md** — Workflow Rules (always commit+push) + Gotchas (execution worker DB model bypass)
- **`KNOWN_VALID_MODELS`** synced to full 45-model NIM catalog; duplicate `nemotron-70b` entry in `credentials.ts` removed

---

## [v1.6.0-dev] — 2026-04-09

### Fixed
- **Double-normalization of execution errors** — node-level catch re-threw `new Error(normalizedMsg)`, stripping `status`/`provider`; now re-throws original error

### Added
- **Content Editor example dropdown** — curated example payloads per plugin type (~50 plugins covered)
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
- Shiki syntax highlighting for fenced code blocks in workflow outputs
- Render worker deployment — BullMQ on Render free tier with Upstash TLS, keepalive, `render.yaml`
- SSE reconnection — event IDs, `/state` + `/events` catch-up, visibility-aware backoff
- In-app docs — `/docs` MDX route with search, TOC, footer nav
- Trivial filter detection — skips LLM calls for pass-through edge instructions
- Parallel edge filter loop — fan-out cost is `max()` not `sum()`

### Fixed
- NVIDIA error normalizer — per-provider 401/429/402/404/5xx
- StoryForge auth header — `Authorization: Bearer` → `X-API-Key`
- Timeout error surfaced to user; EventSource `onerror` no longer clobbers real errors
