# Status

> Updated: 2026-06-10

## Where we are

Modular9 is a Next.js 16 visual workflow orchestrator (canvas + plugins + execution engine). The save-failure thread is CLOSED: root cause was ECONNREFUSED from Docker Desktop quitting (local Postgres down), not payload size; node.data does not accumulate run output. Docker auto-start is now fixed on the user's machine. Composer reliability arc is done and verified live: credential-aware model resolver routes to `claude-sonnet-4-6`, no 180s NIM timeouts, registry memoized (60-80s to ~4ms). Current thread: prompt-quality backlog (connector terminals, Q&A answerer) and the refinement patch-protocol, plus one owed UAT (grounded audit post-evidence-filter). Localhost (:3001) primary; cloud secondary.

## Recent

- 2026-06-10: Connector-terminal fix shipped AND UAT PASSED (`2c530df` + `9595618`): Composer catalog partitioned into AVAILABLE SPECIALISTS / AVAILABLE CONNECTORS (membership via `CONNECTOR_PLUGIN_IDS` SSOT), DESTINATION rule hardened (delivery MUST end in a connector; *-copy feeds, never terminates), and `detectPlatformConnectors` word-boundary alias force-include so "publish to X" always pulls the `twitter` connector into the catalog. 12 new tests, build green, two-stage subagent review passed. Live deterministic checks on :3001 PASSED; model-output UAT PASSED via browser Composer on the authed Anthropic path (Sonnet 4.6): Chat Trigger to twitter-copy specialist to twitter connector terminal with action "Post Tweet" pre-selected (see SUMMARY.md). Task complete.
- 2026-06-10: Grounded-audit UAT PASSED: Security Audit workflow ran end-to-end on :3001 (65,212 tokens, ~$0.0177) and posted Nvidia-CLI issue #13. All 5 findings (execute_command shell=True, git-clone f-string injection, web_fetch SSRF, write_file path traversal, PermissionMode.AUTO) verified: every code quote is verbatim in upstream source. The evidence filter (`0897dcc`) kills fabrication. Residual gap: cited line numbers are model-invented and all wrong; see Next.
- 2026-06-10: Save bug RESOLVED: server log showed ECONNREFUSED; Docker Desktop had quit, taking local Postgres down. Workflows were never lost, the list query just hit a dead DB. User enabled Docker auto-start at sign-in. Recovery runbook: `open -a Docker`, `docker compose up -d postgres`, `docker compose ps`, restart `pnpm dev`.
- 2026-06-10: Composer live verification PASSED: server log showed `[Agent] Calling claude-sonnet-4-6 …`, clean completion, no timeout. Agency-pack generation, refinement, persistence (8 workflows in DB), and end-to-end execution (real GitHub issue posted) all confirmed.
- 2026-06-10: saveWorkflow failure instrumentation (`3870d1f`): try/catch + `console.error` of the real exception (name/message/stack) plus `workflowId`, `payloadBytes`, node/edge counts. Ruled out auto-accumulated `node.data` output (output lives in a separate execution stream; `stripRuntimeNodeState` only strips `status`; only `pinnedOutput` survives, and it's a manual pin). No `serverActions.bodySizeLimit` set → default ~1MB. See [[project-save-payload-anatomy]].
- 2026-06-10: Credential-aware Composer model (`f1b44a5`): `chatWithAgent` resolves the model from the user's BYOK keys, reliability-first (anthropic→`claude-sonnet-4-6`, else openai→`gpt-4o`, else NIM `DEFAULT_COMPOSER_MODEL`). `COMPOSER_MODELS` + pure `pickComposerModel` SSOT in `default-model.ts`; 7 tests.
- 2026-06-10: Composer normalization + pack awareness (`4d827ff`): `normalizeGraphChanges` coerces `type:"connector"` → specialist and repairs edge handles per node-type table (fixes ghost nodes + KB in/out vs input/output drops); `detectNamedPacks` + PACK FOCUS so "from the agency pack" actually builds from pack plugins. +7 tests.
- 2026-06-10: Anthropic live model IDs SSOT (`0ffc654`): `ANTHROPIC_MODELS` (Opus 4.8 / Sonnet 4.6 / Haiku 4.5) feeds every picker + the allowlist; key test now probes `GET /v1/models` so it never rots on model retirement.
- 2026-06-06: Security-audit evidence grounding (`0897dcc`): EVIDENCE CONTRACT + `evidence-filter.ts` deterministic citation drop in both executors. Verified on Nvidia-CLI.
- 2026-06-06: Canvas execution-state polish (5 commits): node rings removed, status stripped on save/load, terminal color only on sink connectors.

## Next

- Evidence filter line-number correction: the 2026-06-10 grounded-audit UAT PASSED on quotes (issue #13 on Nvidia-CLI; all 5 findings' code quotes verbatim in upstream source, zero fabrication) but every cited line number was wrong (e.g. execute_command cited 51-62, actual 75; web_fetch cited 120-134, actual 174; _check_permission cited 254-266, actual 315). Fix deterministically in `evidence-filter.ts`: locate the verbatim quote's offset in the upstream source, recompute the line range, rewrite the citation; never trust the model's line numbers.
- Refinement patch-protocol: in-canvas AI bar correctly targets the current workflow (keeps id) but returns a full regenerated graph and bulk-replaces via `setNodes`/`setEdges`; edits aren't surgical. Diagnosed, not built. Fix = operations/patch protocol applied through the store's granular methods.
- Q&A answerer: the Knowledge Base node only retrieves; a Q&A workflow needs a downstream answering specialist or it never answers.
- NIM-pinned call sites: summarizer, improve-prompt, look-ahead filter, demo-agent still hardcoded to NIM; give them the same credential-aware treatment as the Composer (`pickComposerModel` pattern).
- Worker/inline executor parity: inline lacks the worker's pinned-output block and emits run:complete after a node error (retry-resume fixed in `c110b3b`; evidence-filter has parity). A single worker-vs-inline parity diff would surface all gaps at once.
- Hygiene (not urgent): definition-only whitelist in `stripRuntimeNodeState`; rename `src/middleware.ts` → `src/proxy.ts` (Next 16).
- Carry-over UATs from 06-06: settled-viz layer (neutral at rest, blue dash settles, sink-only green/red); 7-card Composer truncation.
- Awaiting Rainier: sidebar trigger rows — keep state-color dot or brand-only?
