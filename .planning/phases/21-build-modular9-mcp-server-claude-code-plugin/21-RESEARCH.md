# Phase 21: Build Modular9 MCP server + Claude Code plugin - Research

**Researched:** 2026-04-10
**Domain:** MCP server package, Next.js API routes, Drizzle schema migrations, Claude Code slash commands
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Package Structure**
- New package at `packages/modular9-mcp/` following same structure as `packages/mcp/`
- Package name: `@modular9/mcp`, bin entry: `modular9-mcp`
- TypeScript, tsconfig extends root
- Dependencies: @modelcontextprotocol/sdk, zod
- Entry point: src/index.ts

**Transport**
- stdio (primary) + StreamableHTTP (for remote use)
- Same dual-transport pattern as packages/mcp/

**Auth Architecture**
- MCP server reads MODULAR9_API_KEY env var
- Calls Modular9's existing Next.js API routes at MODULAR9_BASE_URL (default https://vulpin-modular-nine.vercel.app)
- Bearer token on every request
- API keys stored hashed (sha256) in new `apiKeys` table
- Keys shown once on generation, never retrievable after
- Middleware validates Bearer token on /api/workflows, /api/executions, /api/templates, /api/plugins when Authorization header present
- Session auth (NextAuth) still works for browser — dual auth path

**MCP Tools (8 total)**
- `modular9_list_workflows` → GET /api/workflows
- `modular9_get_workflow` → GET /api/workflows/:id
- `modular9_run_workflow` → POST /api/executions
- `modular9_get_execution_status` → GET /api/executions/:id
- `modular9_list_templates` → GET /api/templates
- `modular9_load_template` → POST /api/workflows (from template)
- `modular9_list_packs` → GET /api/plugins (grouped by pack)
- `modular9_list_plugins` → GET /api/plugins (flat)
- If API routes don't exist yet, create minimal read-only versions

**API Key System**
- New `apiKeys` table in schema.ts: id, userId, name, hashedKey, createdAt, lastUsedAt
- API route at src/app/api/api-keys/route.ts for list/create/revoke
- Settings UI page at src/app/settings/api-keys/page.tsx (note: no (platform) group path used in CONTEXT.md)
- Drizzle migration generated

**Claude Code Plugin**
- 5 slash commands in .claude/commands/modular9/
- Pattern: same as .claude/commands/logic/ .md files with YAML frontmatter + prompt body

**Claude Code Skill**
- File: .claude/skills/modular9/SKILL.md
- Natural language workflow orchestration, maps user intents to MCP tool calls

**MCP Registration**
- Add "modular9" entry to .claude/settings.json alongside existing "logic-md"
- Uses `node ./packages/modular9-mcp/dist/index.js` with env vars

### Claude's Discretion
- Internal implementation patterns for the MCP tools (error handling, retry logic)
- API key UI page design (follow existing settings page patterns)
- Exact Zod schemas for tool inputs/outputs
- Whether to create a test script (scripts/test-mcp.mts)

### Deferred Ideas (OUT OF SCOPE)
- npm publish of @modular9/mcp (separate task after validation)
- Remote StreamableHTTP deployment (stdio is sufficient for v1)
- Webhook-triggered workflow execution from MCP tools
- MCP resources (exposing workflow data as MCP resources)
</user_constraints>

---

## Summary

Phase 21 creates a thin HTTP-wrapper MCP server (`packages/modular9-mcp/`) that exposes Modular9's workflow engine to Claude Code. The server is purely a fetch proxy — it translates MCP tool calls into HTTP requests to existing Modular9 Next.js API routes authenticated via Bearer token. No workflow logic is duplicated.

There are three distinct work streams: (1) the new MCP package itself following the existing `packages/mcp/` pattern exactly, (2) the API key system consisting of a Drizzle schema addition + two API routes + a settings UI page + auth middleware changes, and (3) the Claude Code plugin consisting of 5 slash command .md files + one SKILL.md + a settings.json registration entry.

