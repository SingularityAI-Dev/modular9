# Phase 29: Template + Hardening + Launch - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-14
**Phase:** 29-template-hardening-launch
**Mode:** discuss (interactive)
**Areas discussed:** Template compositions, Rate limit mechanics, Feature flag surfaces, Observability + rollout verification

---

## Pre-Discussion Verification

User initially believed Phase 29 might already be done. Verified against the codebase before opening discussion — all 7 KB-LAUNCH deliverables confirmed missing:

| Requirement | Evidence |
|---|---|
| KB-LAUNCH-01 Knowledge Q&A Assistant template | Not in `src/lib/templates/index.ts` (15 templates registered, none KB-related) |
| KB-LAUNCH-02 Research with Memory template | Same — not in templates registry |
| KB-LAUNCH-03 Rate limits 20/hr + 100/day | No rate-limit code matches; `@upstash/ratelimit` not installed |
| KB-LAUNCH-04 retrieveKnowledgeContext logging | Function exists at `src/lib/knowledge-base/retriever.ts:50` with zero log statements |
| KB-LAUNCH-05 Regression check | No artifact |
| KB-LAUNCH-06 ENABLE_KNOWLEDGE_BASE flag | String only appears in `docs/prompts/gsd-plan-knowledge-base-v1.5-revised.md`; zero references in `src/` |
| KB-LAUNCH-07 docs/knowledge-base.md | File does not exist |

User confirmed: continue discuss-phase 29.

---

## Template compositions

### Q&A specialist plugin

| Option | Description | Selected |
|--------|-------------|----------|
| enterprise-search | Closest semantic match — designed for answering questions from indexed content | ✓ |
| customer-support | Q&A-shaped but naming confuses generic KB use case | |
| productivity | General-purpose, neutral name | |

**User's choice:** enterprise-search (recommended)

### Empty-KB first-load UX

| Option | Description | Selected |
|--------|-------------|----------|
| Render with empty selector + helper banner | Cheap, no auto-mutation; clear CTA to settings | ✓ |
| Auto-create empty placeholder KB on template load | Workable canvas immediately, but pollutes accounts | |
| Block template load until a KB exists | Modal-driven create flow; heaviest implementation | |

**User's choice:** Render with empty selector + helper banner (recommended)

### Firecrawl → KB wiring

| Option | Description | Selected |
|--------|-------------|----------|
| Use Firecrawl output as retrieval QUERY only (KB read-only) | "What do I already know about this fresh source" framing | ✓ |
| Auto-ingest Firecrawl output INTO KB, then retrieve | Persistent learning; expands KB to write mode | |
| Both: ingest AND query | Maximum behavior; out of Phase 29 scope | |

**User's choice:** Use Firecrawl output as retrieval query only (recommended). Auto-ingest deferred to v1.6.

### Default specialist node settings

| Option | Description | Selected |
|--------|-------------|----------|
| DEFAULT_MODEL, lookAhead OFF, template-specific systemPrompt | SSOT model resolution, snappy execution, locked prompts | ✓ |
| DEFAULT_MODEL, lookAhead ON, empty systemPrompt | Demos look-ahead feature; higher cost on first run | |
| Pin NVIDIA llama-3.3-70b model | Runs without OpenAI/Anthropic creds; pins to NIM path | |

**User's choice:** DEFAULT_MODEL, lookAhead OFF, template-specific systemPrompt (recommended)

---

## Rate limit mechanics

### Counter storage

| Option | Description | Selected |
|--------|-------------|----------|
| @upstash/ratelimit on existing Upstash Redis | Standard library, atomic counters, sliding+fixed support | ✓ |
| Hand-rolled Redis INCR + EXPIRE | No new dep; TTL race + duplicate code risk | |
| Postgres-backed kb_rate_limit_log table | Survives Redis outage; hot-path DB load | |

**User's choice:** @upstash/ratelimit on existing Upstash Redis (recommended)

### Window semantics

| Option | Description | Selected |
|--------|-------------|----------|
| Sliding window for both | Smoother UX, no boundary-burst | ✓ |
| Fixed window for both | Cheapest, simplest docs; burst risk | |
| Mixed fixed + sliding | Inconsistent semantics | |

**User's choice:** Sliding window for both (recommended)

### Key scope (limit interaction with endpoints)

| Option | Description | Selected |
|--------|-------------|----------|
| 20/hr on multipart uploads only; 100/day on uploads + URL ingests | Literal reading of KB-LAUNCH-03 | ✓ |
| Both limits apply uniformly to both endpoints | Simpler to explain; counts uploads toward URL cap | |
| Completely separate per-endpoint limits | User could upload 480/day via files | |

**User's choice:** 20/hr on multipart uploads only; 100/day combined (recommended)

### 429 response shape + Redis failure

| Option | Description | Selected |
|--------|-------------|----------|
| JSON body {error, retryAfterSeconds, limit, used} + Retry-After header + fail-OPEN | Standard shape, degraded availability > false-blocking | ✓ |
| Same JSON shape but fail-CLOSED on Redis errors | Safer against abuse, but Redis outage downs ingestion | |
| Minimal text-only 429 | Cheapest; worst UX for retry signaling | |

