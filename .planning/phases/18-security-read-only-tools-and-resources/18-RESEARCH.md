# Phase 18: Security, Read-Only Tools, and Resources - Research

**Researched:** 2026-04-05
**Domain:** @modelcontextprotocol/sdk v1.29.0 — path traversal security, tool/resource registration, lint rules extraction
**Confidence:** HIGH

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| SEC-01 | File path resolution uses realpath + trailing path separator check to prevent traversal attacks | Two-step guard: `path.resolve(cwd, untrusted)` + `fs.realpath()` then `startsWith(cwd + sep)` — blocks `../` and symlink attacks (CVE-2025-53109/53110 pattern) |
| SEC-02 | File operations reject paths outside the working directory with clear error message | Guard function returns `{ allowed: boolean, resolved: string }` — callers return `isError: true` content with message on denial |
| TOOL-01 | `logic_md_parse` accepts `{ file_path?, content? }` and returns `{ success, spec?, errors? }` | `@logic-md/core` `parse()` takes string content and returns discriminated union `ParseResult`; file reading uses the path guard when `file_path` provided |
| TOOL-02 | `logic_md_validate` accepts `{ file_path?, content? }` and returns `{ valid, errors?, warnings? }` | `@logic-md/core` `validate()` takes file content string and returns `ValidationResult`; same file/content dispatch pattern as TOOL-01 |
| TOOL-03 | `logic_md_lint` accepts `{ file_path?, content? }` and returns `{ issues[], summary }` | Requires copying `runAllRules()` (124 lines) + `LintIssue` type from CLI into MCP package — lint logic not in core |
| TOOL-07 | `logic_md_list_templates` returns `{ templates: { name, description, strategy }[] }` | Templates live in `packages/cli/templates/*.logic.md`; MCP package needs templates copied (same as CLI); reads from `config.templatesDir` |
| TOOL-09 | All read-only tools have `readOnlyHint: true` annotation | `registerTool()` `config.annotations.readOnlyHint: true` — verified in SDK v1.29.0 `ToolAnnotations` type |
| TOOL-10 | Tool execution errors return `isError: true` with descriptive text content (not JSON-RPC errors) | MCP spec: tool handlers return `{ isError: true, content: [{ type: 'text', text: msg }] }` — not `throw`; throwing produces JSON-RPC error, which MCP hosts handle differently |
| RES-01 | `logic-md://schema` resource returns the JSON Schema for LOGIC.md validation | `@logic-md/core` exports `getSchema()` returning `Record<string, unknown>`; serialize as JSON text in `registerResource()` |
| RES-02 | `logic-md://spec` resource returns LOGIC.md specification summary as markdown | Static markdown string hardcoded in resource handler or read from a bundled spec.md file; no core function available |
| TEST-01 | Each tool has integration test using InMemoryTransport (full MCP protocol round-trip) | `client.callTool({ name, arguments })` via connected client — same test harness from Phase 17 (server.test.mjs pattern) |
| TEST-02 | Resource endpoints tested via MCP protocol | `client.readResource({ uri })` — verified in SDK `Client` type; same InMemoryTransport harness |
</phase_requirements>

---

## Summary

Phase 18 fills in `src/tools/` and `src/resources/` in the already-built `packages/mcp/` scaffold. All stub registrations from Phase 17 get replaced with real implementations. The phase has three distinct workstreams: (1) a path security guard module consumed by the two file-accepting tools, (2) four tool implementations (parse, validate, lint, list_templates), and (3) two resource registrations (schema, spec).

The `content` vs `file_path` design decision from the roadmap planning materially simplifies Phase 18: only `logic_md_parse`, `logic_md_validate`, and `logic_md_lint` accept `file_path` at all. The `logic_md_list_templates` tool takes no input. Of the three file-path tools, only those that actually serve file content invoke the path guard — the guard is NOT needed when content is provided inline. The key insight is that the guard fires only in the `file_path` branch of the dispatch logic inside each tool handler.

The only external dependency introduced in Phase 18 is copying 124 lines from `packages/cli/src/rules/lint-rules.ts` into `packages/mcp/src/rules/lint-rules.ts`. The `LintIssue` type (8 lines from CLI `types.ts`) is inlined into a local `types.ts` in the MCP package. Everything else uses `@logic-md/core` directly. Template support for `list_templates` requires copying `packages/cli/templates/*.logic.md` into `packages/mcp/templates/` — this copy already exists in the `files` field of `package.json` so the templates directory is expected at publish time.

