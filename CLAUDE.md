# CLAUDE.md — Modular9

## Tools

**Always use the jcodemunch MCP** for codebase indexing, symbol search, and navigation. If not installed, add it from: https://github.com/jgravelle/jcodemunch-mcp

## Project

Next.js 15 + Tailwind v4 (OKLCH dark theme) + shadcn/ui + React Flow + Zustand.

Plugin system: filesystem-based in `src/plugins/`, Zod-validated `plugin.json`, skill `.md` files.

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
