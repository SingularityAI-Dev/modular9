---
id: SEED-001
status: dormant
planted: 2026-05-10
planted_during: v1.5 / Phase 27 UAT
trigger_when: revisiting KB chunking quality, expanding to non-English content (CJK), adding a new embedding model with a different tokenizer, or users report retrieval quality degradation on technical / code-heavy KBs
scope: Medium
---

# SEED-001: Token-aware chunker with HF tokenizer for nv-embedqa-e5-v5

## Why This Matters

The current chunker (`src/lib/knowledge-base/chunker.ts`) is **char-based** and assumes
~4 chars/token (English-prose average). That assumption is wrong for:

- **Markdown with code blocks / URLs / table syntax** — tokenizes denser (~3 chars/token)
- **CJK languages** (Chinese, Japanese, Korean) — tokenizes near 1 token/char in sentencepiece;
  char-based chunker would produce wildly oversized chunks
- **Long URLs / API paths** — sentencepiece breaks each path segment

The fix shipped in commit `0b2bc3e` (Phase 27 UAT unblock) was an A+C hot-patch:
- A: dropped `CHUNK_SIZE_CHARS` 2048 → 1400 (margin under 512-token ceiling)
- C: added `MAX_INPUT_CHARS = 1800` truncation guard in `embeddings.ts callNimBatch`

That unblocked Phase 27 SC #2 verification but is fundamentally a **statistical safety
margin, not a deterministic guarantee**. The proper fix loads the embedding model's
**actual tokenizer** and counts tokens before splitting.

### What "proper" looks like

`nvidia/nv-embedqa-e5-v5` uses XLM-RoBERTa sentencepiece (NOT GPT-style BPE) — so
`tiktoken` won't help. Options:

1. **`@xenova/transformers`** — pure-JS HF tokenizer port, runs in Node/edge. Loads
   the model's `tokenizer.json` from HuggingFace. Most accurate, ~5MB dependency.
2. **`tokenizers` (Rust binding)** — official HF, faster, but native deps complicate
   serverless deploys.
3. **Reimplement sentencepiece subset** — minimal bundle but fragile; new vocabs need
   re-implementation.

Recommended: option 1 (`@xenova/transformers`). Lazy-load the tokenizer once per
worker process, count tokens before splitting, target 480 tokens with 50-token overlap
(real numbers, not estimates).

## When to Surface

**Trigger:** revisiting KB chunking quality, expanding to non-English content (CJK),
adding a new embedding model with a different tokenizer, or users report retrieval
quality degradation on technical / code-heavy KBs.

This seed should be presented during `/gsd-new-milestone` when the milestone scope
matches any of these conditions:

- "internationalization" / "i18n" / "non-English content" / "CJK"
- "knowledge base quality" / "retrieval quality" / "RAG improvements"
- "embedding model upgrade" / "new embedding provider"
- "chunker" / "tokenizer" / "ingest pipeline"
- User report of poor retrieval on technical KBs (code, docs, structured content)

## Scope Estimate

**Medium** — A phase or two. Roughly:

- 1 plan: integrate `@xenova/transformers`, replace char-based split with token-based,
  load tokenizer in worker once, benchmark on representative corpora
- 1 plan: regression suite (English prose, markdown+code, CJK, structured/JSON)
  comparing chunk-quality vs char-based baseline
- Optional: extend to make tokenizer-per-model configurable when adding 2nd embedding
  model

Risks:
- Bundle size in Vercel function (xenova transformer + WASM tokenizer ~5–10MB)
- Cold start latency on first tokenization (one-time model load)
- Determinism of chunks across deploys (tokenizer version pinning)

## Breadcrumbs

Related code and decisions in the current codebase:

- `src/lib/knowledge-base/chunker.ts` — char-based chunker; `CHUNK_SIZE_CHARS = 1400`
  (was 2048 pre-`0b2bc3e`); sentence/paragraph split heuristics in `findBestSplit()`
- `src/lib/knowledge-base/embeddings.ts` — NIM call site; `MAX_INPUT_CHARS = 1800`
  truncation guard; `NIM_MODEL = "nvidia/nv-embedqa-e5-v5"` (1024-dim, 512-token cap)
- `src/__tests__/knowledge-base/chunk.test.ts` — 9 tests guarding char budget;
  the markdown-with-code regression test from Phase 27 UAT lives here
- `src/lib/knowledge-base/ingest.ts:47` — pipeline order: extract → chunk → embed → tx
- `src/lib/knowledge-base/retriever.ts` — query-side embedding; would also benefit from
  token-aware truncation if user queries get long
- Commit `0b2bc3e` — A+C hot-patch this seed defers the proper fix of
- `.planning/phases/27-rest-api-mcp-slash-command/27-UAT.md` Test 2c — surfacing event

## Notes

The hot-patch is good enough for English prose + light markdown, which covers the
current Modular9 user base. Don't promote this seed to a phase prematurely — wait
until either (a) a real user reports retrieval degradation, (b) i18n becomes a
roadmap goal, or (c) we add a second embedding provider with a different tokenizer
(at which point we need per-model tokenizer config anyway).

When activated, the v1.5 chunker tests (`chunk.test.ts`) become the "before"
behaviour to compare against — keep them passing, or update with explicit
"behaviour change" notes in the diff.