**Primary recommendation:** Implement the path guard module first (`src/security/path-guard.ts`), then implement all four tools in `src/tools/`, then both resources in `src/resources/`, then update `registerAllTools()`/`registerAllResources()` in the index files, and finish with integration tests that cover at least the happy path for each tool/resource. The test file from Phase 17 (`tests/server.test.mjs`) must be extended, not replaced — the four existing Phase 17 tests must continue to pass.

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| @modelcontextprotocol/sdk | 1.29.0 (already installed) | `registerTool()`, `registerResource()`, `ToolAnnotations` | Sole official MCP SDK; already wired in Phase 17 |
| @logic-md/core | workspace (`*`) | `parse()`, `validate()`, `getSchema()` | All business logic; bundled via noExternal |
| node:path | built-in | `path.resolve()`, `path.sep`, `path.dirname()` | Path guard — traversal normalization |
| node:fs/promises | built-in | `fs.realpath()`, `fs.readFile()` | Path guard symlink resolution; file reading |
| zod | ^4.3.6 (already in package.json) | Tool input schema construction | SDK v1.29.0 Zod v4 integration; already in deps |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| node:test + node:assert | built-in | Integration test runner | Existing test framework from Phase 17; no new dep |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Copying lint-rules.ts | Moving rules to @logic-md/core | Moving to core requires core rebuild + version bump — out of scope for v1.3 |
| Hardcoded spec markdown | Bundled spec.md file | Bundled file adds complexity; hardcoded markdown is sufficient for v1.3 |
| `fs/promises.realpath` | `fs.realpathSync` | Async realpath is slightly more complex but avoids blocking the event loop in HTTP mode |

**Installation:**
```bash
# No new npm packages required — all deps are already in packages/mcp/package.json
# Templates copy: handled manually or via prepack script in Phase 20
```

---

## Architecture Patterns

### Recommended Project Structure (Phase 18 additions)
```
packages/mcp/src/
├── security/
│   └── path-guard.ts         # guardPath(untrusted, cwd) — two-step realpath guard
├── tools/
│   ├── index.ts              # registerAllTools(server) — wires all 4 tools
│   ├── parse.ts              # registerParseTool(server)
│   ├── validate.ts           # registerValidateTool(server)
│   ├── lint.ts               # registerLintTool(server) — imports from ../rules/lint-rules.ts
│   └── list-templates.ts     # registerListTemplatesTool(server)
├── resources/
│   ├── index.ts              # registerAllResources(server) — wires both resources
│   ├── schema.ts             # registerSchemaResource(server)
│   └── spec.ts               # registerSpecResource(server)
├── rules/
│   └── lint-rules.ts         # Copied from packages/cli/src/rules/lint-rules.ts
└── types.ts                  # LintIssue (inlined from CLI types.ts)
tests/
└── server.test.mjs           # Extended with tool + resource tests (Phase 17 tests kept)
packages/mcp/templates/       # Copy of packages/cli/templates/*.logic.md
```

### Pattern 1: Path Guard Module
**What:** Two-step traversal guard. `path.resolve` normalizes `../` sequences. `fs.realpath` follows all symlinks to the real path. Both checks together prevent all known traversal vectors (including CVE-2025-53109/53110 patterns with symlinks).
**When to use:** In every tool handler branch where `file_path` is provided by the MCP caller.

