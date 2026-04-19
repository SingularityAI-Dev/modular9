---
status: partial
phase: 25-embedding-ingestion-engine-alignment
source: [25-VERIFICATION.md]
started: 2026-04-19T00:00:00Z
updated: 2026-04-19T00:00:00Z
---

## Current Test

[awaiting human testing — both items scoped for follow-up phases]

## Tests

### 1. Live NVIDIA NIM 1024-dim smoke test
expected: `embed(["hello"], <user-with-nvidia-key>)` returns `number[][]` where `vectors[0].length === 1024` against the real NIM endpoint. Confirms NVIDIA NIM `nv-embedqa-e5-v5` produces 1024-dim vectors end-to-end (automated tests mock NIM).
result: [pending]
deferred_rationale: Explicitly deferred by user per discuss-phase decision. Will fold into Phase 26 (worker) or Phase 27 (HTTP route) UAT when a real user key and test path are available.

### 2. First live-DB end-to-end `ingestDocument()` write
expected: Real PDF/DOCX buffer passed through `ingestDocument({kbId, userId, sourceRef, buffer, mimeType})` against Neon dev branch → chunks persisted with 1024-dim embeddings, `chunkCount`/`documentCount`/`lastIngestedAt` incremented, transaction commits cleanly.
result: [pending]
deferred_rationale: Out of Phase 25 scope by design — goal states "No HTTP, no UI, no queue — just the core engine." End-to-end write-path requires Phase 26 worker or Phase 27 HTTP route to invoke `ingestDocument()` from an actual entry point. Prod schema shape is already confirmed via `\d` output in `25-01-SUMMARY.md § Apply Evidence`.

## Summary

total: 2
passed: 0
issues: 0
pending: 2
skipped: 0
blocked: 0

## Gaps
