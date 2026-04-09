# Roadmap

> Last updated: 2026-04-09

## Now (Active)

- [ ] Verify execution speed improvement after filter optimization deploy
- [ ] Phase 20: `@logic-md/mcp` npm publish -- bin entry, template copy in prepack, README config examples for Claude Desktop / Cursor / Windsurf, `npx @logic-md/mcp` smoke test

## Next

- [ ] **NVIDIA branch in `normalizeError`** -- NVIDIA API errors (401, 429, model not found) fall through to generic message because normalizer only recognizes `openai` and `anthropic` providers
- [ ] **Artifacts Builder prompt fix** -- system prompt wraps entire output in one code fence, defeating per-block syntax highlighting
- [ ] **Reap orphan `running` rows** -- 3 rows in `execution_history` from early Render builds never transitioned to terminal state
- [ ] **Delete orphaned Render env vars** -- `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `STORYFORGE_API_KEY` are set but no code reads them
- [ ] **Investigate sentinel userId** -- `00000000-0000-0000-0000-000000000000` appearing in recent runs; either demo/anon leak or `getSessionUserId()` bug

## Later

- [ ] Workflow settings UI for `timeoutMinutes` per workflow (currently DB-only, no UI)
- [ ] Look-ahead filter model selection UI (currently auto-picks cheapest BYOK model)
- [ ] Per-node timeout vs. global wall-clock timeout
- [ ] Secret rotation for keys briefly printed to stdout during debugging session