```typescript
// src/security/path-guard.ts
import { resolve, sep } from 'node:path'
import { realpath } from 'node:fs/promises'

export interface GuardResult {
  allowed: boolean
  resolved: string
  reason?: string
}

/**
 * Verify that `untrustedPath` resolves within `cwd` after both normalization
 * and symlink resolution.
 *
 * Step 1: path.resolve() eliminates ../ sequences and normalizes the path.
 * Step 2: fs.realpath() follows all symlinks to their canonical targets.
 *
 * Both steps are required:
 * - resolve() alone cannot block symlinks that point outside cwd
 * - realpath() alone requires the file to exist (throws if not)
 *
 * The trailing-separator check (startsWith(cwd + sep)) prevents a cwd of
 * /app/foo from matching /app/foobar — without the sep, a prefix match would
 * allow /app/foobar/../../etc/passwd to slip through.
 */
export async function guardPath(
  untrustedPath: string,
  cwd: string = process.cwd(),
): Promise<GuardResult> {
  // Step 1: resolve relative paths and strip ../
  const normalized = resolve(cwd, untrustedPath)

  // Step 2: follow symlinks to canonical path
  let real: string
  try {
    real = await realpath(normalized)
  } catch {
    // File doesn't exist — still check the normalized path against cwd
    // (file may be created later; we block on intent, not existence)
    real = normalized
  }

  const cwdWithSep = cwd.endsWith(sep) ? cwd : cwd + sep
  const allowed = real === cwd || real.startsWith(cwdWithSep)

  return {
    allowed,
    resolved: real,
    reason: allowed ? undefined : `Path "${untrustedPath}" resolves outside working directory`,
  }
}
```

### Pattern 2: Tool Handler with file_path / content dispatch
**What:** Each tool that accepts both `file_path` and `content` uses a common dispatch pattern. `content` takes priority; `file_path` triggers the guard. If neither is provided, return an error.
**When to use:** parse, validate, lint tools.

```typescript
// Example: src/tools/parse.ts
import { z } from 'zod'
import { parse } from '@logic-md/core'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { readFile } from 'node:fs/promises'
import { guardPath } from '../security/path-guard.js'

export function registerParseTool(server: McpServer): void {
  server.registerTool(
    'logic_md_parse',
    {
      description: 'Parse a LOGIC.md file and return the structured specification',
      inputSchema: {
        content: z.string().optional().describe('Raw LOGIC.md file contents'),
        file_path: z.string().optional().describe('Path to LOGIC.md file (relative to working directory)'),
      },
      annotations: {
        readOnlyHint: true,
      },
    },
    async ({ content, file_path }) => {
      let source: string

      if (content !== undefined) {
        source = content
      } else if (file_path !== undefined) {
        const guard = await guardPath(file_path)
        if (!guard.allowed) {
          return {
            isError: true,
            content: [{ type: 'text' as const, text: guard.reason ?? 'Path not allowed' }],
          }
        }
        try {
          source = await readFile(guard.resolved, 'utf8')
        } catch (err) {
          return {
            isError: true,
            content: [{ type: 'text' as const, text: `Failed to read file: ${String(err)}` }],
          }
        }
      } else {
        return {
          isError: true,
          content: [{ type: 'text' as const, text: 'Either content or file_path is required' }],
        }
      }

      const result = parse(source)
      if (result.ok) {
        return {
          content: [{ type: 'text' as const, text: JSON.stringify({ success: true, spec: result.data }, null, 2) }],
        }
      } else {
        return {
          content: [{ type: 'text' as const, text: JSON.stringify({ success: false, errors: result.errors }, null, 2) }],
        }
      }
    }
  )
}
```

### Pattern 3: registerTool() with annotations (verified SDK v1.29.0 signature)
**What:** `registerTool(name, config, handler)` — config accepts `description`, `inputSchema` (Zod raw shape), `outputSchema`, and `annotations`.
**Source:** Directly verified in `node_modules/@modelcontextprotocol/sdk/dist/esm/server/mcp.d.ts`

```typescript
server.registerTool(
  'tool_name',
  {
    description: 'Human-readable description shown in tools/list',
    inputSchema: {
      // Zod raw shape — individual fields, not z.object(...)
      field_name: z.string().optional().describe('field description'),
    },
    annotations: {
      readOnlyHint: true,       // true = does not modify external state
      destructiveHint: false,   // false = non-destructive (optional, defaults omitted = unknown)
    },
  },
  async (args) => {
    // args is typed from inputSchema
    return {
      content: [{ type: 'text' as const, text: 'result' }],
    }
    // OR for errors:
    // return { isError: true, content: [{ type: 'text' as const, text: 'error msg' }] }
  }
)
```

**Critical:** `inputSchema` takes a **Zod raw shape object** (`{ field: z.string() }`), NOT a wrapped `z.object({ field: z.string() })`. The SDK wraps it internally.

