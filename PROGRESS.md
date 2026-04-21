# Progress

> Last updated: 2026-04-21

## Current Status

v1.5 Knowledge Base milestone in progress. Phase 25 (KB ingestion) and Phase 25.1 (Redis command burn hotfix) both shipped. Today ran a hotfix cascade to get the Render worker booting cleanly after the Redis burn-rate fix exposed build + runtime issues (npm→pnpm switch, `server-only` throw, pub/sub offline queue). Latest commit pushed; waiting on Render redeploy verdict before moving to e2e test on modular9.vercel.app.

## Recently Completed

- **Phase 25.1: Redis Command Burn Hotfix** — 4 plans, 3 waves, Layers 1-5 + Tasks A/B/C/D shipped; 2s cancel polling replaced with pub/sub; BullMQ idle-polling knobs tuned; reconnect hardening on Redis factories; regression test + KNOWN-BURN-SOURCES.md
- **Render worker deploy chain (today, 2026-04-21)** — 4 sequential hotfixes to get the worker booting:
  - `260421-h12` — switched build from `npm ci` (stale lockfile) to pnpm via corepack; pinned `packageManager: pnpm@10.33.0`; deleted stale `package-lock.json`
  - `260421-j4v` — reverted bad `server-only` dep fix; removed `import "server-only"` from 7 files in `src/lib/knowledge-base/` that the BullMQ worker consumes directly
  - `bcbd160` — allowed `enableOfflineQueue` (ioredis default) on pub/sub client; kept `false` on BullMQ connection config — fixes "Stream isn't writeable" during transient reconnects
  - Build fixes: `ajv` dep for contract-validator, `@types/mdx`, typecheck excludes for `scripts/` and `packages/`
- **Phase 25: Embedding + Ingestion Engine Alignment** — 6 plans, migration 0007 (vector(1024)), `ingestDocument()` transactional entry, 4 Buffer→string extractors, 31 KB tests green

## In Progress

- **Render worker redeploy verification** — awaiting deploy logs after `bcbd160` push
- **Phase 25 close-out** — 2 deferred UAT items (live NIM smoke + live-DB ingest E2E), scoped to Phase 26/27

## Up Next

- E2E workflow test on https://modular9.vercel.app once worker is confirmed healthy
- **Phase 26: Worker** — BullMQ `kb-ingest` queue wires `ingestDocument()` behind worker job
- **Phase 27: HTTP route** — rewrite ingest route; delete `embedTexts` / `extractTextFromFile` shims
