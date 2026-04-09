# Progress

> Last updated: 2026-04-09

## Current Status

Modular9 is live at modular9.vercel.app with a Render BullMQ worker handling all LLM execution. Recent focus has been on execution UX polish, node-level usability improvements, and bug fixes in error surfacing.

## Recently Completed

- **Double-normalization error bug fixed** — node-level catch re-threw `new Error(normalizedMsg)`, stripping `status`/`provider` fields; run-level `normalizeError` then fell back to generic message. Fixed in both `inline-executor.ts` and `execution.worker.ts`
- **Content Editor example dropdown** — `Select` above JSON textarea pre-fills 2–4 curated payloads per plugin type, covering ~50 plugins across all packs
- **Default model reverted to `nvidia/llama-3.1-nemotron-70b-instruct`** — `nemotron-3-super-120b-a12b` returns 404; reverted across all 7 references
- **Errors tab in LivePreviewDrawer** — aggregates per-node and run-level errors; red badge; auto-activates on failed run
- **Collapsible Input/Output in ExecutionCard** — chevron toggles; Raw/Rendered toggle preserved
- **NVIDIA error normalizer** — per-provider handling for 401/429/402/404/5xx; bodies no longer false-trigger generic message
- **StoryForge auth header fix** — corrected from `Authorization: Bearer` to `X-API-Key`
- **Execution performance** — parallelized edge filters + trivial filter detection (skips 60–120s LLM calls)

## In Progress

- Users with existing nodes on broken `nemotron-3-super-120b-a12b` must manually re-select model

## Up Next

- Phase 20: `@logic-md/mcp` npm publish (bin entry, template copy, README config examples)
- Artifacts Builder prompt fix — stop wrapping entire output in one code fence
- Investigate sentinel userId `00000000-...` in recent runs