### Pattern 4: registerResource() for static resources
**What:** Static resources use a URI string (not a ResourceTemplate). `registerResource()` with a static URI.
**Source:** Verified in `node_modules/@modelcontextprotocol/sdk/dist/esm/server/mcp.d.ts`

```typescript
// src/resources/schema.ts
import { getSchema } from '@logic-md/core'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'

export function registerSchemaResource(server: McpServer): void {
  const schemaText = JSON.stringify(getSchema(), null, 2)

  server.registerResource(
    'logic-md-schema',                         // name (internal identifier)
    'logic-md://schema',                       // URI (string = static resource)
    {
      mimeType: 'application/json',
      description: 'JSON Schema for LOGIC.md frontmatter validation',
    },
    async () => ({
      contents: [{
        uri: 'logic-md://schema',
        mimeType: 'application/json',
        text: schemaText,
      }],
    })
  )
}
```

**Note:** Compute `schemaText` at registration time (module load), not per-request — `getSchema()` reads from disk and caches, so calling it once at startup is correct.

### Pattern 5: lint tool with copied rules
**What:** The lint tool requires `runAllRules()` from CLI which is NOT in `@logic-md/core`. Copy the 124-line file.

```typescript
// src/rules/lint-rules.ts  — COPIED from packages/cli/src/rules/lint-rules.ts
// Only change: import LintIssue from local types.ts instead of '../types.js'
import type { LogicSpec } from '@logic-md/core'
import type { LintIssue } from '../types.js'
// ... (rest of file identical)
```

```typescript
// src/types.ts — inlined from packages/cli/src/types.ts
export interface LintIssue {
  rule: string
  message: string
  file: string
  line?: number
  column?: number
  severity: 'warning' | 'info'
}
```

The lint tool also calls `parse()` first (since `runAllRules()` takes a `LogicSpec`, not a string), and must handle parse failures as tool errors:

```typescript
// Tool handler for logic_md_lint
const parseResult = parse(source)
if (!parseResult.ok) {
  return {
    isError: true,
    content: [{ type: 'text' as const, text: `Parse failed: ${parseResult.errors.map(e => e.message).join('; ')}` }],
  }
}
const issues = runAllRules(parseResult.data, file_path ?? '<inline>')
return {
  content: [{ type: 'text' as const, text: JSON.stringify({ issues, summary: { total: issues.length, warnings: issues.filter(i => i.severity === 'warning').length, infos: issues.filter(i => i.severity === 'info').length } }, null, 2) }],
}
```

### Pattern 6: list_templates tool
**What:** No file_path input needed — reads from `config.templatesDir`. Returns `{ templates: { name, description, strategy }[] }`. Must extract description and strategy from each template's YAML frontmatter.

```typescript
// src/tools/list-templates.ts
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse as parseYaml } from 'yaml'   // yaml is NOT in mcp deps yet — use gray-matter or parse manually
import { config } from '../config.js'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
```

**Important:** The MCP package's dependencies currently do NOT include `yaml` or `gray-matter`. The CLI uses `yaml` from commander's peer dependencies. Two options:
1. Add `gray-matter` (already in CLI deps as explicit dep) — parses frontmatter correctly
2. Minimal frontmatter extraction: regex or split on `---` + YAML.parse using `node:util`

**Recommendation:** Add `gray-matter` as a runtime dependency in `packages/mcp/package.json`. It's already a monorepo dep, was explicitly declared in CLI for CJS interop, and correctly handles frontmatter edge cases. This is the simplest path and avoids a fragile regex.

Alternatively: use `@logic-md/core`'s `parse()` function — it already parses frontmatter and returns `LogicSpec` including the `description` and `reasoning.strategy` fields. Zero new deps required.

**Best choice:** Use `@logic-md/core`'s `parse()` — zero new deps:

```typescript
import { parse } from '@logic-md/core'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { config } from '../config.js'

// In tool handler (no inputSchema needed — zero args):
const files = readdirSync(config.templatesDir).filter(f => f.endsWith('.logic.md'))
const templates = files.map(f => {
  const content = readFileSync(join(config.templatesDir, f), 'utf8')
  const result = parse(content)
  const name = f.replace('.logic.md', '')
  if (!result.ok) return { name, description: '', strategy: 'unknown' }
  return {
    name,
    description: result.data.description ?? '',
    strategy: result.data.reasoning?.strategy ?? 'unknown',
  }
})
```

