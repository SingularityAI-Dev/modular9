# Status

> Updated: 2026-06-10

## Where we are

Modular9 is a Next.js 15 visual workflow orchestrator (canvas + plugins + execution engine). Current thread: debugging a reproducible "Failed to save" (and downstream "Cannot run — save failed") that the user hits on a workflow after it has been run. Phase-1 instrumentation is pushed (`3870d1f`): `saveWorkflow` now logs the real exception + payload size instead of the client's generic masked string. Code analysis ruled out the leading hypothesis (run output does NOT auto-accumulate on `node.data`); the verbatim server error is now the gating evidence — awaiting the user's reproduction before the Phase-2 fix. Prior arc this week was Composer reliability (3 fixes on main, one live UAT still user-owned). Localhost (:3001) primary; cloud secondary.

## Recent

- 2026-06-10: saveWorkflow failure instrumentation (`3870d1f`): try/catch + `console.error` of the real exception (name/message/stack) plus `workflowId`, `payloadBytes`, node/edge counts. Ruled out auto-accumulated `node.data` output (output lives in a separate execution stream; `stripRuntimeNodeState` only strips `status`; only `pinnedOutput` survives, and it's a manual pin). No `serverActions.bodySizeLimit` set → default ~1MB. See [[project-save-payload-anatomy]].
- 2026-06-10: Credential-aware Composer model (`f1b44a5`): `chatWithAgent` resolves the model from the user's BYOK keys, reliability-first (anthropic→`claude-sonnet-4-6`, else openai→`gpt-4o`, else NIM `DEFAULT_COMPOSER_MODEL`). `COMPOSER_MODELS` + pure `pickComposerModel` SSOT in `default-model.ts`; 7 tests.
- 2026-06-10: Composer normalization + pack awareness (`4d827ff`): `normalizeGraphChanges` coerces `type:"connector"` → specialist and repairs edge handles per node-type table (fixes ghost nodes + KB in/out vs input/output drops); `detectNamedPacks` + PACK FOCUS so "from the agency pack" actually builds from pack plugins. +7 tests.
- 2026-06-10: Anthropic live model IDs SSOT (`0ffc654`): `ANTHROPIC_MODELS` (Opus 4.8 / Sonnet 4.6 / Haiku 4.5) feeds every picker + the allowlist; key test now probes `GET /v1/models` so it never rots on model retirement.
- 2026-06-06: Security-audit evidence grounding (`0897dcc`): EVIDENCE CONTRACT + `evidence-filter.ts` deterministic citation drop in both executors. Verified on Nvidia-CLI.
- 2026-06-06: Canvas execution-state polish (5 commits): node rings removed, status stripped on save/load, terminal color only on sink connectors.

## Next

- BLOCKING (user-owned, awaiting answer): reproduce the save failure — run the agency-pack workflow, hit Save, paste the `[saveWorkflow] DB write failed { … }` line from the SERVER log (next dev / function log, not browser console). Branch on it: `payloadBytes` > ~1,000,000 with a body-size error → Phase-2 = definition-only whitelist in `stripRuntimeNodeState` (drop status, pinnedOutput, any non-definition field) + optional `serverActions.bodySizeLimit` raise; small payload + logged error → fix the named exception (JSONB / UnauthenticatedError / other). Definition-only strip is the correct end-state regardless; hold for the log line first.
- LIVE Composer verification (open item from prior arc, user-owned): configure ONLY an Anthropic key, trigger a Composer generation, confirm the server log shows `[Agent] Calling claude-sonnet-4-6 …` and a clean completion with no 180s timeout. With no Anthropic/OpenAI key it must fall back to `qwen/qwen3-coder-480b-a35b-instruct` on NIM. Decided: do NOT seed the guest-key harness for this — it only exercises the NIM fallback branch, so it can't test the Anthropic path; the real browser test stands on its own.
- Follow-on (NOT fixed this session): summarizer, improve-prompt, and the look-ahead filter are still NIM-pinned. Only node execution and now the Composer respect/route to a non-NIM provider. Revisit if NIM reliability keeps biting those paths.
- Carry-over UATs from 06-06: Security Audit end-to-end on :3001 (cite real file:line, real sinks, no fabrication); settled-viz layer (neutral at rest, blue dash settles, sink-only green/red); 7-card Composer truncation.
- Parity gaps still open: inline executor lacks the worker's pinned-output block and emits run:complete after a node error (evidence-filter has parity, these don't).
- Awaiting Rainier: sidebar trigger rows — keep state-color dot or brand-only?
- Housekeeping: rename `src/middleware.ts` → `src/proxy.ts` (Next 16); GSD de-branding remainder in CLAUDE.md (commit/push rule + slash-command block).
