# Roadmap

> Last updated: 2026-04-02

## Vision

Enable anyone to build sophisticated multi-agent AI workflows by wiring together specialist nodes on a visual canvas — without writing code.

## Current: v1.1 — Logic-MD Reasoning Middleware

Integrate @logic-md/core into Modular9's agent-runner as a structured reasoning layer with visual editor support.

- [ ] LogicMiddleware class wrapping LLM calls with reasoning scaffold injection
- [ ] Plugin SDK update: optional LOGIC.md per plugin with merge/override cascade
- [ ] Visual LOGIC.md editor in node configuration panel (strategy, contracts, gates)
- [ ] Execution trace with reasoning steps viewable in run inspector
- [ ] Backward-compatible: nodes without LOGIC.md work unchanged

## Near Term

- [ ] Gemini and OpenRouter LLM gateway routing
- [ ] OAuth flow for social connectors (Twitter, LinkedIn, Instagram, YouTube, Facebook)
- [ ] Plugin tool wiring (MCP server execution in agent-runner)
- [ ] Knowledge Base URL ingestion (crawl + chunk + embed)

## Medium Term

- [ ] Workflow sharing and team collaboration
- [ ] Custom/community plugin system
- [ ] Workflow version history
- [ ] Public API for programmatic workflow management

## Long Term / Backlog

- [ ] SOC 2 Type II certification
- [ ] More native connectors (Linear, Jira, Salesforce)
- [ ] Real-time collaboration (multi-user editing)
- [ ] Mobile companion app

## Completed Milestones

- [x] **v1.0 Core Platform** (Feb 24 – Mar 1, 2026) — 6 phases, 31 plans: Foundation, Canvas & Plugins, Execution Engine, AI Look-Ahead, Docker/Deploy, Launch Hardening
- [x] **AI Orchestration & UI (M2)** (Mar 3 – Mar 31, 2026) — AI agent chat, 120 plugins, 11 packs, 20 connectors, 17 templates, Knowledge Base RAG, Composer, trigger rework, Vercel inline executor
