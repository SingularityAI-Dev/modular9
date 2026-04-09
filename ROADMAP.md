# Roadmap

> Last updated: 2026-04-09

## Now (Active)

- [ ] Verify YouTube Scripts node runs cleanly end-to-end after DB defaultModel migration fix

## Next

- [ ] **Phase 20: `@logic-md/mcp` npm publish** — bin entry, template copy in prepack, README config examples for Claude Desktop / Cursor / Windsurf, `npx @logic-md/mcp` smoke test
- [ ] **Investigate sentinel userId** — `00000000-0000-0000-0000-000000000000` appearing in recent runs
- [ ] **Reap orphan `running` rows** — 3 rows in `execution_history` never transitioned to terminal state
- [ ] **Evaluate new default model** — `nvidia/llama-3.3-nemotron-super-49b-v1` or Llama 4 Scout as replacement for `nemotron-70b`
- [ ] **Delete orphaned Render env vars** — `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `STORYFORGE_API_KEY` set but unused

## Later

- [ ] Workflow settings UI for `timeoutMinutes` per workflow (currently DB-only, no UI)
- [ ] Look-ahead filter model selection UI (currently auto-picks cheapest BYOK model)
- [ ] Per-node timeout vs. global wall-clock timeout
- [ ] Secret rotation for keys briefly printed to stdout during debugging session
- [ ] Content Editor: extend example coverage to remaining ~50 plugins
- [ ] Sidebar output white block — monitor for regression (has regressed twice; fix is fragile)
