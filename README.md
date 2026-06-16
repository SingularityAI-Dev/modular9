# Modular9

**Build AI workflows in plain English. A team of specialists, not a generic chatbot.**

Describe what you need and Modular9 designs the workflow, places the specialist nodes on a canvas, wires the edges, and runs it. Each node is an AI expert with deep domain knowledge that passes its work to the next. The result is a workflow that is genuinely intelligent at every step, not just at the edges.

[![Next.js](https://img.shields.io/badge/Next.js-16-black?style=flat-square&logo=next.js)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?style=flat-square&logo=typescript)](https://typescriptlang.org)
[![Reasoning](https://img.shields.io/badge/reasoning-LOGIC.md-7c6fe0?style=flat-square)](https://github.com/SingularityAI-Dev/logic-md)
[![License: MIT](https://img.shields.io/badge/License-MIT-green?style=flat-square)](LICENSE)

**[Live Demo →](https://singlesource.co.za/m9/)** · [Security](docs/legal/SECURITY-OVERVIEW.md)

<p align="center">
  <img src="assets/hero-composer.svg" alt="The Composer turns a plain-English prompt into a wired workflow canvas." width="100%"/>
</p>

---

## What is Modular9?

Most AI tools give you one generic chatbot. Modular9 gives you a team of specialists. Each node on the canvas thinks like a domain expert: Code Review thinks like a senior engineer, Security Auditor thinks like a penetration tester, Legal thinks like a lawyer, Finance thinks like an analyst. Chain them together and they hand work to each other automatically, with the output of one node becoming the typed input of the next.

The positioning is deliberate. Automation platforms such as n8n and Make bolt AI onto rule-based pipelines, so the intelligence lives only at the edges. AI assistant platforms such as Dust and Cassidy give you smart agents but no visual control over the execution graph. Modular9 is AI-native from the ground up and gives you full control over the graph: every step is a specialist, and you can see, reorder, and constrain how they reason.

Reasoning itself is a first-class, declarative concern. Every specialist can carry a [LOGIC.md](https://github.com/SingularityAI-Dev/logic-md) contract that declares its reasoning strategy, typed input and output schema, and quality gates. Modular9 is the production runtime where that contract-enforcement architecture was first proven at scale.

---

## How it works

1. **Describe** the workflow in plain English in the Composer.
2. **The AI builds** the canvas: it picks the specialists, places the nodes, and wires the edges with look-ahead filters.
3. **Add your data**: paste text, upload a document, or point a webhook at it.
4. **Watch it run**: nodes execute across the graph, each passing its output downstream, with live state on every edge.

---

## The execution model

Modular9 is not a linear chain. The engine resolves the canvas as a directed acyclic graph: independent branches run in parallel, and multiple parents fan in to a single child. Fan-in keys by edge id rather than by target node, so when N parents converge on one node, all N outputs arrive distinctly instead of clobbering one another. That single property is what makes real multi-agent patterns possible.

<p align="center">
  <img src="assets/execution-fanout.svg" alt="A worker node fans out to three independent critics running in parallel, which fan in to a synthesizer." width="100%"/>
</p>

Two patterns ship as one-click templates and show the model off directly:

- **Adversarial Verification**: one worker proposes an implementation; three independent critics (correctness, security, performance) attack it in parallel; a synthesizer merges their critiques into one consolidated, deduplicated, severity-ordered verdict.
- **Tournament Bracket**: four distinct specialists each draft a candidate from the same brief; an acyclic bracket of judges advances the best one verbatim through two rounds to a single champion. No conditional routing, no cycles, just fan-out and fan-in.

---

## Key features

### Composer

Describe a workflow in plain English and the Composer designs the full graph, places nodes on the canvas, and wires the edges, ready to run in seconds. The Composer is credential-aware and resolves its own model reliability-first from your keys (Anthropic Sonnet, then OpenAI, then NVIDIA NIM), because a one-shot structured-JSON generation step is quality-critical and must not stall on a saturated shared endpoint.

### Modifier Injection Stack

The core differentiator. Every specialist accepts stackable custom skills that change how it thinks without replacing its base expertise. Skills inject as ordered behavioural blocks between the base plugin prompt and the incoming content. Apply "OWASP Top 10 Deep Focus" to a Code Review node, apply "Executive Summary Mode" to any node, stack several, and drag to reorder. Execution order matters and is fully user-controlled.

<p align="center">
  <img src="assets/modifier-stack.svg" alt="Stackable skills inject as ordered blocks between a specialist's base prompt and the incoming content." width="92%"/>
</p>

### Logic-aware specialists

Every specialist can attach a `LogicSpec` declaring reasoning strategy (`cot`, `react`, `tot`, `plan-execute`, `got`), typed input and output contracts, and quality gates. The canvas surfaces a four-state badge on each node, and a "Load example" picker lives in Advanced Settings. See [docs/logic.md](docs/logic.md) for the operator guide.

### Plugin contracts (COVENANT)

Every plugin in `src/plugins/` publishes a `COVENANT.md`: its public design contract covering operations, typed I/O, invariants, dependencies, and fixtures. Validation and fixtures are gated in CI and pre-commit. See [docs/covenant.md](docs/covenant.md) and [docs/adr/0001-covenant-md-adoption.md](docs/adr/0001-covenant-md-adoption.md).

### Knowledge Base (RAG)

Upload PDFs, DOCX, Markdown, or plain text. The Knowledge Base node embeds documents via NVIDIA NIM (1024-dim, pgvector cosine search), retrieves the top-K most relevant chunks at run time, and injects them ahead of any downstream specialist, so your specialists answer from your content, not the model's training data. Two templates ship out of the box: Knowledge Q&A Assistant and Research with Memory. See [docs/knowledge-base.md](docs/knowledge-base.md).

### Look-ahead filters

Plain-English conditional logic on every edge: "only continue if risk score is RED", "skip if severity is LOW". No code, no rule builder.

### Provider-resilient gateway

BYOK with a hardened error path. Bring your own NVIDIA NIM, OpenAI, Anthropic, or Google Gemini keys, AES-256-GCM encrypted at rest, with only the masked value ever reaching the browser. Utility calls (summaries, prompt improvement) walk a free-first cross-provider fallback chain, so a single provider outage does not null your result if you hold a second key. Errors are classified by HTTP status across every provider shape (both `status` and the AI SDK's `statusCode`), never by response text, and each provider is stamped at the gateway boundary so error copy is deterministic rather than sniffed from a message string.

### Docker self-host

A full multi-service Docker stack for teams that cannot send data to third-party infrastructure. Suited to regulated environments under HIPAA, GDPR, or POPIA.

---

## Packs and plugins

164 specialist plugins ship in the registry, grouped into curated packs:

| Pack | Focus |
|------|-------|
| **DevPack** | Engineering, code review, PR review, testing, security, debugging |
| **GrowthPack** | Marketing, sales, customer support, product management |
| **OpsPack** | Legal, finance, HR, operations, data analysis |
| **BuildPack** | Frontend, artifacts, themes, agent SDK, MCP builder |

The plugin system is filesystem-based: each plugin is a directory under `src/plugins/` with a Zod-validated `plugin.json`, an optional `COVENANT.md` contract, and optional `SKILL.md` files. Adding a plugin is adding a directory.

### Native connectors

14 native connectors: GitHub, Slack, Notion, HubSpot, Zendesk, Google Drive, Gmail, Outlook, Mailchimp, SendGrid, Mailerlite, Klaviyo, Webhook, and Knowledge Base. The Webhook connector posts workflow output to any HTTP endpoint.

---

## Quick start

```bash
git clone https://github.com/SingleSourceStudios/modular9.git
cd modular9
cp .env.example .env.local
npm install
npm run dev
```

Open http://localhost:3000. For local development without Redis, set `FORCE_INLINE_EXECUTION=true` in `.env.local` to run the worker in-process through the inline executor and an in-memory event bus.

### Environment variables

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | Yes | PostgreSQL connection string (Neon recommended) |
| `REDIS_URL` | Yes (cloud) | Upstash Redis `rediss://` URL; optional locally with inline execution |
| `NVIDIA_API_KEY` | Yes | NVIDIA NIM key, free at [build.nvidia.com](https://build.nvidia.com) |
| `AUTH_SECRET` | Yes | Auth.js secret: `openssl rand -base64 32` |
| `NVIDIA_DEMO_API_KEY` | Yes | Key for the public demo route |
| `OPENAI_API_KEY` | No | Optional BYOK / embeddings |
| `ANTHROPIC_API_KEY` | No | Optional BYOK |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | No | Google OAuth |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | No | GitHub OAuth |

---

## Architecture

Modular9 splits across free-tier services so it can run unbounded workflow executions without hitting Vercel's serverless timeout.

```
  ┌─────────────────┐       enqueue job        ┌──────────────────┐
  │   Vercel (Web)  │ ───────────────────────▶ │  Upstash Redis   │
  │  Next.js 16 UI  │    rediss:// (TLS)       │   BullMQ queue   │
  │   /api routes   │ ◀─────────────────────── │    + pub/sub     │
  └─────────────────┘    run:{runId} events    └──────────────────┘
                                                         ▲
                                                         │ BRPOP / publish
                                                         ▼
                                                ┌──────────────────┐
                                                │  Render (Worker) │
                                                │  BullMQ consumer │
                                                └──────────────────┘
```

The web tier validates a trigger, enqueues a BullMQ job, and returns immediately. The Render worker consumes the job, executes the DAG with no timeout, and publishes events to a `run:{runId}` Redis channel. A Vercel SSE endpoint subscribes and streams events to the browser. Locally the same DAG runs inline, so one codebase serves both paths. Full detail is in [ARCHITECTURE.md](ARCHITECTURE.md).

### Tech stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 16 (App Router) |
| Language | TypeScript (strict) |
| Canvas | React Flow + Zustand |
| Styling | Tailwind v4 (OKLCH dark theme) + shadcn/ui |
| Database | PostgreSQL via Neon + Drizzle ORM |
| Vector search | pgvector |
| Queue / events | BullMQ + Redis via Upstash (`rediss://` TLS) |
| Auth | Auth.js v5 |
| Reasoning | LOGIC.md contracts (`@logic-md/core`) |
| AI | NVIDIA NIM, OpenAI, Anthropic, Google Gemini (BYOK) |
| Deployment | Vercel + Render + Docker self-host |

---

## Self-hosting

```bash
cp .env.example .env
docker compose up -d
```

Services: app, worker, postgres, redis, caddy.

---

## Roadmap

- [ ] Workflow sharing and team collaboration
- [ ] More native connectors (Linear, Jira, Salesforce)
- [ ] Knowledge Base URL ingestion
- [ ] Public API for webhook triggers
- [ ] Workflow version history
- [ ] Labeled fan-in input slots (replace delimited-blob fan-in for judge and synthesizer nodes)

---

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for the plugin authoring guide, the COVENANT contract requirement, commit conventions, and the build gate. Open an issue before submitting a pull request for significant changes.

---

## Author

Built and maintained by **Rainier Potgieter**, solo founder, Durban, South Africa. Designed, architected, and shipped from zero to production.

---

## License

MIT. See [LICENSE](LICENSE).

---

## Security

Report security issues privately to the maintainer. Full details: [docs/legal/SECURITY-OVERVIEW.md](docs/legal/SECURITY-OVERVIEW.md).
