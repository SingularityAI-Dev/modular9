# Stack Research

**Domain:** Agentic Visual Scripting SaaS Platform
**Researched:** 2026-02-24
**Confidence:** HIGH (all versions verified via npm registry; rationale verified via official docs and multi-source web research)

---

## Recommended Stack

### Core Technologies

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| Next.js | 16.1.6 | Full-stack React framework | The only framework with both RSC for server-rendered plugin browsing/auth pages AND client interactivity needed for the canvas. App Router + Turbopack (now default bundler in v16) eliminates Webpack config overhead. Self-host via Docker is trivial with `output: 'standalone'`. |
| React | 19.x (bundled with Next.js 16) | UI rendering | Required for React Flow v12 and Vercel AI SDK's streaming hooks. RSC enables zero-JS plugin sidebar with client islands for interactive canvas. |
| TypeScript | 5.x | Type safety | Non-negotiable for a platform where agent schemas, plugin manifests, and LLM call signatures must be validated end-to-end. Zod schemas co-locate with types. |
| @xyflow/react | 12.10.1 | Visual canvas (node-based UI) | The standard choice for node-based UIs in React — used by n8n itself and dozens of SaaS flow editors. v12 adds full SSR support, dark mode, and EdgeToolbar. Custom nodes render arbitrary React so each "specialist node" becomes a self-contained React component with Plugin/Skill/Model tabs, IN/OUT ports, and look-ahead ports. |
| ai (Vercel AI SDK) | 6.0.97 | Multi-provider LLM unification, agent execution, streaming | v6 (released Dec 2025) is the standard TypeScript LLM interface. One API for OpenAI, Anthropic, Google, OpenRouter, HuggingFace, NVIDIA. Supports: agentic loops, MCP tool calls, streaming SSE, typed messages, subagents. BYOK is native — user supplies keys, SDK routes to provider. Eliminates 6 separate provider SDKs. |
| @ai-sdk/openai | 3.0.31 | OpenAI direct-connection provider | Required when bypassing Vercel AI Gateway for user BYOK keys — routes directly using user's OpenAI API key. |
| @ai-sdk/anthropic | 3.0.46 | Anthropic direct-connection provider | Same pattern as above for Claude models. |
| @ai-sdk/google | 3.0.30 | Google Gemini direct-connection provider | Same pattern for Gemini family. |
| @ai-sdk/openai-compatible | 2.0.30 | OpenRouter, HuggingFace, NVIDIA adapter | OpenRouter, HuggingFace Inference, and NVIDIA NIM all expose OpenAI-compatible APIs. This single adapter covers all three without separate packages. |
| @modelcontextprotocol/sdk | 1.27.0 | MCP server + client for node tool connections | Official Anthropic SDK for MCP. Enables each plugin node to declare tool connections (`.mcp.json`) that are wired at runtime. v2 stable expected Q1 2026; ship on v1.x now, it receives security patches. |
| Zod | 4.3.6 | Schema validation for plugin manifests, API inputs, LLM structured outputs | v4 released mid-2025 with 14x faster string parsing and native JSON Schema export (critical for LLM structured output validation). Used for validating `plugin.json`, skill schemas, and tRPC input/output. |

### API and State Layer

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| tRPC | 11.10.0 | Type-safe API layer between Next.js frontend and backend | v11 supports RSC natively, TanStack Query integration for client-side mutations, and `createCaller` for server-side calls without HTTP. Eliminates the gap between frontend and backend types without code generation. Perfect for SaaS with complex workflow CRUD. |
| @tanstack/react-query | 5.90.21 | Client-side data fetching and cache (used by tRPC client) | Required by tRPC v11 client. Handles workflow save/load, plugin library fetching, execution status polling. Pairs with tRPC to give optimistic updates and background refetch. |
| Zustand | 5.0.11 | Canvas state (nodes, edges, execution state, look-ahead state) | The standard for complex client-side state in 2025–2026 SaaS — simpler than Redux, performant enough for 100+ node canvases. Slice pattern lets canvas state, execution state, and settings state stay isolated. React Flow's `useReactFlow` hooks integrate cleanly with a Zustand store. |

