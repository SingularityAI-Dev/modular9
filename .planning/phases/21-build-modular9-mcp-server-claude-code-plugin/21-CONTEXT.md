# Phase 21: Build Modular9 MCP server + Claude Code plugin - Context

**Gathered:** 2026-04-12
**Status:** Ready for planning
**Source:** Inline task spec from user

<domain>
## Phase Boundary

Create a new MCP server (`packages/modular9-mcp/`) that exposes Modular9's workflow engine to Claude Code. Users can list/run/create workflows from the Claude Code CLI via natural language or slash commands. Includes API key auth system, 5 Claude Code slash commands, and a natural-language skill.

The MCP server is a thin HTTP wrapper — it does NOT re-implement workflow logic. It calls existing `/api/*` endpoints with Bearer token auth.

**Explicitly out of scope:** packages/mcp/ (LOGIC.md MCP), execution engine, agent-runner, llm-gateway, error-normalizer.

</domain>

<decisions>
## Implementation Decisions

### Package Structure
- New package at `packages/modular9-mcp/` following same structure as `packages/mcp/` (LOGIC.md MCP)
- Package name: `@modular9/mcp`, bin entry: `modular9-mcp`
- TypeScript, tsconfig extends root
- Dependencies: @modelcontextprotocol/sdk, zod
- Entry point: src/index.ts

### Transport
- stdio (primary) + StreamableHTTP (for remote use)
- Same dual-transport pattern as packages/mcp/

### Auth Architecture
- MCP server reads MODULAR9_API_KEY env var
- Calls Modular9's existing Next.js API routes at MODULAR9_BASE_URL (default https://vulpin-modular-nine.vercel.app)
- Bearer token on every request
- API keys stored hashed (sha256) in new `apiKeys` table
- Keys shown once on generation, never retrievable after
- Middleware validates Bearer token on /api/workflows, /api/executions, /api/templates, /api/plugins when Authorization header present
- Session auth (NextAuth) still works for browser — dual auth path

### MCP Tools (8 total — each = one API call)
- `modular9_list_workflows` → GET /api/workflows
- `modular9_get_workflow` → GET /api/workflows/:id
- `modular9_run_workflow` → POST /api/executions (body: workflowId, triggerInput)
- `modular9_get_execution_status` → GET /api/executions/:id
- `modular9_list_templates` → GET /api/templates
- `modular9_load_template` → POST /api/workflows (from template)
- `modular9_list_packs` → GET /api/plugins (grouped by pack)
- `modular9_list_plugins` → GET /api/plugins (flat)
- If API routes don't exist yet, create minimal read-only versions

### API Key System
- New `apiKeys` table in schema.ts: id, userId, name, hashedKey, createdAt, lastUsedAt
- API route at src/app/api/api-keys/route.ts for list/create/revoke
- Settings UI page at src/app/settings/api-keys/page.tsx
- Drizzle migration generated

### Claude Code Plugin
- 5 slash commands in .claude/commands/modular9/:
  - /modular9:list — list workflows
  - /modular9:run <name> — run workflow with interactive input
  - /modular9:templates — list templates
  - /modular9:load <name> — load template
  - /modular9:packs — list packs grouped
- Each .md file has YAML frontmatter + prompt body (same pattern as .claude/commands/logic/)

### Claude Code Skill
- File: .claude/skills/modular9/SKILL.md
- Natural language workflow orchestration
- Maps user intents to MCP tool calls
- Handles errors (auth failure → direct to generate API key)

### MCP Registration
- Add "modular9" entry to .claude/settings.json alongside existing "logic-md"
- Uses node ./packages/modular9-mcp/dist/index.js with env vars

### Claude's Discretion
- Internal implementation patterns for the MCP tools (error handling, retry logic)
- API key UI page design (follow existing settings page patterns)
- Exact Zod schemas for tool inputs/outputs
- Whether to create a test script (scripts/test-mcp.mts)

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Existing MCP Server (reference implementation — DO NOT MODIFY)
- `packages/mcp/src/index.ts` — Entry point pattern
- `packages/mcp/src/server.ts` — McpServer creation pattern
- `packages/mcp/src/transport/stdio.ts` — stdio transport
- `packages/mcp/src/transport/http.ts` — StreamableHTTP transport
- `packages/mcp/src/tools/index.ts` — Tool registration pattern
- `packages/mcp/package.json` — Package.json structure, bin entry, tsup config
- `packages/mcp/tsconfig.json` — TypeScript config

### Existing Claude Code Plugin (reference implementation)
- `.claude/commands/logic/` — 5 slash command .md files (pattern to follow)
- `.claude/settings.json` — MCP server registration

### Database Schema
- `src/lib/db/schema.ts` — Drizzle schema (add apiKeys table here)

### API Routes
- `src/app/api/plugins/route.ts` — Existing /api/plugins endpoint
- `src/app/api/executions/route.ts` — Existing /api/executions endpoint
- `src/app/api/workflows/` — Check if exists, create if not

### Auth
- `src/lib/auth.ts` or equivalent — NextAuth session handling (must coexist with API key auth)

</canonical_refs>

<specifics>
## Specific Ideas

- MODULAR9_BASE_URL env var must never be hardcoded — always read from environment
- API key middleware must not break existing session auth for browser users
- Test script at scripts/test-mcp.mts for verifying all 8 tools work

</specifics>

<deferred>
## Deferred Ideas

- npm publish of @modular9/mcp (separate task after validation)
- Remote StreamableHTTP deployment (stdio is sufficient for v1)
- Webhook-triggered workflow execution from MCP tools
- MCP resources (exposing workflow data as MCP resources)

</deferred>

---

*Phase: 21-build-modular9-mcp-server-claude-code-plugin*
*Context gathered: 2026-04-12 via inline task spec*