### Pattern 7: Integration test extension
**What:** Phase 17 test file (`tests/server.test.mjs`) has 4 tests. Phase 18 adds `client.callTool()` and `client.readResource()` tests. The existing Phase 17 assertions MUST be updated to reflect that tools/resources arrays are no longer empty.

```typescript
// Extended tests — additions to tests/server.test.mjs
it('tools/list returns 4 tools', async () => {
  const client = await createTestClient()
  const result = await client.listTools()
  assert.strictEqual(result.tools.length, 4, 'should have 4 tools registered')
  const names = result.tools.map(t => t.name)
  assert.ok(names.includes('logic_md_parse'))
  assert.ok(names.includes('logic_md_validate'))
  assert.ok(names.includes('logic_md_lint'))
  assert.ok(names.includes('logic_md_list_templates'))
})

it('logic_md_parse returns success for valid content', async () => {
  const client = await createTestClient()
  const result = await client.callTool({
    name: 'logic_md_parse',
    arguments: { content: `---\nname: test\nstrategy: cot\n---\n# test\n` },
  })
  assert.ok(!result.isError, 'should not be error')
  const text = result.content[0].text
  const parsed = JSON.parse(text)
  assert.strictEqual(parsed.success, true)
})

it('logic-md://schema resource returns JSON', async () => {
  const client = await createTestClient()
  const result = await client.readResource({ uri: 'logic-md://schema' })
  assert.ok(result.contents.length > 0)
  const schema = JSON.parse(result.contents[0].text)
  assert.ok(typeof schema === 'object')
})
```

**Note on Phase 17 test regression:** The existing test `assert.strictEqual(result.tools.length, 0, ...)` will fail once tools are registered. That assertion must change to `assert.strictEqual(result.tools.length, 4, ...)` (or be deleted in favor of the new comprehensive test).

### Anti-Patterns to Avoid
- **`path.resolve()` alone as path guard:** Does not follow symlinks — bypassable via symlink outside cwd pointing into `../`. Both steps (resolve + realpath) are required.
- **Throwing errors from tool handlers:** `throw new Error(...)` in a `registerTool` callback produces a JSON-RPC `error` response at the protocol level, not a `CallToolResult` with `isError: true`. MCP hosts treat these differently — JSON-RPC errors are infrastructure failures, `isError: true` is a tool execution failure. Always return `{ isError: true, content: [...] }`.
- **`z.object(...)` in inputSchema:** The `inputSchema` field of `registerTool` config takes a Zod raw shape, not a `z.object(...)`. Wrapping it causes double-wrapping and TypeScript type errors.
- **Calling `getSchema()` per-request:** `getSchema()` reads from disk; call it once at module load time and cache the result.
- **Templates directory not populated:** `list_templates` uses `config.templatesDir` which defaults to `dist/../templates`. The `templates/` directory must exist in `packages/mcp/` and contain the `.logic.md` files, or the tool will return an empty list. The `files` field in `package.json` already includes `"templates"`. Templates must be copied from CLI before build.
- **Forgetting `as const` type assertion on `type` field in content:** `{ type: 'text', ... }` without `as const` widens `type` to `string`, causing a TypeScript error since the SDK expects `type: 'text'` (literal). Always write `type: 'text' as const`.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| YAML frontmatter parsing for templates | Custom regex/split | `@logic-md/core` `parse()` | Core already handles frontmatter correctly; regex breaks on multi-line values |
| Lint rules | New lint implementation | Copy `runAllRules()` from CLI | 124-line proven implementation; Phase 18 decision locked |
| JSON Schema for validation | Manual schema authoring | `@logic-md/core` `getSchema()` | Schema is auto-generated from the validator; live on disk in core |
| Path traversal guard | `startsWith` string check alone | `resolve()` + `realpath()` | String-only normalization is bypassable via symlinks (confirmed CVE pattern) |
| Tool error formatting | Custom error serialization | `{ isError: true, content: [{ type: 'text', text: msg }] }` | MCP protocol spec requires this exact shape for tool errors |

**Key insight:** Every piece of business logic Phase 18 needs already exists in `@logic-md/core` or in the CLI package. Phase 18 is entirely about wiring, security, and MCP protocol conformance — not building new logic.

---

## Common Pitfalls

### Pitfall 1: Phase 17 test assertions become stale
**What goes wrong:** The test `assert.strictEqual(result.tools.length, 0)` passes in Phase 17 but immediately fails when Phase 18 registers tools.
**Why it happens:** Phase 17 hardcoded "zero tools" as the expected state.
**How to avoid:** Update the assertion to `result.tools.length === 4` in the same commit that registers tools. Or restructure to check for specific tool names instead of exact count.
**Warning signs:** `AssertionError` on `tools.length` immediately after registering the first tool.

### Pitfall 2: `realpath()` throws for non-existent files
**What goes wrong:** The guard throws an unhandled exception when `file_path` points to a non-existent file, crashing the tool call instead of returning a clean error.
**Why it happens:** `fs.realpath()` rejects with `ENOENT` if the file doesn't exist. The guard logic must handle this case.
**How to avoid:** Wrap `realpath()` in try/catch; fall back to the `path.resolve()` result when the file doesn't exist. The guard still applies the `startsWith(cwd + sep)` check on the normalized path. If the file doesn't exist but the path is safe, let the subsequent `readFile()` produce a clean ENOENT error with `isError: true`.
**Warning signs:** Unhandled promise rejections in tests using non-existent file paths.

### Pitfall 3: Templates directory absent at test time
**What goes wrong:** `logic_md_list_templates` returns empty array or throws `ENOENT` during integration tests because `config.templatesDir` defaults to `dist/../templates` which doesn't exist in the test environment.
**Why it happens:** Tests run against `dist/` output (the test file imports from `../dist/server.js`). The `templates/` directory must exist relative to `dist/`.
**How to avoid:** Copy `packages/cli/templates/` to `packages/mcp/templates/` before running tests. Add a `pretest` script or include this in the `build` step. Alternatively, set `LOGIC_MD_TEMPLATES_DIR` in the test to point to the CLI templates directory.
**Warning signs:** `logic_md_list_templates` test returns 0 templates when 12 are expected.

### Pitfall 4: `type: 'text'` TypeScript widening
**What goes wrong:** TypeScript error: `Type 'string' is not assignable to type '"text" | "image" | "resource"'` when building tool responses.
**Why it happens:** `{ type: 'text', text: msg }` — TypeScript infers `type` as `string`, not the literal `'text'`.
**How to avoid:** Use `type: 'text' as const` in all content items, or define a helper: `const textContent = (text: string) => ({ type: 'text' as const, text })`.
**Warning signs:** TypeScript compile error involving `content` array item types.

### Pitfall 5: inputSchema uses z.object() instead of raw shape
**What goes wrong:** TypeScript error or runtime Zod validation failure: "Expected object, received ZodObject".
**Why it happens:** `registerTool` `inputSchema` expects a Zod **raw shape** (`{ field: z.string() }`), not a wrapped `z.object({ field: z.string() })`. The SDK calls `z.object(inputSchema)` internally.
**How to avoid:** Always pass the raw key-value shape to `inputSchema`. Never call `z.object(...)` yourself when constructing the schema.
**Warning signs:** TypeScript parameter type errors on `registerTool` config object; runtime `z.object.shape` access errors.

### Pitfall 6: Missing `as const` on string content type in test assertions
**What goes wrong:** Test calls `result.content[0].text` but `content[0]` is typed as `TextContent | ImageContent | EmbeddedResource` — TypeScript requires a type guard before accessing `.text`.
**Why it happens:** The MCP `CallToolResult.content` array has a union type for different content kinds.
**How to avoid:** In tests, access `(result.content[0] as { type: 'text', text: string }).text` or check `result.content[0].type === 'text'` first.

---

## Code Examples

Verified patterns from direct codebase inspection:

### Guard path (complete two-step guard)
```typescript
// src/security/path-guard.ts
import { resolve, sep } from 'node:path'
import { realpath } from 'node:fs/promises'

