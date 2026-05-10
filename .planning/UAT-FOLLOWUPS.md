# UAT Follow-ups

Items deferred from phase UAT close-outs that need revisiting once a downstream phase ships the prerequisite. Each entry: phase of origin, what's deferred, what unblocks it, and where the live evidence will land when retested.

---

## FU-27-01 — MCP `modular9_list_knowledge_bases` happy-path JSON capture

- **Origin:** Phase 27 (REST API + MCP + Slash Command), EVIDENCE_4_3
- **Filed:** 2026-05-10
- **Status:** open
- **Unblocked by:** User regenerates `MODULAR9_API_KEY` (the `/settings/api-keys` UI shipped in Phase 22 — no future phase needed)

**What was deferred:**
The verbatim JSON body returned by `modular9_list_knowledge_bases` against the deployed Modular9 API. During Phase 27 close-out the live MCP call routed correctly through the transport, the tool handler executed `apiFetch('/api/knowledge-bases')`, and the upstream API returned `401 Unauthorized` because the `MODULAR9_API_KEY` configured in `~/.claude.json → mcpServers.modular9.env` is stale (likely revoked or scoped to an older deployment). Phase 27 contract was fully verified — registration, discovery, routing, and the documented auth-error fallback path all worked — but the happy-path payload (markdown table of KBs) was not captured.

**What unblocks it:**
The `/settings/api-keys` UI already shipped (Phase 22, UAT'd in Phase 24) — no future phase is required. To produce a valid key:
1. Sign in to https://modular9.vercel.app and visit `/settings/api-keys`.
2. Generate a fresh `m9_...` key (the user must own at least one KB for `list_knowledge_bases` to return a non-empty array; otherwise the empty-list output is itself the happy-path payload).
3. Update `~/.claude.json → mcpServers.modular9.env.MODULAR9_API_KEY` with the new value.
4. Restart Claude Code so the MCP server respawns with the new env.
5. Run `mcp__modular9__modular9_list_knowledge_bases` (no arguments) and capture the JSON body.
6. Run `/modular9:knowledge-bases` and capture the rendered markdown table.

**Where the evidence lands when retested:**
Append a verbatim transcript block to `.planning/phases/27-rest-api-mcp-slash-command/27-UAT.md` immediately under EVIDENCE_4_3, labelled `<EVIDENCE_4_3_HAPPY_PATH>`. Update `deferred_evidence` frontmatter and SC #4 row in the summary table to drop the "happy-path JSON parked" qualifier.

**Why this is non-blocking:**
- Phase 27's deliverable is the tool surface and slash command wiring, not key issuance.
- The 401 path the live test exposed is the exact graceful-failure branch the slash command body was specified to handle ("If the call fails with an auth error, say: Your MODULAR9_API_KEY is not configured or invalid...") — so even the failure mode exercises the Phase 27 contract correctly.
- The `/settings/api-keys` UI for generating a replacement key is already shipped — completing this follow-up is a 5-minute env-config task the user can do at any time, independent of any future phase.
