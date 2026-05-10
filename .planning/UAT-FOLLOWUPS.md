# UAT Follow-ups

Items deferred from phase UAT close-outs that need revisiting once a downstream phase ships the prerequisite. Each entry: phase of origin, what's deferred, what unblocks it, and where the live evidence will land when retested.

---

## FU-27-01 — MCP `modular9_list_knowledge_bases` happy-path JSON capture

- **Origin:** Phase 27 (REST API + MCP + Slash Command), EVIDENCE_4_3
- **Filed:** 2026-05-10
- **Status:** open
- **Unblocked by:** Phase 28 (Settings → API Keys UI)

**What was deferred:**
The verbatim JSON body returned by `modular9_list_knowledge_bases` against the deployed Modular9 API. During Phase 27 close-out the live MCP call routed correctly through the transport, the tool handler executed `apiFetch('/api/knowledge-bases')`, and the upstream API returned `401 Unauthorized` because the `MODULAR9_API_KEY` configured in `~/.claude.json → mcpServers.modular9.env` is stale (likely revoked or scoped to an older deployment). Phase 27 contract was fully verified — registration, discovery, routing, and the documented auth-error fallback path all worked — but the happy-path payload (markdown table of KBs) was not captured.

**What unblocks it:**
Phase 28 ships the `Settings → API Keys` UI for issuing/rotating user API keys. Once Phase 28 lands:
1. Generate a fresh `m9_...` key via the Settings UI (logged in as the same user that owns at least one KB).
2. Update `~/.claude.json → mcpServers.modular9.env.MODULAR9_API_KEY` with the new value.
3. Restart Claude Code so the MCP server respawns with the new env.
4. Run `mcp__modular9__modular9_list_knowledge_bases` (no arguments) and capture the JSON body.
5. Run `/modular9:knowledge-bases` and capture the rendered markdown table.

**Where the evidence lands when retested:**
Append a verbatim transcript block to `.planning/phases/27-rest-api-mcp-slash-command/27-UAT.md` immediately under EVIDENCE_4_3, labelled `<EVIDENCE_4_3_HAPPY_PATH>`. Update `deferred_evidence` frontmatter and SC #4 row in the summary table to drop the "happy-path JSON parked" qualifier.

**Why this is non-blocking:**
- Phase 27's deliverable is the tool surface and slash command wiring, not key issuance.
- The 401 path the live test exposed is the exact graceful-failure branch the slash command body was specified to handle ("If the call fails with an auth error, say: Your MODULAR9_API_KEY is not configured or invalid...") — so even the failure mode exercises the Phase 27 contract correctly.
- Phase 28 is the natural place to retest end-to-end because its UI is what produces the prerequisite (a valid key).