export async function guardPath(untrustedPath: string, cwd = process.cwd()) {
  const normalized = resolve(cwd, untrustedPath)
  let real = normalized
  try {
    real = await realpath(normalized)
  } catch {
    // non-existent: use normalized path for the boundary check
  }
  const cwdBoundary = cwd.endsWith(sep) ? cwd : cwd + sep
  const allowed = real === cwd || real.startsWith(cwdBoundary)
  return { allowed, resolved: real, reason: allowed ? undefined : `Path outside working directory` }
}
```

### Tool error return (TOOL-10 pattern)
```typescript
// CORRECT — returns isError: true with text content
return {
  isError: true,
  content: [{ type: 'text' as const, text: `Error: ${message}` }],
}

// WRONG — throws → becomes JSON-RPC error, not a tool result
throw new Error(message)
```

### registerResource() static URI (verified SDK v1.29.0)
```typescript
// Source: node_modules/@modelcontextprotocol/sdk/dist/esm/server/mcp.d.ts
// Signature: registerResource(name, uriOrTemplate: string, config: ResourceMetadata, readCallback)
server.registerResource(
  'logic-md-schema',           // name
  'logic-md://schema',         // static URI string
  { mimeType: 'application/json', description: '...' },  // ResourceMetadata
  async () => ({               // ReadResourceCallback
    contents: [{
      uri: 'logic-md://schema',
      mimeType: 'application/json',
      text: schemaJson,
    }],
  })
)
```

### client.callTool() in tests
```typescript
// Source: SDK Client type — callTool returns CallToolResult
const result = await client.callTool({
  name: 'logic_md_parse',
  arguments: { content: '---\nname: test\n---\n# test\n' },
})
assert.ok(!result.isError)
const text = (result.content[0] as { type: 'text'; text: string }).text
const parsed = JSON.parse(text)
```

### client.readResource() in tests
```typescript
// Source: SDK Client type — readResource returns ReadResourceResult
const result = await client.readResource({ uri: 'logic-md://schema' })
assert.ok(result.contents.length > 0)
const schema = JSON.parse((result.contents[0] as { text: string }).text)
assert.ok(typeof schema === 'object')
```

### Lint tool calling parse first (LintIssue requires LogicSpec not string)
```typescript
// runAllRules(spec: LogicSpec, file: string): LintIssue[]
// So lint tool must call parse() first:
const parseResult = parse(source)
if (!parseResult.ok) {
  return { isError: true, content: [{ type: 'text' as const, text: `Parse failed` }] }
}
const issues = runAllRules(parseResult.data, file_path ?? '<inline>')
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `server.tool()` / `server.resource()` | `server.registerTool()` / `server.registerResource()` | SDK v1.29.0 | Phase 17 already uses new API; Phase 18 continues |
| Accept file_path for all tools | `content` string as primary input | v1.3 roadmap decision | Eliminates path traversal from 5 of 7 tools; only 3 tools need the guard |
| Lint rules in @logic-md/core | Copy from CLI (124 lines) | v1.3 planning decision | Moving to core = out of scope; copy is the chosen approach |

