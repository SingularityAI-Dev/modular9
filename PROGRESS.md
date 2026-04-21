# Progress

> Last updated: 2026-04-22

## Current Status

v1.5 Knowledge Base milestone in progress. Render worker deploy cascade stabilized — `54cd456` confirmed live on `modular9-worker` (healthy, `/health` 200). Yesterday's hotfix chain shipped and verified; today's work is smaller polish (look-ahead hardening, login cleanup, branding). One open diagnostic thread: every agent node using the default NVIDIA model silently drops its output because Nemotron emits to `reasoning_content` instead of `content` — fix proposed, awaiting approval.

## Recently Completed

- **Look-ahead filter hardening** (`54cd456`) — empty-upstream short-circuit (stops filter LLM from masking upstream failures with "no input to transform" template); `filterEnabled` now authoritative (schema loading gated on the toggle, so disabled edges truly pass raw); agent-builder prompts demoted from "every edge SHOULD have a filter" to opt-in
- **Login page** (`515bc15`) — removed the "Skip to Dashboard" bypass button (auth flow works now, escape hatch no longer needed)
- **Branding** (`8afdf74`) — Modular9 logo added to sidebar (replaces "V" / text-only wordmark states) and wired as the browser-tab favicon via Next metadata.icons
- **Render worker deploy chain (2026-04-21)** — 4 sequential hotfixes brought the worker back online: npm→pnpm via corepack, `server-only` imports removed from worker's import chain, pub/sub offline queue restored, build fixes (ajv, @types/mdx, typecheck scope)
- **Phase 25.1: Redis Command Burn Hotfix** — 4 plans, 3 waves, Layers 1-5 + Tasks A/B/C/D shipped
- **Phase 25: KB ingestion** — migration 0007 (vector(1024)), `ingestDocument()` transactional entry, 4 Buffer→string extractors, 31 KB tests green

## In Progress

- **Nemotron reasoning-content diagnostic** — root-caused the "filter sees empty raw input despite 765 completion tokens" bug to NVIDIA NIM's `message.reasoning_content` field not being read by `llm-gateway.ts`; Fix A (reasoning_content fallback) + Fix B (swap default to non-reasoning NIM model) proposed, awaiting user decision
- **Phase 25 close-out** — 2 deferred UAT items (live NIM smoke + live-DB ingest E2E), scoped to Phase 26/27

## Up Next

- Approve Nemotron fix and ship it — unblocks every default-model agent node
- E2E workflow test on https://modular9.vercel.app once Nemotron fix lands
- **Phase 26: Worker** — BullMQ `kb-ingest` queue wires `ingestDocument()` behind worker job
- **Phase 27: HTTP route** — rewrite `/api/knowledge-base/ingest/route.ts`; delete `embedTexts` / `extractTextFromFile` shims