The critical discovery is that several API routes the MCP tools need do not exist yet. `/api/workflows` (list + get by ID), `/api/templates`, and the `modular9_load_template` POST path must all be created from scratch as thin read-only Next.js route handlers. The `/api/executions` POST and GET-by-ID routes already exist and are well-understood.

**Primary recommendation:** Work in this order — (1) API key table + migration + middleware first (all other work depends on auth working), (2) missing API routes, (3) MCP package, (4) Claude Code plugin files.

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| @modelcontextprotocol/sdk | ^1.29.0 | MCP server, transport, tool registration | Same version as packages/mcp/ — already in workspace |
| zod | ^4.3.6 | Tool input schema validation | Same version as packages/mcp/ and the Next.js app — already in workspace |
| tsup | ^8.0.0 | Bundle ESM package with shebang | Same as packages/mcp/ — already in devDependencies there |
| typescript | ^5.7.0 | Type-check | Already in packages/mcp/ devDependencies |

All versions above are [VERIFIED: packages/mcp/package.json] and confirmed current against npm registry [VERIFIED: npm view @modelcontextprotocol/sdk version → 1.29.0, npm view zod version → 4.3.6].

### Drizzle (Next.js app only)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| drizzle-orm | ^0.45.1 | apiKeys table definition, query | Already in project |
| drizzle-kit | (devDep) | generate migration file | `npm run db:generate` already configured |

### No new dependencies required in the root package.json
The MCP package is standalone. The Next.js app adds no new npm dependencies — sha256 hashing uses Node's built-in `crypto.createHash`. [VERIFIED: src/lib/crypto.ts — existing AES-256-GCM crypto uses Node's `crypto` module, no external hash library needed]

**Installation (packages/modular9-mcp/ only):**
```bash
# From packages/modular9-mcp/ — or npm workspaces handles it
npm install @modelcontextprotocol/sdk zod
npm install -D @types/node tsup typescript
```

---

## Architecture Patterns

### Recommended Project Structure
```
packages/modular9-mcp/
├── package.json            # @modular9/mcp, bin: modular9-mcp
├── tsconfig.json           # extends ../../tsconfig.json or standalone
├── tsup.config.ts          # esm, shebang banner, no noExternal needed
└── src/
    ├── index.ts            # entry: parse args, wire transport
    ├── server.ts           # createServer() → McpServer
    ├── transport/
    │   ├── stdio.ts        # StdioServerTransport
    │   └── http.ts         # StreamableHTTPServerTransport
    └── tools/
        ├── index.ts        # registerAllTools(server)
        ├── list-workflows.ts
        ├── get-workflow.ts
        ├── run-workflow.ts
        ├── get-execution-status.ts
        ├── list-templates.ts
        ├── load-template.ts
        ├── list-packs.ts
        └── list-plugins.ts
```

```
src/app/api/
├── api-keys/
│   └── route.ts            # GET list, POST create, DELETE revoke
├── workflows/
│   ├── route.ts            # GET /api/workflows (list)
│   └── [id]/
│       └── route.ts        # GET /api/workflows/:id
└── templates/
    └── route.ts            # GET /api/templates (list)
    # Note: POST /api/workflows handles load-template (template body → new workflow)

.claude/
├── commands/
│   └── modular9/
│       ├── list.md
│       ├── run.md
│       ├── templates.md
│       ├── load.md
│       └── packs.md
├── skills/
│   └── modular9/
│       └── SKILL.md
└── settings.json           # add "modular9" MCP server entry
```

### Pattern 1: MCP Tool as HTTP Client (packages/modular9-mcp/)

Each tool reads MODULAR9_BASE_URL and MODULAR9_API_KEY from env, makes a fetch call, returns JSON as text content.

