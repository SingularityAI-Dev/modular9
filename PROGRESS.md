# Progress

> Last updated: 2026-04-09

## Current Status

Modular9 is live at modular9.vercel.app with a Render BullMQ worker handling all LLM execution. The multi-session NVIDIA model-not-found bug is fully resolved. Recent session focused on per-node model UX improvements and a retrospective that seeded project memory and tightened CLAUDE.md rules.

## Recently Completed

- **DB defaultModel migration in worker** — `agent-runner.ts` now validates the raw DB `defaultModel` against `OUTDATED_DB_DEFAULTS` inline and remaps + persists the fix; resolves the multi-session NVIDIA 404 that persisted even after `credentials.ts` was patched (root cause: BullMQ worker bypasses `getDefaultModel()`)
- **Clear model selection per node** — "Use default model" sentinel item in the per-node model dropdown resets `selectedModel` to `null`
- **Model dropdown height fix** — `max-h-[min(20rem,60vh)]` prevents the list from overflowing smaller screens
- **NIM model list expanded** — per-node dropdown has ~45 models across 9 grouped sections
- **CLAUDE.md workflow rules** — added "always commit+push after changes" rule and Gotchas section (execution worker DB pattern)
- **Project memory seeded** — auto-commit rule, DB fallback pattern, user profile, sidebar white block regression warning

## In Progress

- Awaiting user verification that YouTube Scripts node runs cleanly end-to-end after DB defaultModel fix

## Up Next

- Phase 20: `@logic-md/mcp` npm publish (bin entry, template copy, README config examples)
- Investigate sentinel userId `00000000-...` in recent runs
- Reap orphan `running` rows in `execution_history`
- Evaluate new default model (`nvidia/llama-3.3-nemotron-super-49b-v1` or Llama 4 Scout)
