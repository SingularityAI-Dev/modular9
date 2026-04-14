# Roadmap: Modular9

## Milestones

- ✅ **v1.0 Core Platform** — Phases 1-6 (shipped 2026-03-01)
- ✅ **M2 AI Orchestration & UI** — Phase 7 + ad-hoc (shipped 2026-03-31)
- ✅ **v1.1 Logic-MD Reasoning Middleware** — Phases 8-11 (shipped 2026-04-03)
- ✅ **v1.2 CLI Extension — Developer Experience** — Phases 12-16 (shipped 2026-04-04)
- ✅ **v1.3 MCP Server** — Phases 17, 18, 19, 21 (shipped 2026-04-14; Phase 20 deferred)
- 📋 **v1.4** — Planning next

## Phases

<details>
<summary>✅ v1.0 Core Platform (Phases 1-6) — SHIPPED 2026-03-01</summary>

- [x] **Phase 1: Foundation** — Auth, encrypted BYOK storage, data layer
- [x] **Phase 2: Canvas, Plugin System, Workflow Manager**
- [x] **Phase 3: Execution Engine, LLM Gateway, Triggers**
- [x] **Phase 4: AI Look-Ahead System**
- [x] **Phase 5: Docker Self-Host Packaging**
- [x] **Phase 6: Launch Hardening and Validation**

</details>

<details>
<summary>✅ M2 AI Orchestration & UI (Phase 7 + ad-hoc) — SHIPPED 2026-03-31</summary>

- [x] **Phase 7: AI Orchestration** — AI chat workflow building, NIM routing, visual trigger nodes
- [x] Post-M1 ad-hoc: 120+ plugins across 11 packs, Knowledge Base RAG, Composer, 20 connectors, 17 templates

</details>

<details>
<summary>✅ v1.1 Logic-MD Reasoning Middleware (Phases 8-11) — SHIPPED 2026-04-03</summary>

- [x] **Phase 8: Plugin SDK + Middleware Engine Core**
- [x] **Phase 9: Contract Validation + Quality Gates + Circuit Breaker**
- [x] **Phase 10: Visual LOGIC.md Editor**
- [x] **Phase 11: Execution Trace (SSE)**

</details>

<details>
<summary>✅ v1.2 CLI Extension (Phases 12-16) — SHIPPED 2026-04-04</summary>

- [x] **Phase 12: Package Scaffold + Validate/Lint Commands**
- [x] **Phase 13: Compile, Format, Init + 12 Templates**
- [x] **Phase 14: Test Command (DAG Simulation)**
- [x] **Phase 15: Watch Mode + Semantic Diff**
- [x] **Phase 16: Shell Completion + Packaging**

</details>

<details>
<summary>✅ v1.3 MCP Server (Phases 17-19, 21) — SHIPPED 2026-04-14</summary>

- [x] **Phase 17: @logic-md/mcp Scaffold + Server Skeleton** (2026-04-04)
- [x] **Phase 18: Path Security + Read-Only Tools + Resources** (2026-04-04)
- [x] **Phase 19: Compile Pipeline + Init Tool** (2026-04-05)
- [ ] **Phase 20: @logic-md/mcp npm publish** — DEFERRED to v1.4 (PUB-01..04)
- [x] **Phase 21: Modular9 MCP + Claude Code Plugin** (2026-04-14)

**Known gap:** Phase 20 npm publish pending. `@logic-md/mcp` works locally but is not on npm.

</details>

### 🚧 v1.4 (Planning)

Next milestone — run `/gsd-new-milestone` when ready. Likely scope: Phase 20 carryover (`@logic-md/mcp` npm publish), StoryForge connector auth, error attribution, plus whatever surfaces from the Phase 21 HUMAN-UAT items.

## Progress

| Phase | Milestone | Plans | Status | Completed |
|-------|-----------|-------|--------|-----------|
| 1-6 | v1.0 | 31/31 | Complete | 2026-02-26 → 2026-03-01 |
| 7 | M2 | 1/1 | Complete | 2026-03-04 |
| 8-11 | v1.1 | 9/9 | Complete | 2026-04-02 → 2026-04-03 |
| 12-16 | v1.2 | 13/13 | Complete | 2026-04-03 → 2026-04-04 |
| 17 | v1.3 | 2/2 | Complete | 2026-04-04 |
| 18 | v1.3 | 3/3 | Complete | 2026-04-04 |
| 19 | v1.3 | 3/3 | Complete | 2026-04-05 |
| 20 | v1.3 | 0/0 | Deferred | — |
| 21 | v1.3 | 5/5 | Complete | 2026-04-14 |

---
*Last updated: 2026-04-14 after v1.3 milestone completion*
