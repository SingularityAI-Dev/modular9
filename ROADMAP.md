# Roadmap

> Last updated: 2026-04-14

## Now (Active)

- [ ] **Apply migration 0004_elite_xorn.sql** to prod Postgres — creates `api_keys` table for Modular9 MCP auth
- [ ] **Phase 21 human UAT** — 5 live-env tests (see `.planning/phases/21-.../21-HUMAN-UAT.md`)
- [ ] **StoryForge connector auth** — 401 on outbound call; find where API key is stored and fix the request header
- [ ] **Error attribution** — connector failures should blame the connector node, not the previous specialist node
- [ ] Run Drizzle migration 0003 against prod DB

## Next

- [ ] **Phase 20: `@logic-md/mcp` npm publish** — bin entry, template copy in prepack, README config examples
- [ ] **Add M9-* requirement IDs to REQUIREMENTS.md** — plan frontmatter references `M9-AUTH/API/PKG/TOOL/CC-*` but formal defs missing (doc hygiene)
- [ ] **Investigate sentinel userId** — `00000000-0000-0000-0000-000000000000` appearing in recent runs
- [ ] **Reap orphan `running` rows** — rows in `execution_history` that never transitioned to terminal state
- [ ] **Delete orphaned Render env vars** — `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `STORYFORGE_API_KEY` set but unused

## Later

- [ ] Workflow settings UI for `timeoutMinutes` per workflow (currently DB-only, no UI)
- [ ] Look-ahead filter model selection UI (currently auto-picks cheapest BYOK model)
- [ ] Per-node timeout vs. global wall-clock timeout
- [ ] Content Editor: extend example coverage to remaining ~50 plugins
- [ ] Sidebar output white block — monitor for regression (has regressed twice; fix is fragile)
