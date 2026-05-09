# Modular9 Handover Report — 2026-04-21

**Session scope:** v1.5 Knowledge Base milestone + Phase 25.1 Redis burn hotfix + multi-round deploy firefighting + first successful end-to-end workflow run + bug surfacing for v1.6.

**Repo:** `SingleSourceStudios/modular9` (local: `/Users/rainierpotgieter/development/modular9`)
**Production:** https://modular9.vercel.app
**Worker:** https://modular9-worker.onrender.com (/health)
**Latest commit on main:** `54cd456` (filter fix A+C)

---

## 1. What's live in production right now

### Infrastructure
- **Vercel** — Next.js 16.2.4 web UI + API routes (enqueue only)
- **Render** — `modular9-worker` always-on BullMQ consumer, pnpm via corepack, commit `54cd456`
- **Neon Postgres** — prod endpoint `ep-still-queen-a4uwcwdx.us-east-1.aws.neon.tech` (pooled) / unpooled via `POSTGRES_URL_NON_POOLING`. Migrations 0001-0007 applied. Schema has `knowledge_bases` + `knowledge_chunks` tables with `vector(1024)` embeddings.
- **Upstash Redis** — `relative-skylark-87026.upstash.io:6379` with TLS (`rediss://`). Fresh free-tier DB, rotated from exhausted `intent-jackal-64643` on 2026-04-20.

### Auth
- Auth.js v5, shared helpers `resolveAuthenticatedUserId()` / `resolveSessionUserId()` at `src/lib/auth/auth-helpers.ts`
- All 14 API routes enforced (landed v1.4)
- BYOK NVIDIA/OpenAI/Anthropic/Gemini/OpenRouter keys in `encryptedCredentials` table

### Shipped milestones
- v1.3 MCP Server (`packages/modular9-mcp/`, 8 tools, 5 slash commands)
- v1.4 Connector Hardening
- Phase 25 Knowledge Base groundwork (schema + retriever + worker branch, NOT yet exposed via UI)
- Phase 25.1 Redis burn hotfix (reduces idle polling from 500K cmd/day to ~8 cmd/min)

---

## 2. Session timeline — what happened today

### 2.1 Phase 25.1 Redis burn hotfix [SHIPPED]
Problem: Upstash free tier (500K commands/MONTH, not /day as initially misread) exhausted by BullMQ idle polling.

Fix applied across 5 layers in `src/workers/execution.worker.ts`:
1. BullMQ tuning: `stalledInterval: 300000`, `maxStalledCount: 1`, `drainDelay: 60` (seconds), `lockDuration: 120000`
2. Redis connection hardening: retryStrategy with 60s ceiling
3. Cancel mechanism: polling → pub/sub (removed `setInterval` at worker:261, removed `cancelCheckClient.get()` at worker:312, added `.subscribe()`/`.unsubscribe()`). Cancel route at `src/app/api/executions/[runId]/cancel/route.ts:65` now `redis.publish()` alongside existing `redis.set()`.
4. QueueEvents audit (grep returned zero — no-op)
5. Heartbeat 30s → 60s

Known remaining burn sources (deferred to v1.6):
- `src/lib/execution/inline-executor.ts:238` — setInterval cancel poll
- `src/app/api/executions/[runId]/stream/route.ts:179` — 500ms LRANGE per viewer

Documented in `.planning/milestones/v1.5-knowledge-base/KNOWN-BURN-SOURCES.md`.

### 2.2 Redis DB rotation [SHIPPED]
Old DB preserved for rollback but not touched. New DB env vars updated in both Vercel and Render dashboards. **Critical gotcha discovered:** Upstash rejects connections without TLS → URL scheme MUST be `rediss://` (double-s), not `redis://`. A single missing `s` caused ECONNRESET storms until caught.

### 2.3 Deploy cascade [RESOLVED]
Phase 25 added ~10 transitive deps pnpm could resolve locally but that weren't in `package.json` as direct deps, plus `tsc` walking folders it shouldn't. Ten rounds of fixes:

