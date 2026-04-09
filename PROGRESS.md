# Progress

> Last updated: 2026-04-09

## Current Status

Modular9 is live at modular9.vercel.app with a Render BullMQ worker handling all LLM execution. The end-to-end pipeline (Vercel -> Upstash -> Render -> NVIDIA) is functional. Focus is on execution performance and operational polish.

## Recently Completed

- **Artifacts Builder dark theme fix** -- non-HTML output no longer renders in white iframe; falls through to dark-themed MarkdownOutput (`9eaec35`)
- **Execution performance** -- parallelized edge filter loop + trivial filter detection eliminates 60-120s dead time between nodes (`a63e9b1`)
- **Timeout fix** -- bumped default wall-clock timeout from 5 to 15 minutes; fixed `normalizeError` to surface timeout messages instead of generic error (`631cf09`)
- **Shiki code blocks** -- VS Code Dark+ syntax highlighting in Output drawer and Execution Monitor (`e9f8dcc`)
- **Error visibility** -- worker logs raw errors before normalizing; SSE `onerror` no longer clobbers real error payloads (`e9f8dcc`)
- **Render worker deployment (quick-5)** -- Upstash TLS config, HTTP keepalive, `render.yaml` blueprint, BullMQ error surfacing
- **SSE reconnection (quick-4)** -- event IDs, `/state` + `/events` catch-up endpoints, visibility-aware reconnect
- **In-app docs (quick-3)** -- `/docs` route with Getting Started, Core Concepts, and Guides content

## In Progress

- Awaiting user verification of execution speed + output rendering after latest deploys

## Up Next

- Phase 20: `@logic-md/mcp` npm publish (bin entry, template copy, README config examples)
- NVIDIA branch in `normalizeError` -- NVIDIA API errors still fall through to generic message
- Artifacts Builder prompt fix -- stop wrapping entire output in one code fence
- Investigate sentinel userId `00000000-...` in recent runs
