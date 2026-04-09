# Progress

> Last updated: 2026-04-09

## Current Status

Modular9 is live at modular9.vercel.app with a Render BullMQ worker handling all LLM execution. Recent session focused on two recurring bugs (NVIDIA model-not-found errors, Artifacts Builder white iframe) and a major expansion of the per-node model selector.

## Recently Completed

- **NIM model list expanded** — per-node model dropdown now has ~45 models across 9 grouped sections (Nemotron, Llama, DeepSeek, Mistral, Qwen, Gemma, Phi, Other NIM, OpenAI, Anthropic) with SelectGroup headers
- **Model sanitization at enqueue** — `executions/route.ts` strips known-broken model strings before sending to Render worker; immediate Vercel-side fix, no Render redeploy needed
- **Auto-remap stale models in worker** — `agent-runner.ts` remaps any `selectedModel` not in `KNOWN_VALID_MODELS` to user's DB default; `credentials.ts` silently migrates `nemotron-3-super-120b-a12b` DB default
- **Artifacts Builder white iframe fixed** — iframe `bg-white` → `bg-background`; `SKILL.md` now explicitly requires a single `\`\`\`html` fence with Tailwind CDN and dark base styles
- **Error normalization double-wrap fixed** — node-level catch no longer strips `status`/`provider` fields
- **Content Editor example dropdown** — curated payloads for ~50 plugins

## In Progress

- Verifying YouTube Scripts node runs cleanly after model sanitization fix deploys

## Up Next

- Phase 20: `@logic-md/mcp` npm publish (bin entry, template copy, README config examples)
- Investigate sentinel userId `00000000-...` in recent runs
- Reap orphan `running` rows in `execution_history`
