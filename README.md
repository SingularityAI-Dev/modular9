# Modular9

> Build AI workflows in plain English. Describe what you need — Modular9 designs, builds and runs it automatically.

![Modular9 Workflow](assets/modular9-workflow.svg)

[![Next.js](https://img.shields.io/badge/Next.js-15-black?style=flat-square&logo=next.js)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?style=flat-square&logo=typescript)](https://typescriptlang.org)
[![Vercel](https://img.shields.io/badge/Deployed-Vercel-black?style=flat-square&logo=vercel)](https://vercel.com)
[![License: MIT](https://img.shields.io/badge/License-MIT-green?style=flat-square)](LICENSE)

**[Live Demo →](https://modular9-nine.vercel.app/demo)** · [Pricing](https://modular9-nine.vercel.app/pricing) · [Security](https://modular9-nine.vercel.app/security)

---

## What is Modular9?

Most AI tools give you a generic chatbot. Modular9 gives you a team of specialists. Each node on the canvas is an AI expert with deep domain knowledge — Legal thinks like a lawyer, Code Review thinks like a senior engineer, Finance thinks like an analyst. Chain them together and they pass their work to each other automatically.

Unlike automation platforms (n8n, Make) that bolt AI onto rule-based pipelines, Modular9 is AI-native from the ground up. Unlike AI assistant platforms (Dust, Cassidy) that lack a visual canvas, Modular9 gives you full control over the execution graph.

The result: workflows that are genuinely intelligent at every step, not just at the edges.

---

## How It Works

1. **Describe** your workflow in plain English via the Composer
2. **AI builds** the canvas — nodes, edges, and look-ahead filters
3. **Add your data** — paste text, upload a file, or connect a webhook
4. **Watch it run** — specialist nodes execute in sequence, each passing output to the next

---

## Packs

| Pack | Plugins | Best for |
|------|---------|----------|
| **DevPack** | 15 plugins | Engineering, code review, PR review, testing, security, debugging |
| **GrowthPack** | 5 plugins | Marketing, sales, customer support, product management |
| **OpsPack** | 10 plugins | Legal, finance, HR, operations, data analysis |
| **BuildPack** | 11 plugins | Frontend, artifacts, themes, agent SDK, MCP builder |

---

## Key Features

### Composer
Describe a workflow in plain English. The AI agent (Llama 3.3 70B via NVIDIA NIM) designs the full DAG, places nodes on the canvas, and wires the edges — ready to run in seconds.

### Modifier Injection Stack
The core differentiator. Every specialist node accepts stackable custom skills that change how it thinks without replacing its base expertise. Skills inject as ordered behavioural blocks between the base plugin prompt and incoming content. Apply "OWASP Top 10 Deep Focus" to a Code Review node. Apply "Executive Summary Mode" to any node. Stack multiple skills, drag to reorder — execution order matters and is user-controlled.

### Plugin contracts

Every plugin in `src/plugins/` publishes a `COVENANT.md` — its public design
contract (operations, typed I/O, invariants, dependencies, fixtures). Validation
and fixtures are gated in CI and pre-commit. See
[docs/covenant.md](docs/covenant.md) for the author guide and
[docs/adr/0001-covenant-md-adoption.md](docs/adr/0001-covenant-md-adoption.md)
for the decision record.

### Native Connectors + Webhook Bridge
14 native connectors: GitHub, Slack, Notion, HubSpot, Zendesk, Google Drive, Gmail, Outlook, Mailchimp, SendGrid, Mailerlite, Klaviyo, Webhook, Knowledge Base. The Webhook connector sends workflow output to any HTTP endpoint — integrate with any service that accepts webhooks.

### Knowledge Base (RAG)
Upload PDFs, DOCX, Markdown, or plain text. The Knowledge Base node embeds your documents via NVIDIA NIM (1024-dim, pgvector cosine search), retrieves the top-K most relevant chunks at run time, and injects them as `---KNOWLEDGE CONTEXT---` ahead of any downstream specialist. Your specialists answer from YOUR content, not the model's training data.

Two pre-wired templates ship out of the box: **Knowledge Q&A Assistant** (chat → KB → Specialist) and **Research with Memory** (chat → Firecrawl → KB → Specialist). Per-user rate limits (20 uploads/hour, 100 ingests/day) protect your Neon + NIM spend; the feature is gated by the `ENABLE_KNOWLEDGE_BASE` env var for staged rollout. See [docs/knowledge-base.md](docs/knowledge-base.md) for the full setup guide.

### Logic-aware specialists

Every Specialist node can attach a `LogicSpec` describing reasoning strategy, input/output contracts, and quality gates. The canvas surfaces a 4-state `LogicBadge` on each node and a "Load example" dropdown inside Advanced Settings, Logic Configuration. See [docs/logic.md](docs/logic.md) for the full operator guide.

### Look-Ahead Filters
Plain-English conditional logic on every edge. "Only continue if risk score is RED." "Skip if severity is LOW." No code. No rule builder.

### BYOK — Bring Your Own Keys
Bring your own NVIDIA NIM, OpenAI, Anthropic, Google Gemini, or OpenRouter API keys. Keys are AES-256-GCM encrypted at rest. Only the masked version is ever sent to the browser.

### Docker Self-Host
Full 7-service Docker stack for teams that can't send data to third-party infrastructure. Ideal for HIPAA, GDPR, and regulated industries.

---

## Quick Start

```bash
git clone https://github.com/SingleSourceStudios/modular9.git
cd modular9
cp .env.example .env.local
# Add your environment variables (see below)
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

---

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | Yes | PostgreSQL connection string (Neon recommended) |
| `REDIS_KV_REST_API_URL` | Yes | Upstash Redis REST URL |
| `REDIS_KV_REST_API_TOKEN` | Yes | Upstash Redis REST token |
| `NVIDIA_API_KEY` | Yes | NVIDIA NIM API key — get free at [build.nvidia.com](https://build.nvidia.com) |
| `AUTH_SECRET` | Yes | Auth.js secret — generate with `openssl rand -base64 32` |
| `NVIDIA_DEMO_API_KEY` | Yes | API key for the public /demo route (can be same as above) |
| `GOOGLE_CLIENT_ID` | No | Google OAuth (optional) |
| `GOOGLE_CLIENT_SECRET` | No | Google OAuth (optional) |
| `GITHUB_CLIENT_ID` | No | GitHub OAuth (optional) |
| `GITHUB_CLIENT_SECRET` | No | GitHub OAuth (optional) |

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 15 (App Router) |
| Language | TypeScript (strict) |
| Canvas | React Flow |
| Database | PostgreSQL via Neon + Drizzle ORM |
| Vector search | pgvector |
| Queue | BullMQ on Render (free tier) — web UI on Vercel |
| Cache / events | Redis via Upstash (`rediss://` TLS) |
| Auth | Auth.js v5 |
| AI | NVIDIA NIM (Llama 3.3 70B) |
| Embeddings | NVIDIA NIM (nv-embedqa-e5-v5) |
| Deployment | Vercel + Docker self-host |

---

## Deployment Architecture

Modular9 splits across three free-tier services to stay within Vercel's 10s serverless timeout while running unbounded workflow executions:

```
  ┌─────────────────┐       enqueue job        ┌──────────────────┐
  │   Vercel (Web)  │ ───────────────────────▶ │  Upstash Redis   │
  │  Next.js 15 UI  │    rediss:// (TLS)       │   (BullMQ queue  │
  │   /api routes   │ ◀─────────────────────── │    + pub/sub)    │
  └─────────────────┘    run:{runId} events    └──────────────────┘
                                                         ▲
                                                         │ BRPOP / publish
                                                         ▼
                                                ┌──────────────────┐
                                                │  Render (Worker) │
                                                │  BullMQ consumer │
                                                │  + /health ping  │
                                                └──────────────────┘
```

**Request flow:** user triggers a workflow → Vercel API route validates, enqueues a BullMQ job, returns `{ runId, status: "queued" }` immediately → Render worker consumes the job, executes the DAG with no timeout, publishes events to `run:{runId}` Redis channel → Vercel SSE endpoint subscribes and streams events to the browser.

**Keepalive:** the Render free tier spins services down after 15 minutes of idle traffic. The worker self-pings `GET /health` every 10 minutes using `RENDER_EXTERNAL_URL` to stay warm. One always-on worker uses ~720 of Render's 750 free hours/month.

**Local development** still runs the worker inline — no Redis required when `REDIS_URL` is unset (falls back to `localhost:6379` or in-process execution).

### Environment variables by service

| Variable             | Vercel (web) | Render (worker) | Notes |
|----------------------|:------------:|:---------------:|-------|
| `DATABASE_URL`       | ✅           | ✅              | Same Neon URL (prefer non-pooled/direct on Render) |
| `REDIS_URL`          | ✅           | ✅              | Upstash `rediss://default:…@…upstash.io:6380` |
| `NVIDIA_API_KEY`     | ✅           | ✅              | LLM gateway |
| `OPENAI_API_KEY`     | ✅           | ✅              | Optional BYOK / embeddings |
| `ANTHROPIC_API_KEY`  | ✅           | ✅              | Optional BYOK |
| `STORYFORGE_API_KEY` | ✅           | ✅              | StoryForge renderer connector |
| `AUTH_SECRET`        | ✅           | —               | Vercel only (session signing) |
| `RENDER_EXTERNAL_URL`| —            | (auto)          | Injected by Render; enables self-ping |

### Deploying the worker to Render

1. Create a free **Upstash Redis** database at [console.upstash.com](https://console.upstash.com), copy the `rediss://` URL from the `ioredis` tab.
2. In [dashboard.render.com](https://dashboard.render.com): **New → Blueprint** → connect this repo. Render auto-detects [`render.yaml`](./render.yaml).
3. Paste the secrets declared as `sync: false` in the blueprint (`REDIS_URL`, `DATABASE_URL`, LLM keys).
4. Add the **same** `REDIS_URL` to your Vercel project environment and redeploy.
5. Verify: `curl https://<service>.onrender.com/health` → `{"status":"ok",…}` and run a multi-node workflow that previously hit the 10s Vercel timeout.

---

## Self-Hosting

A Docker Compose stack is included for full self-hosted deployment:

```bash
cp .env.example .env
# Configure your environment variables
docker compose up -d
```

Services: app, worker, postgres, redis, caddy.

---

## Roadmap

- [ ] SOC 2 Type II certification
- [ ] Workflow sharing and team collaboration
- [ ] More native connectors (Linear, Jira, Salesforce)
- [ ] Knowledge Base URL ingestion
- [ ] Public API for webhook triggers
- [ ] Workflow version history

---

## Contributing

Contributions are welcome. Please open an issue before submitting a pull request for significant changes.

1. Fork the repository
2. Create a feature branch: `git checkout -b feat/your-feature`
3. Commit using Conventional Commits: `git commit -m "feat: add X"`
4. Push and open a pull request

---

## Contributors

Built and maintained by:

**Rainier Potgieter** — Solo founder, Durban, South Africa
Designed, architected, and shipped Modular9 from zero to production as a solo technical founder.

---

## License

MIT — see [LICENSE](LICENSE) for details.

---

## Security

Security issues: security@modular9.com
Response SLA: 48 hours
Full security details: [modular9.com/security](https://modular9-nine.vercel.app/security)