| Error | Fix |
|---|---|
| `npm ci` failed on Render | Switched `render.yaml` to `corepack enable && pnpm install --frozen-lockfile`, deleted `package-lock.json`, added `packageManager: "pnpm@10.33.0"` to package.json |
| Worker: `Cannot find module 'server-only'` | Attempted `pnpm add server-only` — wrong fix, `server-only` throws at runtime outside Next.js bundler |
| Worker: `server-only throws` | Removed `import 'server-only'` from 7 files under `src/lib/knowledge-base/` (embeddings.ts, ingest.ts, extract/{index,docx,markdown,pdf,text}.ts). `pnpm remove server-only`. Vitest shim at `src/__tests__/_shims/server-only.ts` untouched. |
| Worker: `Stream isn't writeable and enableOfflineQueue options is false` | `enableOfflineQueue: false` kept on `getRedisConnectionConfig()` (BullMQ) but removed from `createRedisClient()` (pub/sub needs buffering during transient disconnects) |
| Worker: ECONNRESET storm | `redis://` → `rediss://` (TLS required by Upstash) in both Vercel + Render env |
| Vercel build: `Cannot find module 'ajv'` | Fresh Vercel build without cache; ajv already in deps |
| Vercel typecheck: `packages/cli/src/cli.ts → commander missing` | Added `"packages/**"` to tsconfig.json exclude |
| Vercel typecheck: `scripts/build-kb-fixtures.ts → pdf-lib missing` | Added `"scripts/**"` to tsconfig.json exclude |
| Vercel typecheck: `mdx/types missing` | `pnpm add -D @types/mdx` |

All resolved. Both deploys now green on `54cd456`.

### 2.4 First successful end-to-end workflow run [VALIDATED]
"Cathy — Medical Communications" template, 11 nodes, GLP-1 launch brief input. Worker picked up job, ran DAG to completion, all 11 specialists produced output. Confirmed:
- BYOK credential resolution works
- Topological DAG sort works
- SSE streaming to Execution Monitor works
- Custom skills inject correctly (jurisdiction ZA fires compliance context)
- Token tracking works

**But surfaced three bugs:**

### 2.5 Look-ahead filter bug — Fix A+C [SHIPPED, STILL BROKEN]
Every filter output: "It seems there's an issue with your request. You've provided an instruction but no input text to transform." Filters LLM receives instruction but no upstream content → cascade of empty/garbage content to downstream nodes.

Diagnostic report from Claude Code found:
- Prompt assembly IS correct
- system/user mapping IS correct
- Truncation only fires above 32000 chars
- Root cause: `upstreamOutput` arrives empty because NVIDIA gateway silently returns `{ text: "" }` on empty/malformed responses (`llm-gateway.ts:132`)

**Fix A + C shipped (commit `54cd456`):**
- Fast-path in `runLookAheadFilter` for empty upstream → passthrough with `warning: "upstream-empty"` event
- `edge.data.filterEnabled` now gates BOTH `filterInstruction` AND `downstreamSchema` (was only gating first)
- Agent-builder system prompts in `actions/demo-agent.ts` + `actions/agent.ts` flipped from "every edge SHOULD have a filter" to "filters are opt-in"

**However:** user re-ran the workflow AFTER 54cd456 deployed and filters STILL show empty raw input. Brief Interpreter produced 765 completion tokens but filter shows empty. This indicates a SECOND bug: the handoff between upstream node output and filter input is losing content — NOT upstream returning empty.

**New investigation prompt drafted (not yet sent to Claude Code):**
Focus on:
1. `workers/execution.worker.ts` — where `runAgentNode` result flows into `runLookAheadFilter`. Check what field is read (`.text`? `.output`? `.content`?) and whether it matches what `runAgentNode` returns
2. `inline-executor.ts` — same check
3. `runAgentNode` return shape in `agent-runner.ts`
4. Node output map key mismatch (nodeId vs edge.source)