```typescript
// Source: packages/mcp/src/tools/parse.ts (adapted for HTTP-wrapper pattern)
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'

export function registerListWorkflowsTool(server: McpServer): void {
  server.registerTool(
    'modular9_list_workflows',
    {
      description: 'List all workflows for the authenticated Modular9 user.',
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => {
      const baseUrl = process.env.MODULAR9_BASE_URL ?? 'https://vulpin-modular-nine.vercel.app'
      const apiKey = process.env.MODULAR9_API_KEY
      if (!apiKey) {
        return {
          isError: true,
          content: [{ type: 'text' as const, text: 'MODULAR9_API_KEY env var is not set. Generate a key at Settings > API Keys.' }],
        }
      }
      try {
        const res = await fetch(`${baseUrl}/api/workflows`, {
          headers: { Authorization: `Bearer ${apiKey}` },
        })
        if (!res.ok) {
          return {
            isError: true,
            content: [{ type: 'text' as const, text: `API error ${res.status}: ${await res.text()}` }],
          }
        }
        const data = await res.json()
        return { content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }] }
      } catch (err) {
        return {
          isError: true,
          content: [{ type: 'text' as const, text: `Fetch failed: ${String(err)}` }],
        }
      }
    }
  )
}
```

### Pattern 2: API Key Middleware (dual auth — Bearer OR session)

The existing middleware.ts only handles NextAuth session routing and only runs on non-API routes (matcher excludes `/api`). Bearer token validation must happen **inside individual route handlers** (or a shared utility), NOT in middleware.ts. This is the safe pattern that cannot break existing session auth.

```typescript
// src/lib/api-key-auth.ts — shared utility (Claude's discretion on exact shape)
// Source: inferred from src/lib/auth.ts pattern
import { createHash } from 'node:crypto'
import { db } from '@/lib/db'
import { apiKeys } from '@/lib/db/schema'
import { eq } from 'drizzle-orm'

export async function resolveApiKeyUserId(request: Request): Promise<string | null> {
  const authHeader = request.headers.get('Authorization')
  if (!authHeader?.startsWith('Bearer ')) return null
  const rawKey = authHeader.slice(7)
  const hashed = createHash('sha256').update(rawKey).digest('hex')
  const record = await db.query.apiKeys.findFirst({
    where: eq(apiKeys.hashedKey, hashed),
  })
  if (!record) return null
  // Update lastUsedAt async — fire and forget
  void db.update(apiKeys).set({ lastUsedAt: new Date() }).where(eq(apiKeys.id, record.id))
  return record.userId
}
```

Each API route that needs dual auth calls `resolveApiKeyUserId(request)` first; if null, falls back to `getSessionUserId()`.

### Pattern 3: New Workflow API Routes

No `/api/workflows` routes exist. [VERIFIED: ls src/app/api/ — only auth, chat, connectors, executions, health, knowledge-base, plugins, triggers, user, version]. They must be created as thin read-only wrappers over the existing `actions/workflows.ts` server actions (getUserWorkflows, loadWorkflow) or equivalent direct DB queries.

```typescript
// src/app/api/workflows/route.ts — pattern from src/app/api/executions/route.ts
import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { resolveApiKeyUserId } from '@/lib/api-key-auth'
import { getSessionUserId } from '@/lib/auth'
import { db } from '@/lib/db'
import { workflows } from '@/lib/db/schema'

export async function GET(request: Request) {
  const userId =
    (await resolveApiKeyUserId(request)) ?? (await getSessionUserId())
  const rows = await db
    .select({ id: workflows.id, name: workflows.name, updatedAt: workflows.updatedAt })
    .from(workflows)
    .where(eq(workflows.userId, userId))
  return NextResponse.json(rows)
}
```

### Pattern 4: Drizzle Schema Addition + Migration

The existing migration pattern: add table to `src/lib/db/schema.ts`, then run `npm run db:generate` (drizzle-kit generate), then `npm run db:migrate`. [VERIFIED: drizzle.config.ts, package.json scripts, drizzle/migrations/ structure]