**Deprecated/outdated:**
- `server.tool()` / `server.resource()`: Deprecated in SDK v1.29.0 — already avoided in Phase 17, continue avoiding

---

## Open Questions

1. **Templates copy mechanism for tests**
   - What we know: `config.templatesDir` defaults to `dist/../templates`; templates directory doesn't exist in `packages/mcp/` yet; tests import from `dist/`
   - What's unclear: Whether to add a `pretest` npm script that copies templates, or to set `LOGIC_MD_TEMPLATES_DIR` in test setup to point at CLI templates
   - Recommendation: Add a `cp -r ../cli/templates ./templates` step as part of the `build` script or as a standalone `prebuild`. This is simpler than env var tricks and works the same in CI. Alternatively, test can just `process.env.LOGIC_MD_TEMPLATES_DIR = '../cli/templates'` before importing createServer.

2. **`logic-md://spec` resource content**
   - What we know: RES-02 requires a "LOGIC.md specification summary as markdown"; no such file exists in the codebase; `@logic-md/core` has no spec export
   - What's unclear: How comprehensive the spec summary should be (brief reference vs full spec)
   - Recommendation: Write a concise (~30-50 line) hardcoded markdown string in `src/resources/spec.ts` covering: what LOGIC.md is, frontmatter structure, key fields (name, strategy, steps, quality gates, imports). This is sufficient for MCP hosts to understand the format.

