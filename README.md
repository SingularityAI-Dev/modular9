# Vulpin Modular

> Build AI workflows in plain English. Describe what you need — Vulpin designs, builds and runs it automatically.

![Vulpin Workflow](assets/vulpin-workflow.svg)

[![Next.js](https://img.shields.io/badge/Next.js-15-black?style=flat-square&logo=next.js)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?style=flat-square&logo=typescript)](https://typescriptlang.org)
[![Vercel](https://img.shields.io/badge/Deployed-Vercel-black?style=flat-square&logo=vercel)](https://vercel.com)
[![License: MIT](https://img.shields.io/badge/License-MIT-green?style=flat-square)](LICENSE)

**[Live Demo →](https://vulpin-modular-nine.vercel.app/demo)** · [Pricing](https://vulpin-modular-nine.vercel.app/pricing) · [Security](https://vulpin-modular-nine.vercel.app/security)

---

## What is Vulpin Modular?

Most AI tools give you a generic chatbot. Vulpin gives you a team of specialists. Each node on the canvas is an AI expert with deep domain knowledge — Legal thinks like a lawyer, Code Review thinks like a senior engineer, Finance thinks like an analyst. Chain them together and they pass their work to each other automatically.

Unlike automation platforms (n8n, Make) that bolt AI onto rule-based pipelines, Vulpin is AI-native from the ground up. Unlike AI assistant platforms (Dust, Cassidy) that lack a visual canvas, Vulpin gives you full control over the execution graph.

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

### Native Connectors + Webhook Bridge
14 native connectors: GitHub, Slack, Notion, HubSpot, Zendesk, Google Drive, Gmail, Outlook, Mailchimp, SendGrid, Mailerlite, Klaviyo, Webhook, Knowledge Base. The Webhook connector sends workflow output to any HTTP endpoint — integrate with any service that accepts webhooks.

### Knowledge Base (RAG)
Upload internal documents (PDF, TXT, MD). The Knowledge Base node embeds them via pgvector, retrieves relevant chunks at execution time, and injects them as context into downstream nodes. Workflows become company-aware, not just task-aware.

### Look-Ahead Filters
Plain-English conditional logic on every edge. "Only continue if risk score is RED." "Skip if severity is LOW." No code. No rule builder.

### BYOK — Bring Your Own Keys
Bring your own NVIDIA NIM, OpenAI, Anthropic, Google Gemini, or OpenRouter API keys. Keys are AES-256-GCM encrypted at rest. Only the masked version is ever sent to the browser.

### Docker Self-Host
Full 7-service Docker stack for teams that can't send data to third-party infrastructure. Ideal for HIPAA, GDPR, and regulated industries.

---

## Quick Start

```bash
git clone https://github.com/SingleSourceStudios/vulpin-modular.git
cd vulpin-modular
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
| Queue | BullMQ (Docker) / Next.js after() (Vercel) |
| Cache / events | Redis via Upstash |
| Auth | Auth.js v5 |
| AI | NVIDIA NIM (Llama 3.3 70B) |
| Embeddings | NVIDIA NIM (nv-embedqa-e5-v5) |
| Deployment | Vercel + Docker self-host |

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

**Gareth** — Solo founder, Durban, South Africa
Designed, architected, and shipped Vulpin Modular from zero to production as a solo technical founder.

---

## License

MIT — see [LICENSE](LICENSE) for details.

---

## Security

Security issues: security@vulpin.com
Response SLA: 48 hours
Full security details: [vulpin.com/security](https://vulpin-modular-nine.vercel.app/security)