**Fix B deferred:** throw on empty LLM text in `llm-gateway.ts`. Not shipped because blast radius across `agent-runner.ts` needs audit.

### 2.6 Notion connector bug [INVESTIGATED, NOT A BUG]
Notion page only had 4 empty paragraph blocks after run. Initial assumption: connector called GET instead of PATCH.

Claude Code audit proved code is correct:
- `connector-executor.ts:315-320` — explicit `method: 'PATCH'` for `append_to_page`
- UI dropdown maps correctly (advanced-settings-dialog.tsx:137)
- Render running latest commit `54cd456`

The 4 empty blocks were pre-existing on the Notion page. The real reason nothing new appeared: **upstream content was empty due to the filter bug**. Connector correctly PATCHed with the empty content it received.

This resolves automatically once the filter handoff bug is fixed. No code change needed.

### 2.7 Workflow summary feature [PLANNED, NOT SHIPPED]
User asked for plain-English workflow-level summary at top of Output tab. Confirmed:
- `execution_history.summary` column does NOT exist (psql error: column does not exist)
- Existing "Agent Summary" tab is per-node, not workflow-level
- "No agent summary available" shown because no per-node summaries emitted

GSD plan-phase prompt drafted (artifact: `/mnt/user-data/outputs/gsd-workflow-summary.md`). Covers:
- Migration 0008 adding `summary`, `summary_generated_at`, `summary_tokens` columns
- Worker post-completion summarizer call using `meta/llama-3.3-70b-instruct` (NOT nemotron — reasoning-mandatory, burns tokens per user's known gotcha)
- 4 elicitation questions to answer before execution
- 3 phases + E2E verification, ~45 min total

**Not started in Claude Code yet.**

---

## 3. Open bugs to fix next session (priority order)

### 3.1 CRITICAL: Filter handoff losing upstream content
Cascades into every multi-node workflow producing garbage. Brief Interpreter → 765 tokens output → filter sees empty.

Investigation prompt already drafted (section 2.5). Send to Claude Code, get findings report, decide fix.

### 3.2 HIGH: Workflow summary feature
User-requested. GSD prompt ready at `/mnt/user-data/outputs/gsd-workflow-summary.md`. Send 4 elicitation questions, then execute.

### 3.3 MEDIUM: Pre-merge `pnpm build` CI gate
To prevent the deploy cascade that happened today. Fresh `pnpm install --frozen-lockfile` + `pnpm build` on PR should be required before merge.

### 3.4 LOW: Remaining Redis burn sources
- `src/lib/execution/inline-executor.ts:238` — setInterval cancel poll
- `src/app/api/executions/[runId]/stream/route.ts:179` — 500ms LRANGE per viewer
Defer to v1.6. Monitor Upstash dashboard for command rate.

---

## 4. Key files + paths for next session

**Worktree status:** main branch, latest commit `54cd456`. Uncommitted files:
- Modified: `.env.vercel.local`, `docker-compose.yml`
- Untracked: `.claude/worktrees/`, `.planning/phases/25.1-hotfix-redis-command-burn-rate/.gitkeep`, `docs/handovers/`, `docs/prompts/gsd-*.md`, `spike-screenshot.png`

**Files most likely needed for filter bug investigation:**
- `src/workers/execution.worker.ts` — worker orchestration, where runAgentNode result flows to filter
- `src/lib/execution/look-ahead-filter.ts` — filter implementation (Fix A+C shipped here)
- `src/lib/execution/agent-runner.ts` — runAgentNode return shape
- `src/lib/execution/inline-executor.ts` — inline execution path (Docker self-host)
- `src/lib/execution/llm-gateway.ts` — NVIDIA direct fetch path, line 132 silently returns `{ text: "" }` on empty

**Single sources of truth (never duplicate data from these):**
- `src/lib/plugins/packs.ts` — 12 packs, 100+ plugin assignments
- `src/lib/custom-skills.ts` — custom skill definitions
- `src/lib/templates/index.ts` — 9 workflow templates
- `src/lib/execution/default-model.ts` — ALL model strings

**Environment config:**
- `.env.vercel.local` — local development, has NEW Upstash URL with `rediss://`
- Vercel dashboard — has NEW Upstash URL with `rediss://` (updated today)
- Render dashboard — has NEW Upstash URL with `rediss://` (updated today)

---

## 5. Database connection cheatsheet

```bash
# Source unpooled URL from local env
export $(grep POSTGRES_URL_NON_POOLING .env.vercel.local | xargs)

# Connect
PAGER=cat psql "$POSTGRES_URL_NON_POOLING" -c "SELECT ..."

# Common diagnostics
PAGER=cat psql "$POSTGRES_URL_NON_POOLING" -c "SELECT id, status, error_message, failed_node_id FROM execution_history ORDER BY created_at DESC LIMIT 5;"
PAGER=cat psql "$POSTGRES_URL_NON_POOLING" -c "\d execution_history"
```

---

## 6. Key decisions locked this session

- **KB embedding dim = 1024, provider = NVIDIA NV-EmbedQA** (not 1536/OpenAI). Portable across Voyage/Cohere.
- **KB as first-class DAG node, not modifier block.** Skips LLM, runs pgvector retrieval, emits contextBlock to downstream.
- **Chunker 2048/200, keep existing.**
- **Filter default OFF on new edges** (store.ts:91), opt-in only.
- **v1.5 KB remaining phases** (26-29): Document Ingestion Queue → REST API → Canvas + Settings UI → Templates + launch. Parallel: Phase 30 — `@logic-md/mcp` npm publish (deferred from v1.3/v1.4).

---

## 7. Gotchas learned today (add to master instructions if not there)

- **Upstash free = 500K cmd/MONTH** (reset 1st of month), NOT /day. Read quota wording carefully.
- **`server-only` package throws at runtime** outside Next.js bundler context. Never install for worker-consumed files.
- **`drainDelay` in BullMQ is SECONDS** while `stalledInterval`/`lockDuration` are ms.
- **pnpm on Render requires `corepack enable`** + delete `package-lock.json` + `packageManager` field in package.json.
- **DDL migrations need unpooled Neon URL** (`POSTGRES_URL_NON_POOLING`) — pooler breaks ALTER.
- **Upstash requires TLS** — URL scheme `rediss://` (double-s). Single-s connects without TLS, Upstash rejects with ECONNRESET.
- **Phase 25 landed large without clean-install build verification** — lesson: pre-merge `pnpm build` on fresh install would have caught all 10 deploy errors at once.
- **Worktree commits don't appear on main** — `git worktree list` first before confusing "missing commit" diagnostics.

---

## 8. Current mental state of the system

Stable. All infrastructure running. First real workflow successfully executed end-to-end. Two user-facing bugs remaining:
- Filter handoff losing upstream content (blocks all multi-node workflows from producing quality output)
- Workflow summary not yet implemented

Once filter bug is fixed, multi-node workflows produce real content → Notion connector will visibly work → SendGrid node can be tested → full value prop of DAG + specialist nodes + runtime modifiers is demonstrable for first time.

Expected next session: 30 min to fix filter handoff + 45 min to ship workflow summary = 75 min to v1.5 landmark moment where the canvas actually produces useful output.

---

## 9. For the next Claude chat — start here

1. **Read this report.** Don't re-investigate ground already covered.
2. **Send filter investigation prompt** (section 2.5, last paragraph). Wait for Claude Code findings report.
3. **Approve fix, ship, test with "Cathy — Medical Communications" template + GLP-1 brief.**
4. **If filter now works:** send `gsd-workflow-summary.md` prompt, answer 4 elicitation questions, ship Phase 31.
5. **If filter still broken:** diagnose deeper — likely `llm-gateway.ts` or `node-output-map` key mismatch.
6. **When both shipped:** update handover, plan Phase 26 (KB Document Ingestion Queue) for next session.

Don't refactor, don't scope-creep, don't waste cycles on things not in this report. Geez wants forward momentum on v1.5, not architecture theatre.