**User's choice:** JSON shape + Retry-After + fail-OPEN (recommended)

---

## Feature flag surfaces

### Flag access pattern

| Option | Description | Selected |
|--------|-------------|----------|
| Single helper isKnowledgeBaseEnabled() in src/lib/feature-flags.ts | SSOT for the flag; easy to evolve | ✓ |
| Inline process.env check at each call site | No new file; 6-8 duplicated checks | |
| Module-init const KB_ENABLED | Central but captured at load | |

**User's choice:** Single shared helper (recommended)

### Hidden surfaces when OFF

| Option | Description | Selected |
|--------|-------------|----------|
| Routes 404 + Plugin hidden + Templates hidden + MCP tools hidden | Total invisibility — no surface reachable | ✓ |
| Routes 404 + UI hidden, MCP tools respond with "feature disabled" | Discoverable via MCP but explicit error | |
| Routes 404 + UI 404, but plugin greyed-out in sidebar | Tease-and-block UX | |

**User's choice:** Total invisibility (recommended)

### Worker behavior on flag OFF with KB workflow

| Option | Description | Selected |
|--------|-------------|----------|
| Worker fails KB node with "feature disabled" error | Explicit failure, no silent skip | ✓ |
| Worker soft-skips with empty context block | Cleanest UX in some senses; masks failure | |
| Pre-execution gate at canvas/execute API | Earliest error; new validation surface | |

**User's choice:** Worker fails KB node with clear error (recommended)

### Client visibility of flag

| Option | Description | Selected |
|--------|-------------|----------|
| Server-rendered only; client gets filtered list | Server-only; no NEXT_PUBLIC_ leakage | ✓ |
| Expose as NEXT_PUBLIC_ENABLE_KNOWLEDGE_BASE | Client knowledge; build-time inlining trap | |

**User's choice:** Server-rendered only (recommended)

---

## Observability + rollout verification

### Log format + transport

| Option | Description | Selected |
|--------|-------------|----------|
| console.log(JSON.stringify({...})) | Single structured line; Vercel auto-captures stdout | ✓ |
| Same JSON + parallel kb_retrieval_log Postgres table | Enables SQL-side analysis; extra DB write per call | |
| Install pino + structured logger | Cleaner abstraction; new dep for one site | |

**User's choice:** console.log JSON line (recommended)

### Log emission site

| Option | Description | Selected |
|--------|-------------|----------|
| Inside retrieveKnowledgeContext() at function exit (try/finally) | Single point, both call sites covered | ✓ |
| At both call sites (worker + inline-executor) | Path-specific context; drift risk | |

**User's choice:** Inside retrieveKnowledgeContext (recommended)

### Regression evidence (SC #4)

| Option | Description | Selected |
|--------|-------------|----------|
| Manual UAT checklist + log grep in 29-UAT.md | Matches ROADMAP SC #4 wording exactly | ✓ |
| Automated Vitest regression test | Stronger guarantee; mock infra needed | |
| Defensive assertion in worker pluginId branch | Code-level guard; runtime branching | |

**User's choice:** Manual UAT + log grep (recommended). Automated regression deferred to v1.6.

### Rollout gating + docs structure

| Option | Description | Selected |
|--------|-------------|----------|
| own-account UAT → 48h timer + zero rollback signals → global flip; docs/knowledge-base.md as end-user guide | Matches ROADMAP SC #5 exactly; 6-section docs | ✓ |
| Skip dogfood window — single UAT then global | Conflicts with locked SC #5 | |
| Per-userId allowlist multi-tier rollout | More granular; out of ROADMAP scope | |

**User's choice:** Locked sequence with 48h dogfood (recommended). Per-user allowlist deferred to v1.6.

---

## Claude's Discretion

Areas where user accepted Claude's discretion during planning (see CONTEXT.md `<decisions>` → `### Claude's Discretion` for the full list):
- Exact (x,y) coordinates of nodes in templates
- knowledgeBaseNode() helper signature
- README "Knowledge Base" section placement
- Templates registry filter implementation (inline vs `getEnabledTemplates()` getter)
- Empty-KB helper banner exact wording on KB node body
- Whether worker disabled-feature error is a new error class or generic Error
- Whether to emit a separate `kb.retrieve.error` event or rely on `errorClass` field

## Deferred Ideas

- Auto-ingest of Firecrawl output into KB (v1.6)
- Automated regression test for SC #4 (v1.6)
- Per-user allowlist for staged rollout (v1.6)
- Per-KB or per-org rate limits (v1.6+)
- Parallel kb_retrieval_log Postgres table (v1.6+)
- pino / structured logger (separate v1.6 phase if multi-call-site need emerges)
- Triage existing prod 500 "Failed to enqueue ingest" from Phase 27 closure (cross-reference if recurs during 48h dogfood)