3. **`logic_md_validate` response shape**
   - What we know: TOOL-02 specifies `{ valid, errors?, warnings? }` but `ValidationResult` from core has `{ ok, data? | errors? }` with `errors: ValidationError[]` (no warnings field)
   - What's unclear: What goes in `warnings` — core has no warning concept
   - Recommendation: Map `result.ok = true` → `{ valid: true }`, `result.ok = false` → `{ valid: false, errors: result.errors }`. Omit `warnings` field entirely (it's optional per the requirement). If the parse step has non-fatal messages in the future, they can be added to `warnings`.

---

## Sources

### Primary (HIGH confidence)
- Direct inspection of `/Users/rainierpotgieter/development/modular9/node_modules/@modelcontextprotocol/sdk/dist/esm/server/mcp.d.ts` — confirmed `registerTool`, `registerResource` exact signatures, `ToolAnnotations.readOnlyHint`, `inputSchema` is raw Zod shape
- Direct inspection of `/Users/rainierpotgieter/development/modular9/packages/logic-md-core/dist/index.d.ts` — confirmed exports: `parse`, `validate`, `getSchema`, `createValidator`
- Direct inspection of `/Users/rainierpotgieter/development/modular9/packages/logic-md-core/dist/parser.d.ts` — confirmed `parse(input: string): ParseResult` signature
- Direct inspection of `/Users/rainierpotgieter/development/modular9/packages/logic-md-core/dist/validator.d.ts` — confirmed `validate(fileContent: string): ValidationResult` signature
- Direct inspection of `/Users/rainierpotgieter/development/modular9/packages/logic-md-core/dist/schema.d.ts` — confirmed `getSchema(): Record<string, unknown>` and `createValidator()` signatures
- Direct inspection of `/Users/rainierpotgieter/development/modular9/packages/logic-md-core/dist/types.d.ts` — confirmed `ValidationResult`, `ValidationError`, `ValidationSuccess`, `ValidationFailure`, `LogicSpec` types
- Direct inspection of `/Users/rainierpotgieter/development/modular9/packages/cli/src/rules/lint-rules.ts` — confirmed 124 lines, 4 exports (`checkMissingDescriptions`, `checkUnreachableSteps`, `checkUnusedImports`, `runAllRules`), `runAllRules(spec: LogicSpec, file: string): LintIssue[]`
- Direct inspection of `/Users/rainierpotgieter/development/modular9/packages/cli/src/types.ts` — confirmed `LintIssue` interface (8 fields)
- Direct inspection of `/Users/rainierpotgieter/development/modular9/packages/cli/src/commands/init.ts` — confirmed templates listing via `readdirSync + .logic.md filter`; `parse()` is usable for frontmatter extraction
- Direct inspection of `/Users/rainierpotgieter/development/modular9/packages/mcp/src/server.ts` — confirmed Phase 17 scaffold: `registerAllTools(server)` and `registerAllResources(server)` already called; stubs exist
- Direct inspection of `/Users/rainierpotgieter/development/modular9/packages/mcp/package.json` — confirmed `test` script: `node --test tests/server.test.mjs`; `gray-matter` not in deps
- Direct inspection of `/Users/rainierpotgieter/development/modular9/packages/mcp/tests/server.test.mjs` — confirmed 4 existing tests; `result.tools.length === 0` assertion will need updating
- `.planning/STATE.md` decisions block — confirmed: two-step path security locked; content-string approach for 5/7 tools locked; lint copy strategy locked

### Secondary (MEDIUM confidence)
- MCP specification — `isError: true` tool error format vs JSON-RPC errors distinction (protocol behavior, verified against SDK type definitions)
- CVE-2025-53109/53110 pattern — symlink traversal bypassing `path.resolve()` only; mitigated by `fs.realpath()` step

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all library versions directly verified in installed node_modules; no new dependencies added
- Architecture: HIGH — all code patterns derived from direct SDK type inspection, CLI precedent, and Phase 17 scaffold
- Security guard: HIGH — two-step approach locked in STATE.md decisions; implementation pattern follows known CVE mitigations
- Pitfalls: HIGH — sourced from SDK types, TypeScript behavior, and direct codebase inspection

**Research date:** 2026-04-05
**Valid until:** 2026-07-05 (SDK minor versions move fast; re-verify if SDK bumps past v1.30.0)
