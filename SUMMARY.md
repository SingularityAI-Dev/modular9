# Utility-model provider fallback chain (summarizer + improve-prompt)

Date: 2026-06-15
Commit: `de506b3`

## Problem

Utility-tier calls (workflow summarizer, improve-prompt) resolve a model FREE-FIRST, so an NVIDIA-key holder is routed to the shared NIM endpoint. `pickUtilityModel` returned a SINGLE model with no inter-provider fallback, and NIM 503s under capacity saturation (`project_nvidia_503_capacity`). On a 503 the gateway exhausts its internal retries, `summarizeRun` catches at `summarizer.ts:93`, logs `[summarizer] runId=… skipped:`, returns null, and the run summary stays NULL. improve-prompt had the same single-pick structure. This is the empty-Agent-Summary symptom the user observed.

## What changed

Shared fallback runner over the user's HELD providers, free-first ordered, advancing on transient failures:

1. `src/lib/execution/default-model.ts` — new pure `pickUtilityModelChain(providers): string[]` returning the ordered list (nvidia → openai → anthropic), every entry an existing SSOT constant. `pickUtilityModel` now returns `chain[0]` (backward-compatible).
2. `src/lib/execution/utility-llm.ts` (new) — `callUtilityLLMWithFallback({ userId, models, system, prompt, ... })` walks the chain. `isRetryableUtilityError` classifies by HTTP STATUS, never response text: advance on 429 / 401 / 403 / 5xx / no-status (network/timeout) and on `MissingCredentialError` / `CredentialDecryptionError` (skip that provider); rethrow on deterministic 4xx (400/402/404…) and on user `AbortError`. On each advance it logs `[utility-llm] <label>: <model> failed (status=NNN), falling back to <next>`.
3. `src/lib/execution/model-resolver.ts` — new `resolveUtilityModelChain(userId): string[]` (same never-throw contract; degrades to the no-keys default chain on DB failure). `resolveUtilityModel` kept as `chain[0]`.
4. `src/lib/execution/summarizer.ts` — `SummarizeRunArgs` gains `models?: string[]` (chain) alongside the back-compat `model?`. The single `callLLM` is replaced by `callUtilityLLMWithFallback`. The existing try/catch → null + `[summarizer] … skipped:` log is preserved as the FINAL behavior once the whole chain fails.
5. `src/workers/execution.worker.ts` and `src/lib/execution/inline-executor.ts` — resolve and pass `models: await resolveUtilityModelChain(userId)`.
6. `src/actions/improve-prompt.ts` — non-local path routes through `callUtilityLLMWithFallback` with the chain. (Localhost `NEXT_PUBLIC_LOCAL_CLAUDE_IMPROVE=true` claude-CLI path is unchanged.)

## Verification

TDD: 16 new tests written failing-first, then made green.
- `utility-llm-fallback.test.ts` (6): first-success no-fallback; 503 → next provider; double-retryable → third provider; missing-credential skips provider; all-fail rethrows last error; deterministic 400 aborts without trying others.
- `utility-model.test.ts` (+5): chain order, held-only membership, no-keys single-element default, every entry an SSOT constant, `pickUtilityModel` = head-of-chain.
- `summarizer-model.test.ts` (+2): chain walk recovers and populates the summary (no skip line); skip line logged only after the whole chain fails. Existing passthrough tests still green.
- `inline-executor-parity.test.ts`: updated to the chain contract (`resolveUtilityModelChain` + `models:`).

`npx vitest run src/__tests__/execution src/__tests__/correctness` → 152 passed, 1 failed. The single failure (`token-limit.test.ts` "75,000") is PRE-EXISTING and unrelated: confirmed by stashing this change and re-running on the clean tree (still fails — a locale `toLocaleString` formatting issue on this machine).

Build gate: `pnpm build` exit 0.

## Live UAT (owed, per CLAUDE.md verification protocol — not green-units-alone)

Run a workflow on :3001 as an NVIDIA-key holder who ALSO holds a second provider key, and read the dev terminal after `run:complete`. A NIM-fail-then-fallback run prints, in order:

1. `[LLMGateway] Direct call to NVIDIA NIM for meta/llama-3.3-70b-instruct`
2. `[LLMGateway] NVIDIA 503 (attempt 1/3), retrying in 2000ms` … (gateway internal retries, up to 3)
3. `[LLMGateway] NVIDIA API Error: …` then `[LLMGateway] NVIDIA Fetch Error: …` (internal retries exhausted)
4. `[utility-llm] summarizer runId=<id>: meta/llama-3.3-70b-instruct failed (status=503), falling back to <next-model>`
5. then the next provider's call succeeds → the Agent Summary populates and there is NO `[summarizer] runId=<id> skipped:` line.

Interpretation:
- Lines 4 + 5 present, summary populated, no `skipped:` → fallback working as designed.
- A `[summarizer] runId=<id> skipped:` line → every held provider failed (genuine outage), summary legitimately NULL.
- No `[utility-llm] … falling back` line and a populated summary → NIM succeeded on its own (no fallback needed); also correct.

A user holding ONLY an NVIDIA key has a one-element chain, so NIM failure still NULLs the summary (nothing to fall back to) — expected; the fix helps users who hold a second provider key. improve-prompt verification is the same signal on the in-canvas sparkle path (non-local).