```typescript
// To add to src/lib/db/schema.ts — after existing tables
export const apiKeys = pgTable('api_keys', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  hashedKey: text('hashed_key').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  lastUsedAt: timestamp('last_used_at'),
})
```

No `unique()` constraint on hashedKey is needed since sha256 collision probability is negligible, but an index speeds up lookup. [ASSUMED — no performance requirement specified]

### Pattern 5: Claude Code Slash Command .md Format

[VERIFIED: .claude/commands/logic/*.md — 5 files, no YAML frontmatter present. The files are plain markdown, not YAML-frontmattered.] The CONTEXT.md mentions "YAML frontmatter + prompt body (same pattern as .claude/commands/logic/)" — but the actual logic commands have NO frontmatter. They are plain markdown with a `# /logic:command-name` H1 heading followed by prose instructions.

Example from `.claude/commands/logic/status.md`:
```markdown
# /logic:status

Find all `*.logic.md` files...
Steps:
1. ...
```

The same pattern should be used for modular9 commands.

### Pattern 6: tsup Config for MCP Package

```typescript
// Source: packages/mcp/tsup.config.ts
import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  clean: true,
  shims: false,
  platform: 'node',
  banner: { js: '#!/usr/bin/env node' },
  // No noExternal needed — @modular9/mcp has no private workspace deps
  // SDK and Zod are public npm packages, not bundled
})
```

Key difference from packages/mcp/: no `noExternal` needed because this package has NO private workspace dependency (unlike `@logic-md/core`).

### Pattern 7: .claude/settings.json MCP Server Registration

[VERIFIED: .claude/settings.json — current structure uses "logic-md" with npx]

For local development (not published to npm), the pattern must use `node` with a relative path:
```json
{
  "mcpServers": {
    "logic-md": {
      "command": "npx",
      "args": ["-y", "logic-md-mcp"]
    },
    "modular9": {
      "command": "node",
      "args": ["./packages/modular9-mcp/dist/index.js"],
      "env": {
        "MODULAR9_BASE_URL": "https://vulpin-modular-nine.vercel.app",
        "MODULAR9_API_KEY": "${MODULAR9_API_KEY}"
      }
    }
  }
}
```

Note: Claude Code reads env vars from the shell or from the `env` block. The `env` block value `${MODULAR9_API_KEY}` may not be interpolated by Claude Code — user may need to hardcode or set it in their shell profile. [ASSUMED — Claude Code env interpolation behavior not verified]

### Anti-Patterns to Avoid

- **Do not put Bearer auth in middleware.ts:** The existing middleware matcher excludes `/api` routes entirely (`"/((?!api|_next/static|...).*)"`) so middleware.ts never runs for API calls. Trying to add API key logic to middleware.ts would require rewriting the matcher and risks breaking the NextAuth setup. Do auth inside route handlers instead.
- **Do not import server actions in API routes:** Server actions (in `src/actions/`) use `"use server"` and are designed for Next.js form actions/RSC, not raw fetch. API routes should do direct DB queries or call a shared lib function.
- **Do not use `noExternal` for SDK/Zod:** The packages/mcp/ tsup.config.ts documents this explicitly — SDK and Zod bundled causes duplicate Zod registration errors (w._parse errors). Keep them as external peerDependencies.
- **Never hardcode MODULAR9_BASE_URL or MODULAR9_API_KEY** in source — CLAUDE.md rule about no hardcoded model strings applies by analogy to all env-dependent config.
- **Do not use workspace:* protocol** for any workspace dep — existing packages use `'*'` per STATE.md decision from Phase 17.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| SHA-256 hashing for API keys | Custom hash | Node built-in `crypto.createHash('sha256')` | Already present in src/lib/crypto.ts imports |
| AES-256-GCM encryption | Custom cipher | `encryptApiKey()` in src/lib/crypto.ts | Already battle-tested, same pattern as LLM API key storage |
| MCP stdio transport | Custom stdin/stdout JSON-RPC | `StdioServerTransport` from SDK | Handles framing, buffering, disconnect detection |
| MCP HTTP transport | Custom HTTP server | `StreamableHTTPServerTransport` from SDK | Handles session IDs, SSE, stateless negotiation |
| Zod input validation in MCP tools | Manual type guards | `inputSchema` property on `server.registerTool()` | SDK validates automatically before handler is called |

**Key insight:** This phase is entirely about assembly, not invention. Every primitive needed (crypto, transport, DB, auth) already exists in the codebase. The MCP tools are the simplest possible fetch wrappers.

---

## API Route Inventory

What exists vs what must be created:

| Route | Method | Status | Notes |
|-------|--------|--------|-------|
| /api/plugins | GET | EXISTS [VERIFIED] | Returns flat plugin array — used for both list_plugins and list_packs |
| /api/executions | POST | EXISTS [VERIFIED] | Start execution — body: workflowId, source, payload |
| /api/executions/[runId] | GET | EXISTS [VERIFIED] | Status + nodeLogs |
| /api/workflows | GET | MISSING [VERIFIED] | Must create — list user's workflows |
| /api/workflows/[id] | GET | MISSING [VERIFIED] | Must create — get single workflow |
| /api/templates | GET | MISSING [VERIFIED] | Must create — list WorkflowTemplate objects from src/lib/templates/index.ts |
| /api/workflows (POST from template) | POST | NEEDS EXTENSION | POST /api/workflows already needs to be created; add template-load support via `templateId` body param |
| /api/api-keys | GET, POST, DELETE | MISSING | Must create for key management UI |

The `/api/plugins` route [VERIFIED: src/app/api/plugins/route.ts] returns the full plugin manifest array. The `list_packs` tool can group by pack client-side using data from `PLUGIN_PACKS` in `src/lib/plugins/packs.ts`, or the API route can return grouped data. Since the MCP server calls the HTTP route and cannot import from the Next.js app's lib, the grouping either happens in the route response or in the MCP tool by re-fetching packs info. Simplest: create a `?grouped=true` query param on /api/plugins, OR have the MCP tool call /api/plugins twice and reconstruct groups [ASSUMED — decision left to Claude's discretion per CONTEXT.md].

---

## Common Pitfalls

### Pitfall 1: Settings Page Route Path
**What goes wrong:** CONTEXT.md says `src/app/settings/api-keys/page.tsx` but the existing settings page lives at `src/app/(platform)/settings/page.tsx`. Using the wrong path creates a disconnected route.
**Why it happens:** The `(platform)` route group is a layout grouping convention, invisible in URL.
**How to avoid:** The new API keys page should be `src/app/(platform)/settings/api-keys/page.tsx` to stay inside the `(platform)` layout group and inherit its layout/auth.
**Warning signs:** Page renders without the platform shell (sidebar, nav) if placed outside the group.

### Pitfall 2: API Key Not Set — Unhelpful Errors
**What goes wrong:** MCP tool returns raw fetch error or undefined error when MODULAR9_API_KEY is missing.
**Why it happens:** `process.env.MODULAR9_API_KEY` is undefined, `fetch` Authorization header becomes `Bearer undefined`.
**How to avoid:** Check for missing API key at the top of every tool handler. Return actionable error: "MODULAR9_API_KEY is not set. Generate one at Settings > API Keys."

### Pitfall 3: SHA256 Key Generation — Key Must Be Generated Server-Side
**What goes wrong:** Generating key in browser, hashing in browser, sending hash to server. Plaintext key leaked in request body.
**Why it happens:** Copying UI pattern from encryptedCredentials where user pastes the key.
**How to avoid:** API key generation must happen fully server-side. POST /api/api-keys generates a cryptographically random key using `crypto.randomBytes(32).toString('hex')`, hashes it with SHA-256, stores the hash, and returns the plaintext key ONCE in the response. The client shows it to the user; the server never stores it.

### Pitfall 4: `npm run db:generate` Must Run After Schema Edit
**What goes wrong:** Schema is updated but migration file is not generated, so `db:migrate` has nothing to apply and the table doesn't exist in production.
**Why it happens:** Developer forgets the two-step workflow.
**How to avoid:** Plan must include a task that explicitly runs `npm run db:generate` after editing schema.ts, commits the generated SQL file, then runs `npm run db:migrate`.

### Pitfall 5: Zod v4 Record Type Change
**What goes wrong:** `z.record(z.string())` in Zod v4 sets the KEY type (not value type), breaking any tool schema that uses records to represent string-valued objects.
**Why it happens:** Breaking change from Zod v3 — project uses Zod v4.3.6 [VERIFIED]. STATE.md documents: "z.record(z.string(), z.unknown()) required in Zod v4".
**How to avoid:** Use `z.record(z.string(), z.unknown())` explicitly if any tool schema needs a record/object of unknown shape.

### Pitfall 6: The packages/mcp/ tsup entry exports server.ts
**What goes wrong:** Copying tsup.config.ts from packages/mcp/ directly includes `entry: ['src/index.ts', 'src/server.ts']` — packages/modular9-mcp/ does not need server.ts as a separate export.
**Why it happens:** Cargo-cult copy.
**How to avoid:** Only `entry: ['src/index.ts']` is needed. The server module is internal.

---

## Code Examples

Verified patterns from the codebase:

### SHA-256 API Key Hash (Node built-in)
```typescript
// Source: Node.js crypto module — same as src/lib/crypto.ts pattern
import { createHash, randomBytes } from 'node:crypto'

function generateApiKey(): { plaintext: string; hashed: string } {
  const plaintext = randomBytes(32).toString('hex') // 64-char hex string
  const hashed = createHash('sha256').update(plaintext).digest('hex')
  return { plaintext, hashed }
}
```

### Drizzle apiKeys Table Definition
```typescript
// Source: src/lib/db/schema.ts pattern (pgTable, uuid, text, timestamp)
export const apiKeys = pgTable(
  'api_keys',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    hashedKey: text('hashed_key').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    lastUsedAt: timestamp('last_used_at'),
  },
  (table) => ({
    hashedKeyIdx: index('api_keys_hashed_key_idx').on(table.hashedKey),
  })
)
```

### MCP server.ts Pattern (adapted for modular9-mcp)
```typescript
// Source: packages/mcp/src/server.ts — remove resources, rename
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join, dirname } from 'node:path'
import { registerAllTools } from './tools/index.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)
const pkg = JSON.parse(
  readFileSync(join(__dirname, '../package.json'), 'utf8')
) as { version: string }

export function createServer(): McpServer {
  const server = new McpServer({ name: 'modular9', version: pkg.version })
  ;(server as unknown as { setToolRequestHandlers(): void }).setToolRequestHandlers()
  registerAllTools(server)
  return server
}
```

### Slash Command .md Format (no frontmatter)
```markdown
# /modular9:list

List all Modular9 workflows for your account.

Steps:
1. Call the `modular9_list_workflows` MCP tool
2. Present the results as a markdown table with columns: **Name**, **ID**, **Updated**
3. If no workflows are found, suggest running `/modular9:templates` to browse templates

If the call fails with an auth error, say: "Your MODULAR9_API_KEY is not configured or invalid. Generate one at Settings > API Keys."
```

### /api/templates Route Pattern
```typescript
// Source: src/app/api/plugins/route.ts — same read-only pattern
import { NextResponse } from 'next/server'
import { WORKFLOW_TEMPLATES } from '@/lib/templates/index'

export const dynamic = 'force-dynamic'

export async function GET() {
  // Return lightweight summary — not full canvas data
  const templates = WORKFLOW_TEMPLATES.map(({ id, name, description, triggerType, pluginIds }) => ({
    id, name, description, triggerType, pluginIds,
  }))
  return NextResponse.json(templates)
}
```

Note: `WORKFLOW_TEMPLATES` is a large export from `src/lib/templates/index.ts` (~18KB file). The GET handler should strip the `canvas` field before returning — it's not useful over HTTP and wastes bandwidth. [VERIFIED: WorkflowTemplate interface has `canvas: { nodes, edges }` field]

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| SSEServerTransport | StreamableHTTPServerTransport | MCP spec 2025-03-26 | SSE is deprecated; HTTP transport is correct |
| workspace:* protocol | `'*'` for workspace deps | Phase 17 decision | npm doesn't support workspace: protocol |
| server.tool() | server.registerTool() | MCP SDK refactor | Both may work but registerTool is what packages/mcp/ uses |

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Settings page must be at `src/app/(platform)/settings/api-keys/page.tsx` not `src/app/settings/api-keys/page.tsx` | Architecture Patterns - Pitfall 1 | Page renders without platform layout if placed at wrong path |
| A2 | `${MODULAR9_API_KEY}` interpolation in .claude/settings.json env block may not be supported by Claude Code | Pattern 7 | User must hardcode key in settings.json or configure differently |
| A3 | list_packs MCP tool can reconstruct pack groupings by calling /api/plugins (flat) — no pack-specific API endpoint needed | API Route Inventory | Works correctly; pack metadata (PLUGIN_PACKS) is static and can be replicated in MCP tool |
| A4 | Index on api_keys.hashedKey improves lookup performance sufficiently | Code Examples | No stated performance requirement; index is low cost |

---

## Open Questions

1. **Settings page path: `src/app/(platform)/settings/api-keys/page.tsx` vs `src/app/settings/api-keys/page.tsx`**
   - What we know: Existing settings page is in `(platform)` route group
   - What's unclear: CONTEXT.md specifies `src/app/settings/api-keys/page.tsx` — may be intentional (standalone route outside platform layout) or a typo
   - Recommendation: Use `(platform)` group to keep consistent with existing settings page

2. **list_packs grouping: server-side vs MCP tool-side**
   - What we know: /api/plugins returns flat array; PLUGIN_PACKS lives in src/lib/plugins/packs.ts
   - What's unclear: Whether to add ?grouped=true to /api/plugins or replicate pack structure in MCP tool
   - Recommendation: Add `?grouped=true` to /api/plugins route — cleaner separation, MCP tool stays thin

3. **POST /api/workflows — create new vs load-from-template**
   - What we know: No /api/workflows route exists yet; modular9_load_template needs POST /api/workflows
   - What's unclear: Whether the POST route should handle both "create blank" and "create from template" or separate paths
   - Recommendation: Single POST /api/workflows with optional `templateId` body param; if templateId provided, clone that template's canvas

---

## Environment Availability

All external dependencies are already installed or are Node built-ins.

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| @modelcontextprotocol/sdk | MCP package | Not in root, in packages/mcp/ | ^1.29.0 | Install in new package |
| zod | MCP package + Next.js app | Both | ^4.3.6 | Already installed |
| Node.js crypto (built-in) | SHA-256 hashing | Always | Built-in | None needed |
| drizzle-orm | apiKeys table queries | In root package.json | ^0.45.1 | Already installed |
| drizzle-kit | Migration generation | In root package.json (devDep) | Latest | Already installed |

**Missing dependencies with no fallback:** None.

**Missing dependencies with fallback:** @modelcontextprotocol/sdk not in root package.json but will be installed in `packages/modular9-mcp/` as a package-local dependency — same pattern as packages/mcp/.

---

## Validation Architecture

No automated test infrastructure is prescribed by the phase. The CONTEXT.md mentions `scripts/test-mcp.mts` as a Claude's Discretion item. Given the phase creates an entirely new package and multiple API routes, the following manual validation steps are the minimum viable check.

### Phase Requirements → Test Map
| Req | Behavior | Test Type | Command | Notes |
|-----|----------|-----------|---------|-------|
| MCP package builds | `packages/modular9-mcp/` compiles | build smoke | `npm run build` in packages/modular9-mcp/ | |
| 8 tools register | All tools appear in tools/list | MCP protocol | `scripts/test-mcp.mts` if created | |
| API key CRUD | Create/list/revoke via /api/api-keys | manual HTTP | curl or test script | |
| Bearer auth works | API routes accept Bearer token | manual HTTP | curl with Authorization header | |
| Slash commands visible | Claude Code shows /modular9:* | manual | Open Claude Code, type /modular9 | |
| SKILL.md loads | Skill visible in Claude Code | manual | Check .claude/skills/modular9/ loaded | |

---

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | SHA-256 hashed API keys, constant-time comparison recommended |
| V3 Session Management | no | MCP uses stateless Bearer; NextAuth session unmodified |
| V4 Access Control | yes | IDOR protection — all DB queries scoped to userId resolved from key |
| V5 Input Validation | yes | Zod schemas on MCP tool inputs, Zod on /api/api-keys body |
| V6 Cryptography | yes | SHA-256 via Node crypto (no hand-rolling); key generation via randomBytes(32) |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Timing attack on key comparison | Information Disclosure | Use `crypto.timingSafeEqual()` when comparing hashed keys instead of `===` |
| IDOR via workflowId in MCP tool | Tampering | All API routes scope queries to `userId` resolved from Bearer token |
| Key shown after creation window | Info disclosure | Generate on POST, return once, never stored plaintext — same as encryptedCredentials pattern |
| API key brute-force | Elevation of Privilege | 64-hex randomBytes(32) = 256-bit entropy, effectively non-brute-forceable |

**Timing attack note:** The `resolveApiKeyUserId` utility should use `timingSafeEqual` when comparing the incoming hash against the stored hash. Node's `crypto.timingSafeEqual(a, b)` requires both buffers to be the same length. [CITED: Node.js docs — crypto.timingSafeEqual]. Comparing hex strings with `===` leaks timing info. [ASSUMED — no explicit security requirement stated, but this is standard practice for API key validation]

---

## Sources

### Primary (HIGH confidence)
- packages/mcp/src/index.ts, server.ts, transport/*.ts, tools/index.ts — reference implementation read directly
- packages/mcp/tsup.config.ts — tsup config pattern verified
- packages/mcp/package.json — dependency versions verified
- src/lib/db/schema.ts — table definition pattern, existing columns
- src/lib/auth.ts — NextAuth session pattern, getSessionUserId()
- src/lib/auth.config.ts — middleware config, authorized callback
- middleware.ts — existing matcher pattern (excludes /api)
- src/app/api/executions/route.ts — existing API route auth pattern
- src/app/api/plugins/route.ts — read-only route pattern, force-dynamic
- src/app/(platform)/settings/page.tsx — settings page UI pattern
- src/components/settings/api-key-form.tsx — settings UI component pattern
- src/actions/workflows.ts — existing workflow CRUD operations
- src/lib/templates/index.ts — WorkflowTemplate interface
- drizzle.config.ts — migration config
- drizzle/migrations/ — migration file format
- .claude/commands/logic/*.md — slash command format (NO frontmatter)
- .claude/settings.json — MCP server registration format

### Secondary (MEDIUM confidence)
- npm registry: @modelcontextprotocol/sdk@1.29.0, zod@4.3.6 — current versions confirmed

### Tertiary (LOW confidence)
- None

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all versions verified against npm registry and packages/mcp/
- Architecture: HIGH — based on direct codebase reading of reference implementations
- Pitfalls: HIGH — discovered from direct code inspection (no /api/workflows, (platform) route group, Zod v4 record issue documented in STATE.md)
- Security: MEDIUM — ASVS categories are standard; timing-safe comparison is best practice but not explicitly required

**Research date:** 2026-04-10
**Valid until:** 2026-05-10 (stable dependencies, 30 days)