### Database

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| PostgreSQL | 16.x (Docker image) | Primary database: users, workflows, execution logs, plugin registry | Production standard for SaaS. Supports JSONB for workflow graphs and plugin configs without schema gymnastics. Self-host via official Docker image; Neon/Supabase for hosted. |
| Drizzle ORM | 0.45.1 | Database access layer | Chosen over Prisma because: (1) tiny bundle (~7.4KB vs Prisma's query engine), (2) SQL-first TypeScript API matches the complex JSONB queries needed for workflow graphs, (3) Serverless-safe (no Rust binary), (4) Drizzle Kit for migrations. Prisma 7 closed the performance gap but Drizzle's code-first model is cleaner for this domain. |
| drizzle-kit | 0.31.9 | Schema migration tooling | CLI for generating and applying Drizzle migrations. Required companion to drizzle-orm. |

### Queue and Background Execution

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| BullMQ | 5.70.1 | Workflow execution job queue | Chosen over Inngest because: (1) self-host is a hard requirement — Inngest's managed service doesn't map cleanly to Docker Compose, (2) BullMQ runs on Redis and is fully self-contained, (3) supports job priority, concurrency control, retries, and progress events needed for multi-node workflow execution. Each workflow execution = one BullMQ job; each node = a step within that job. |
| ioredis | 5.9.3 | Redis client for BullMQ and session caching | BullMQ's recommended Redis client. Also used for execution state caching and rate-limiting LLM calls per user. |
| Redis | 7.x (Docker image) | Queue broker + execution state cache | Required by BullMQ. Also caches look-ahead AI results between nodes to avoid redundant LLM calls during execution. Valkey is drop-in compatible for self-hosters who want pure open-source (BSD license). |

### Authentication

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| better-auth | 1.4.19 | User authentication and session management | Chosen over Clerk because: (1) **self-host is a hard requirement** — Clerk is a managed SaaS and cannot run inside Docker Compose, (2) better-auth is MIT-licensed, stores all data in your own PostgreSQL, and has no per-MAU pricing, (3) supports OAuth (Google, GitHub), email/password, MFA, and RBAC out of the box. Growing rapidly: 20K+ GitHub stars, 298K weekly npm downloads as of 2025. Next.js App Router integration is first-class. |

### Infrastructure and Deployment

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| Docker + Docker Compose | 27.x / 2.x | Container orchestration for self-host | The project requires Docker self-host from day one. `docker compose up` starts Next.js app, PostgreSQL, Redis, and worker processes as a single unit. Next.js `output: 'standalone'` produces a minimal Docker image. |
| Traefik | 3.x | Reverse proxy + HTTPS termination for self-host | Standard for self-hosted SaaS (used by n8n, Infisical, Supabase). Automatic Let's Encrypt certificates, Docker label-based routing. Zero nginx config. |

### Supporting Libraries

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| shadcn/ui | Latest (CLI-based, no version lock) | UI component primitives (Tailwind + Radix) | All UI components: dialogs, sidebars, dropdowns, tabs, JSON editor panels. Updated for Tailwind v4 and React 19 as of 2025. Do NOT install as a package — use the CLI. |
| Tailwind CSS | 4.2.1 | Utility-first CSS | v4 is the current standard. CSS-first config (no `tailwind.config.js`). Required for shadcn/ui components. Works with React Flow node styling. |
| tw-animate-css | Latest | CSS animations for shadcn/ui | Replaces `tailwindcss-animate` (deprecated in shadcn/ui March 2025). |
| @upstash/redis | 1.36.2 | Optional: serverless Redis for hosted tier | If the hosted SaaS tier uses Vercel Edge functions instead of dedicated workers, Upstash provides serverless Redis compatible with BullMQ via HTTP. Use for hosted path only — self-host uses standard Redis. |
| Sentry | Latest | Error tracking and performance monitoring | Production observability standard. Next.js SDK auto-instruments API routes and RSC errors. Critical for catching LLM execution failures in production. |
| react-hook-form | Latest | Form management for settings panels | Works with Zod resolvers for BYOK API key forms, workflow configuration panels, and plugin JSON editors. |
| CodeMirror / Monaco Editor | Latest | JSON editor component inside nodes | Each node has a JSON editor for plugin/skill config. CodeMirror is lighter (preferred); Monaco is more VS Code-like if rich editing matters. Decide at build time. |

### Development Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| Bun | Package manager + test runner | Significantly faster than npm/pnpm for installs and script execution. Compatible with all packages listed. Use as `bun install`, `bun run`, `bun test`. |
| ESLint + Prettier | Code quality | Next.js ships with ESLint config; add Prettier with `eslint-config-prettier`. |
| Husky + lint-staged | Pre-commit hooks | Enforce lint and type-check before commits. |
| docker-compose.yml (dev) | Local development environment | Runs Postgres + Redis locally; app runs with `bun dev` via hot reload. |

---

## Installation

```bash
# 1. Bootstrap Next.js 16 project
bunx create-next-app@latest vulpin-modular --typescript --tailwind --eslint --app

# 2. Core dependencies
bun add @xyflow/react ai @ai-sdk/openai @ai-sdk/anthropic @ai-sdk/google @ai-sdk/openai-compatible
bun add @modelcontextprotocol/sdk
bun add @trpc/server @trpc/client @tanstack/react-query
bun add zustand
bun add zod

# 3. Database
bun add drizzle-orm pg
bun add -D drizzle-kit @types/pg

# 4. Queue and execution
bun add bullmq ioredis

# 5. Auth
bun add better-auth

# 6. UI components (shadcn CLI — NOT a package install)
bunx shadcn@latest init
bunx shadcn@latest add button dialog sidebar tabs

# 7. Tailwind animation
bun add tw-animate-css

# 8. Dev / observability
bun add @sentry/nextjs react-hook-form @hookform/resolvers
```

---

## Alternatives Considered

| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|-------------------------|
| @xyflow/react (React Flow) | Rete.js | Rete.js is better for visual programming with code generation output. React Flow is better for workflow UIs with custom node rendering — which is exactly what we need (plugin tabs, ports, etc.). |
| Vercel AI SDK v6 | Mastra | Mastra (1.3.3) is a higher-level agent framework with workflows, memory, and evals built in. Use Mastra if you want to outsource execution orchestration. We recommend raw AI SDK because our execution engine IS the platform — we need direct control over how agents invoke tools and pass state between nodes. |
| BullMQ + Redis | Inngest | Inngest is managed-SaaS-only at production scale. BullMQ is self-hostable and works inside Docker Compose. Choose Inngest if self-host is dropped as a requirement. |
| Drizzle ORM | Prisma | Prisma 7 is now pure TypeScript (Rust engine gone), closing the bundle size gap. Choose Prisma if your team is unfamiliar with SQL-like APIs or needs the Prisma Studio GUI for DB exploration. |
| better-auth | Clerk | Clerk is superior DX for hosted-only SaaS. Choose Clerk if the self-host requirement is dropped — you'll have auth done in an afternoon. |
| Next.js 16 (full-stack) | Separate frontend + backend | A separate React SPA + Express/Fastify backend adds deployment complexity, two Dockerfiles, CORS headers, and eliminates tRPC's type sharing. The canvas and execution engine are tightly coupled enough that monorepo Next.js is simpler. |
| Tailwind v4 + shadcn/ui | Material UI / Chakra | shadcn/ui components are unstyled primitives built with Radix — they compose with React Flow custom nodes cleanly. MUI and Chakra fight with custom node rendering due to style injection conflicts. |
| PostgreSQL | MongoDB | The workflow graph is JSONB in Postgres. MongoDB would work but removes transactional safety for workflow saves and execution log writes. |

---

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| `reactflow` (old package name) | Deprecated — the package was renamed to `@xyflow/react` in v12. Legacy package receives no updates. | `@xyflow/react@12.10.1` |
| LangChain.js | Overly abstracted, notoriously unstable API surface across minor versions. Chain primitives clash with our node-based execution model which IS the orchestration layer. | Vercel AI SDK v6 directly |
| OpenAI Node.js SDK directly | Locks you to one provider; BYOK for Anthropic/Google requires separate SDKs and a routing layer you'd build yourself. | `ai` + `@ai-sdk/*` provider packages |
| Prisma in serverless/edge | Prisma v7 is now pure TS but still requires a connection pooler (Prisma Accelerate) for serverless. For self-host with dedicated workers, it's fine — but Drizzle is simpler. | Drizzle ORM |
| Redux Toolkit | Overkill for canvas state. The action/reducer/slice pattern adds 3x boilerplate for the same result as Zustand. Redux DevTools are useful but not worth the setup cost on a 2-week MVP. | Zustand |
| NextAuth.js / Auth.js v5 | Requires building your own UI components and has a steep setup curve for OAuth + credentials + sessions. better-auth provides the same self-hosted model with a complete component library. | better-auth |
| Inngest | Production plan is managed-SaaS. Cannot run in Docker Compose for self-host. Free tier has function count limits. | BullMQ + Redis |
| Tailwind v3 | v4 is current; shadcn/ui deprecated v3 support. Starting on v3 means a migration tax later. | Tailwind v4 |
| `tailwindcss-animate` | Deprecated by shadcn/ui in March 2025. | `tw-animate-css` |

---

## Stack Patterns by Variant

**For the hosted SaaS tier (Vercel-deployed):**
- Replace BullMQ workers with Inngest (or Trigger.dev) — managed execution queues that work in serverless
- Use Neon Postgres (Vercel-native, serverless-safe, branching for preview deploys)
- Use @upstash/redis instead of self-managed Redis
- Keep everything else identical

**For the Docker self-host tier:**
- Postgres 16 + Redis 7 via official Docker Hub images
- BullMQ workers as a separate `worker` service in `docker-compose.yml`
- Traefik for reverse proxy + HTTPS
- Next.js in `standalone` output mode
- All secrets via `.env` mounted into containers

**For AI look-ahead between nodes:**
- Use Vercel AI SDK's `generateObject` with a Zod schema to produce structured summaries
- Cache results in Redis with a TTL keyed on `{workflowId}:{edgeId}:{inputHash}` to avoid re-running the same look-ahead on identical data

**For plugin loading (markdown + JSON):**
- Parse `plugin.json` with Zod schema at import time (validation is free with v4 speeds)
- Parse `.mcp.json` with `@modelcontextprotocol/sdk` to construct live tool connections
- Store parsed plugin objects in Postgres JSONB; load into memory on workflow execution start

---

## Version Compatibility

| Package | Compatible With | Notes |
|---------|-----------------|-------|
| @xyflow/react@12.10.1 | React 18 or 19 | React 19 is supported as of v12.9.x |
| ai@6.0.97 | Next.js 14+ | v6 requires React 18+ for streaming hooks |
| better-auth@1.4.19 | Next.js 15 + 16 | App Router middleware integration; uses `next/headers` |
| drizzle-orm@0.45.1 | pg@8.x, postgres@3.x | Works with both `pg` (legacy) and `postgres` (modern JS driver) |
| Tailwind v4.2.1 | shadcn/ui (current) | shadcn uses CSS-first `@import "tailwindcss"` syntax |
| tRPC@11.10.0 | @tanstack/react-query@5.x | v11 requires RQ v5; earlier versions are incompatible |
| Zod@4.3.6 | tRPC@11 | tRPC v11 supports Zod v4 natively |
| BullMQ@5.70.1 | ioredis@5.x | BullMQ 5.x requires ioredis 5.x or bull-compatible Redis client |
| @modelcontextprotocol/sdk@1.27.0 | Node.js 18+ | Streamable HTTP transport requires Node 18+; stdio works on Node 16+ |

---

## Sources

- npm registry (live queries, 2026-02-24) — version verification for all packages
- [React Flow What's New](https://reactflow.dev/whats-new) — v12.10.1 release notes, SSR support, EdgeToolbar, React 19 compat (HIGH confidence)
- [Vercel AI SDK docs](https://ai-sdk.dev/docs/introduction) — v6 feature set, provider list, agent building patterns (HIGH confidence)
- [AI SDK 6 release post](https://vercel.com/blog/ai-sdk-6) — release date Dec 2025, agent abstraction, MCP support (HIGH confidence)
- [@modelcontextprotocol/sdk npm](https://www.npmjs.com/package/@modelcontextprotocol/sdk) — v1.27.0 current; v2 beta Q1 2026 (HIGH confidence)
- [Drizzle vs Prisma 2026](https://www.bytebase.com/blog/drizzle-vs-prisma/) — ORM comparison with Prisma 7 pure-TS rewrite context (MEDIUM confidence)
- [BullMQ docs](https://bullmq.io/) — self-host pattern, Redis requirement, MIT license (HIGH confidence)
- [better-auth vs Clerk comparison](https://www.freecodecamp.org/news/how-to-choose-the-right-nextjs-authentication-library/) — self-host decision rationale (MEDIUM confidence)
- [Next.js 16 release](https://nextjs.org/blog/next-16) — Turbopack default, Cache Components, Next.js 16.1.6 current (HIGH confidence)
- [shadcn/ui Tailwind v4 docs](https://ui.shadcn.com/docs/tailwind-v4) — full v4 + React 19 compatibility confirmed (HIGH confidence)
- [Zod v4 InfoQ](https://www.infoq.com/news/2025/08/zod-v4-available/) — performance benchmarks, JSON Schema export, @zod/mini (MEDIUM confidence)
- [tRPC v11 announcement](https://trpc.io/blog/announcing-trpc-v11) — RSC support, RQ v5 requirement (HIGH confidence)
- [Valkey vs Redis 2026](https://betterstack.com/community/comparisons/redis-vs-valkey/) — Valkey as drop-in BSD-licensed alternative for self-hosters (MEDIUM confidence)
- [Neon acquired by Databricks](https://designrevision.com/blog/supabase-vs-neon) — May 2025 acquisition context (MEDIUM confidence)

---

*Stack research for: Agentic Visual Scripting SaaS Platform (Vulpin Modular)*
*Researched: 2026-02-24*
