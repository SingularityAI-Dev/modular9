# CLAUDE.md — Modular9

## Workflow Rules

**ALWAYS commit and push immediately after completing any code change** (fix, feature, edit) — do not wait for the user to ask. Exception: user has said "don't commit yet", or the change is mid-implementation (partial work in progress).

## Tools

**Always use the jcodemunch MCP** for codebase indexing, symbol search, and
navigation.

## Project

Next.js 15 + Tailwind v4 (OKLCH dark theme) + shadcn/ui + React Flow + Zustand.

Plugin system: filesystem-based in `src/plugins/`, Zod-validated `plugin.json`,
skill `.md` files.

## Key Paths

- Canvas store: `src/lib/canvas/store.ts`
- Specialist node: `src/components/canvas/nodes/specialist-node.tsx`
- Plugin registry: `src/lib/plugins/registry.ts`
- Canvas shell: `src/components/canvas/canvas-shell.tsx`
- LLM gateway: `src/lib/llm/gateway.ts`
- Execution worker: `src/lib/execution/worker.ts`
- Plugin packs: `src/lib/plugins/packs.ts`
- Connector executor: `src/lib/execution/connector-executor.ts`
- Templates: `src/lib/templates/index.ts`

## Gotchas

- **Execution worker reads `defaultModel` raw from DB** — `agent-runner.ts` does a direct DB query, it does NOT call `getDefaultModel()` from `credentials.ts`. Any model migration/validation must also be applied inline in `agent-runner.ts`. When debugging model-not-found errors, always check both the node's `selectedModel` AND the raw DB value.
