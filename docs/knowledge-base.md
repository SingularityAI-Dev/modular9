# Knowledge Base

> Upload your documents, embed them as searchable memory, and ground specialist answers in your own content.

## Overview

The Knowledge Base (KB) feature lets you:
- Upload PDF, DOCX, Markdown, or plain-text documents
- Crawl public URLs via the Firecrawl integration
- Store everything as 1024-dim embeddings (NVIDIA NIM nv-embedqa-e5-v5) in pgvector
- Drop a Knowledge Base node onto any canvas to retrieve top-K relevant chunks at run time
- Wire the retrieved chunks into a downstream specialist for grounded answers

Use it when you want a specialist to answer from YOUR documents instead of the model's general knowledge — RAG (Retrieval-Augmented Generation), without writing any code.

## Upload formats + limits

Supported formats: **PDF**, **DOCX**, **Markdown** (`.md`), **plain text** (`.txt`).

Per-file size cap: **4 MB** (Vercel Hobby body-size limit; streaming larger files is on the v1.6 roadmap).

URL ingest: any publicly reachable HTTPS URL via Firecrawl. Internal IPs and non-HTTP schemes are rejected (SSRF guard).

Document chunking: 2048 characters per chunk, 200-character overlap, paragraph-aware. The chunker is fixed and not user-configurable.

## Rate limits

Per user, sliding window:

- **20 document uploads per hour** (`kb:upload` counter)
- **100 ingests per day** counted across uploads + URL ingests (`kb:ingest` counter)

Hitting either limit returns HTTP 429 with this body:

```json
{
  "error": "Rate limit exceeded — 20 uploads per hour",
  "retryAfterSeconds": 1234,
  "limit": 20,
  "used": 20
}
```

The `Retry-After` HTTP header carries the same numeric value (RFC 7231).

Sliding-window means there is no "reset at the top of the hour" — the counter relaxes continuously as old ingests fall outside the window.

## Canvas usage

1. Drag the **Knowledge Base** plugin from the sidebar onto the canvas.
2. In the node's config panel, pick a knowledge base from the dropdown (or click the link in the empty-state banner to create one in Settings).
3. Tune retrieval:
   - **topK** (default 5) — number of chunks to retrieve
   - **similarityThreshold** (default 0.7, cosine similarity) — chunks below this score are filtered out
   - **queryOverride** (optional) — free text that replaces the upstream node's output as the retrieval query
4. Wire `chat trigger → KB → Specialist` (or insert KB anywhere in the middle of an existing chain).

The specialist downstream of a KB node receives the retrieved chunks as a `---KNOWLEDGE CONTEXT---` block injected before the user's prompt.

## Templates

Phase 29 ships two pre-wired templates that demonstrate the typical KB patterns:

### Knowledge Q&A Assistant
`chat trigger → Knowledge Base → Enterprise Search`

Ask a question; the workflow embeds it, retrieves the top 5 chunks above 0.7 similarity, and asks the Enterprise Search specialist to answer using only those chunks (with a fallback "I don't know" rather than hallucination). Drop in a knowledge base, hit Run.

### Research with Memory
`chat trigger → Firecrawl → Knowledge Base → Enterprise Search`

Provide a URL; Firecrawl scrapes it, the scraped text becomes the KB retrieval query (the KB stays read-only — no auto-ingest of scraped content). The Enterprise Search specialist then synthesizes a brief that distinguishes "what the new source says" from "what we already knew".

Both templates ship with a system prompt that biases toward grounded answers and explicit "I don't know" handling. Edit them after loading; the templates are starting points.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---------|--------------|-----|
| Upload returns 401 | Not signed in / invalid Bearer token | Sign in or generate a fresh API key under `/settings/api-keys` |
| Upload returns 404 | Feature flag is OFF | Set `ENABLE_KNOWLEDGE_BASE=true` in Vercel env (rollout sequence below) |
| Upload returns 413 | File exceeds 4 MB | Split the document or strip unnecessary content; streaming uploads are v1.6+ |
| Upload returns 415 | Mime type not in pdf/docx/md/txt whitelist | Convert to a supported format |
| Upload returns 429 | Rate limit hit (20/hour or 100/day) | Wait — `Retry-After` header tells you how long |
| Document stays "queued" | Worker (BullMQ) is offline | Check the worker process; the Render free-tier worker may have suspended |
| Document fails with "Missing NVIDIA credential" | No NVIDIA API key stored for the user | Add one under `/settings/credentials` (NIM is the embedder) |
| Workflow fails with "Knowledge base not configured" | KB node has no `knowledgeBaseId` selected | Open the node config panel and pick a KB |
| Workflow fails with "Knowledge Base feature is disabled" | `ENABLE_KNOWLEDGE_BASE` is not set to `true` | See feature flag section below |
| Empty retrieval results | Similarity threshold too high, or KB has no relevant chunks | Lower the threshold (try 0.5) or upload more content |

### Feature flag rollout

The KB feature is gated by `ENABLE_KNOWLEDGE_BASE` (server env var, server-only — NEVER `NEXT_PUBLIC_*`).

- Unset, `false`, anything other than `true` → KB is OFF (settings pages and APIs return 404, plugin hidden from sidebar, templates filtered)
- `true` → KB is ON (full surface visible)

Recommended rollout sequence (per Phase 29 D-27):
1. Flip the var to `true` in your own Vercel env, smoke-test both templates end-to-end (T0)
2. 48-hour dogfood window — watch logs for `event:"kb.retrieve"` errors and ingest failure rates above 5%
3. If clean, the global state at T0 + 48h is your "general availability" — no further config needed (the env var is already global)

Rollback: flip the var back to `false`. All KB surfaces 404 immediately on the next deploy/restart.

### Where the data lives

- Documents → `kb_documents` table (status: queued | processing | indexed | failed)
- Chunks → `knowledge_chunks` table (with 1024-dim embedding vectors)
- Knowledge bases → `knowledge_bases` table
- Ingest queue → BullMQ `kb-ingest` queue on Upstash Redis
- Rate-limit counters → Upstash Redis under `kb:upload:{userId}` and `kb:ingest:{userId}` prefixes

### Observability

Every retrieval emits a single structured log line to stdout (Vercel Observability auto-captures):

```json
{"event":"kb.retrieve","ts":"...","userId":"...","kbId":"...","topK":5,"similarityThreshold":0.7,"chunksReturned":3,"durationMs":142}
```

Grep `event:"kb.retrieve"` in Vercel Observability to inspect retrieval quality and tune `similarityThreshold` per workload.
