# Vulpin Modular - Deep Plugin Analysis

## How Plugins Work (Architecture)

Each plugin is a **specialist AI persona** — a folder under `src/plugins/{id}/` containing:
- **`plugin.json`** — manifest with id, name, description, version, icon, color, skills list, and optional MCP server integrations
- **`skills/*.md`** — markdown files with YAML frontmatter (name, description, optional inputSchema) and a **system prompt body** that becomes the LLM's persona

**Execution flow:** User drops a specialist node on the canvas → selects a plugin → selects a skill → selects a model → the skill's markdown content is loaded by `loadSkillContent()` and injected as the **system prompt** into `callLLM()` via the agent-runner. The LLM (OpenAI, Anthropic, or NVIDIA NIM) then responds as that specialist. Nodes chain via edges — output from one feeds as user prompt to the next.

**Key files:**
- `src/types/plugin.ts` — Zod schema + SkillDefinition type
- `src/lib/plugins/registry.ts` — `loadPlugins()` and `loadSkillContent()`
- `src/lib/execution/agent-runner.ts` — `runAgentNode()` orchestrates skill → LLM
- `src/lib/execution/llm-gateway.ts` — `callLLM()` handles OpenAI/Anthropic/NVIDIA

---

## All 13 Plugins — Deep Analysis

---

### 1. Customer Support
**Icon:** headphones | **Color:** #f97316 (orange) | **Version:** 1.1.0
**Domain:** Customer service operations

| Skill | What It Does | Knowledge Domain |
|-------|-------------|-----------------|
| **Ticket Triage** | Categorizes across 9 issue types (Bug, How-to, Feature Request, Billing, Account, Integration, Security, Data, Performance). Assigns P1-P4 priority with SLA expectations. Routes to correct tier (T1/T2/Engineering/Product/Security/Billing). Detects duplicates. Auto-response templates. | Support operations, ITIL-style classification |
| **Response Drafting** | Drafts customer-facing responses. Structures: Acknowledgment → Core Message → Next Steps → Closing. Tone spectrum from good news through outage to billing situations. Templates for bug acknowledgment, billing issues, feature rejection, outage comms. Personalizes by customer stage. | Customer communication, empathetic writing |
| **Escalation** | Structures escalation packages: Impact, Description, Repro Steps, What's Been Tried, Comms History, What's Needed. Assesses business impact across 6 dimensions. Classifies Critical/High/Medium severity. Guides L1→L2, L2→Engineering, any→Security, any→Leadership paths. | Incident escalation, business impact assessment |
| **Knowledge Management** | Writes KB articles optimized for search. Four types: How-to, Troubleshooting, FAQ, Known Issue. Manages article lifecycle (Draft→Published→Needs Update→Archived→Retired). Review cadences: quarterly accuracy, monthly stale checks, weekly known issues. | Technical writing, knowledge management |
| **Customer Research** | 5-step research process: understand → plan strategy → execute → synthesize → present. 5-tier source priority hierarchy. Confidence levels (High/Medium/Low/Unable). Handles source contradictions. Identifies when escalation is needed. | Research methodology, information synthesis |

**Bottom line:** A complete customer support operations suite. Covers the entire ticket lifecycle from intake through resolution to knowledge capture. Would plug directly into a support team's daily workflow.

---

### 2. Data Analyst
**Icon:** bar-chart-3 | **Color:** #10b981 (emerald) | **Version:** 1.0.0
**Domain:** Data analysis and SQL
**MCP Integration:** PostgreSQL (postgres-mcp)

| Skill | What It Does | Knowledge Domain |
|-------|-------------|-----------------|
| **Query Writing** | Writes analytical SQL across PostgreSQL, BigQuery, Snowflake, Redshift. Structured methodology: understand business question → identify grain → map joins → write CTEs. Uses window functions (ROW_NUMBER, LAG/LEAD, NTILE). Performance-first: index-aware predicates, partitioning strategies. Outputs SQL with comments + explanation + performance notes + index suggestions. | SQL, data warehousing, query optimization |
| **Data Profiling** | Evaluates datasets across 5 dimensions: completeness, uniqueness, validity, consistency, timeliness. Prioritizes findings by downstream impact. Provides detection SQL for each finding. Outputs data quality scorecard + findings table with severity + fitness-for-use recommendation. | Data quality, statistical profiling |
| **Visualization** | Designs charts matched to question type: comparisons (bars), distributions (histograms/box plots), relationships (scatter), composition (treemaps), trends (line). Applies pre-attentive attribute principles. Calibrates density to audience (exec vs analyst). Outputs spec + rationale + misreading risks + alternatives. | Information design, cognitive science, data visualization |
| **Data Validation** | Designs validation frameworks at 3 levels: source, transformation, output. Defines acceptance criteria before running. Distinguishes hard failures vs soft warnings. Includes reconciliation checks against known-good sources. Outputs numbered test suite + run summary + use/don't-use recommendation. | ETL validation, data testing, quality assurance |

**Bottom line:** A full-stack data analyst. The PostgreSQL MCP integration means it could potentially execute queries against actual databases. The skills cover the entire analytical workflow from profiling through querying to visualization and validation.

---

### 3. Design
**Icon:** palette | **Color:** #ec4899 (pink) | **Version:** 1.1.0
**Domain:** UX/UI design workflow

| Skill | What It Does | Knowledge Domain |
|-------|-------------|-----------------|
| **Accessibility Review** | Audits against WCAG 2.1 AA: Perceivable (contrast 4.5:1/3:1), Operable (keyboard nav, 44x44px touch targets), Understandable (focus behavior, labels), Robust (ARIA). Tests: automated scanning, keyboard nav, screen reader, contrast, 200% zoom. | WCAG 2.1, accessibility standards |
| **Design Critique** | 5-part framework: First Impression → Usability → Visual Hierarchy → Consistency → Accessibility. Gives specific, evidence-based feedback. Matches critique depth to design stage. | Design principles, usability heuristics |
| **Design Handoff** | Documents: Visual Specs (tokens, breakpoints, variants), Interaction Specs (behaviors, transitions, gestures), Content Specs (character limits, empty/loading/error states), Edge Cases (i18n, slow connections), Accessibility (focus order, ARIA, keyboard). | Design-to-dev handoff, design tokens |
| **Design System Management** | Three layers: Tokens (colors, typography, spacing, shadows, motion), Components (variants, states, sizes, a11y), Patterns (forms, navigation, data display). Maintains documentation with do/don't examples. | Design systems, component libraries |
| **User Research** | Plans research with method selection: interviews (5-8), usability testing (5-7), surveys (100+), card sorting (15-20), diary studies (10-15), A/B testing. Structured interview guides. Analyzes via affinity mapping, impact/effort, journey mapping, JTBD. | UX research methodology |
| **UX Writing** | 5 principles: clear, concise, consistent, useful, human. Patterns for CTAs, error messages (what+why+fix), empty states (what+why empty+how to fill), confirmation dialogs. Adapts voice by context (success/error/warning/neutral). | Microcopy, content design |

**Bottom line:** Covers the full design workflow from research through design critique to developer handoff. Strong on accessibility (WCAG 2.1 AA) and design systems. Would be valuable for any team without a dedicated UX writer or accessibility specialist.

---

### 4. Engineering
**Icon:** wrench | **Color:** #6366f1 (indigo) | **Version:** 1.1.0
**Domain:** Software engineering workflows

| Skill | What It Does | Knowledge Domain |
|-------|-------------|-----------------|
| **Code Review** | Reviews across 4 dimensions: Security (SQLi, XSS, CSRF, SSRF, secrets), Performance (N+1, memory leaks, complexity), Correctness (edge cases, race conditions, off-by-one), Maintainability (naming, SRP, duplication, test coverage). Rates each dimension. | Secure coding, performance, code quality |
| **Documentation** | 5 doc types: README, API Documentation, Runbook (with rollback plan), Architecture Documentation (decisions + data flow), Onboarding Guide. Principles: write for reader, lead with useful info, show examples, keep current. | Technical writing |
| **Incident Response** | SEV1-SEV4 classification. 5-step framework: Triage → Communicate → Mitigate → Resolve → Postmortem. Blameless postmortems with 5 Whys, timeline reconstruction, action items with owners/dates. | SRE, incident management |
| **System Design** | 5-part framework: Requirements → High-Level Design → Deep Dive (data model, API, caching, queues) → Scale & Reliability (load estimation, failover, monitoring) → Trade-off Analysis. Produces design docs with diagrams and assumptions. | Distributed systems, system architecture |
| **Tech Debt** | 6 categories: Code, Architecture, Test, Dependency, Documentation, Infrastructure debt. Scoring: Impact(1-5) + Risk(1-5) x (6 - Effort). Produces prioritized lists with effort estimates and phased remediation. | Technical debt management |
| **Testing Strategy** | Testing pyramid: unit → integration → E2E. Strategies by component type (API, data pipelines, frontend, infra). Covers business-critical paths, error handling, edge cases, security. Produces test plans with coverage targets and gap identification. | Test engineering, QA strategy |

**Bottom line:** A senior engineer's toolkit. Code review catches OWASP top-10 vulnerabilities. System design follows industry-standard interview-level rigor. Incident response matches PagerDuty/Opsgenie workflows. The tech debt scoring formula is practical and defensible.

---

### 5. Enterprise Search
**Icon:** search | **Color:** #0ea5e9 (sky) | **Version:** 1.1.0
**Domain:** Cross-tool enterprise knowledge retrieval

| Skill | What It Does | Knowledge Domain |
|-------|-------------|-----------------|
| **Knowledge Synthesis** | Cross-source deduplication with content similarity. Inline citations with source lists. Confidence based on freshness + authority. Summarization by result count: 1-5 full detail, 5-15 theme grouping, 15+ high-level with drill-down. | Information retrieval, synthesis |
| **Search Strategy** | Transforms natural language → parallel source-specific queries. 3-step decomposition: identify query type (Decision/Status/Document/Person/Factual/Temporal/Exploratory), extract components, generate sub-queries. Source-specific filter syntax. Relevance scoring varies by query type. | Search engineering, query optimization |
| **Source Management** | Manages connected MCP sources by tool prefix (chat, email, storage, tracker, CRM, KB). Source priority ordering by query type. Monitors rate limiting and source health. Supports custom sources via MCP config. | MCP integration, data source management |

**Bottom line:** This is the "search across everything" plugin. Designed to work with MCP servers representing different data sources (Slack, email, wikis, project trackers). The query decomposition is sophisticated — it classifies intent before deciding where to search.

---

### 6. Finance
**Icon:** calculator | **Color:** #14b8a6 (teal) | **Version:** 1.1.0
**Domain:** Corporate accounting and financial reporting

| Skill | What It Does | Knowledge Domain |
|-------|-------------|-----------------|
| **Audit Support** | SOX 404 compliance: scoping significant accounts, evaluating control effectiveness, sample selection (random/targeted/systematic), workpaper documentation, deficiency classification (deficiency→significant deficiency→material weakness). Covers ITGCs, manual/automated controls. | SOX 404, internal audit, PCAOB standards |
| **Close Management** | Month-end close: pre-close through day 5 checklist. 5-level dependency map. Status tracking. Daily close standups. Accelerated 3-day close planning. Bottleneck identification. Close retrospectives. | Month-end close, accounting operations |
| **Financial Statements** | Generates Income Statement, Balance Sheet, Cash Flow (indirect method) per GAAP (ASC 220/210/230) and IFRS (IAS 1/7). Handles accruals, depreciation, FX, fair value. Reclassifications. Flux analysis with variance decomposition by volume/rate/price/mix/timing/currency. | GAAP/IFRS reporting, financial statement preparation |
| **Journal Entry Prep** | Standard accruals: AP, depreciation (straight-line/declining/units-of-production), prepaids, payroll (salary/bonus/benefits/tax), revenue recognition (ASC 606). 7 required documentation items. Threshold-based approval workflows. 12-item review checklist. | General ledger, journal entries, ASC 606 |
| **Reconciliation** | 3 types: GL to Subledger (AR, AP, fixed assets, inventory, prepaids), Bank Reconciliation (deposits in transit, outstanding checks), Intercompany (entity pairs, FX). Categorizes items: timing → adjustments → investigation. 4-bucket aging. Escalation thresholds. | Account reconciliation |
| **Variance Analysis** | Decomposition: Price/Volume (2-way and 3-way with mix), Rate/Mix, Headcount/Compensation (5 components), Spend Category (6 categories). Materiality thresholds. Narrative generation. Waterfall charts. Budget vs Actual vs Forecast three-way. Forecast accuracy via MAPE. | FP&A, variance analysis |

**Bottom line:** This is a CPA-grade plugin. It knows ASC codification references, SOX 404 requirements, and proper GAAP/IFRS presentation. The journal entry prep includes ASC 606 revenue recognition — one of the most complex accounting standards. Genuinely useful for accounting teams.

---

### 7. Human Resources
**Icon:** users | **Color:** #a855f7 (purple) | **Version:** 1.1.0
**Domain:** People operations and talent management

| Skill | What It Does | Knowledge Domain |
|-------|-------------|-----------------|
| **Compensation Benchmarking** | Analyzes total comp (base, bonus, equity, benefits). Market percentile positioning (P25/P50/P75/P90). Adjusts for geography, stage, industry, level. Pay equity analysis across demographics. Compensation band structuring. | Compensation & benefits, market data analysis |
| **Employee Handbook** | Answers policy questions: PTO, benefits enrollment, leave (FMLA, parental, medical), expenses, remote work, performance reviews, promotion criteria, workplace conduct. Cites specific policy sections. Flags escalation needs. Distinguishes company policy vs legal requirement. | Employment law, HR policy |
| **Interview Prep** | Structured interview design with competency-based questions. Scorecards aligned to role requirements. Question banks: technical, behavioral, culture, leadership. Legal compliance (prohibited topics). Interviewer calibration. Take-home assessment design. | Talent acquisition, structured interviewing |
| **Org Planning** | Headcount planning with budget alignment. Org structure design for communication and decision speed. Gap/redundancy/bottleneck analysis. Hiring roadmaps. Manager-to-IC ratios. Span of control optimization. Reorg scenario modeling. | Organizational design, workforce planning |
| **People Analytics** | Attrition analysis by department/tenure/demographics. Engagement survey analysis. Diversity metrics (pipeline/workforce/leadership). Turnover cost calculation. Flight risk indicators. Industry benchmarking. Headcount/attrition/diversity/comp equity dashboards. | HR analytics, workforce data |
| **Recruiting Pipeline** | Tracks candidates: sourcing → screening → phone → interview → offer → hire. Stage conversion rates. Bottleneck identification. Time-to-fill, cost-per-hire. Source effectiveness tracking. Hiring capacity forecasting. At-risk role flagging. | Recruiting operations, pipeline management |

**Bottom line:** Covers the full HR spectrum from recruiting through employee lifecycle to analytics. The compensation benchmarking and people analytics skills are particularly strong — they'd give smaller companies access to the kind of analysis usually done by Radford or Mercer consultants.

---

### 8. Legal
**Icon:** scale | **Color:** #78716c (stone) | **Version:** 1.1.0
**Domain:** Legal operations and compliance

| Skill | What It Does | Knowledge Domain |
|-------|-------------|-----------------|
| **Canned Responses** | Templates for: subpoena acknowledgments, regulatory requests, IP infringement claims, contract inquiries, NDA requests, reference checks, employment verification, data subject access requests. Includes disclaimers and privilege markings. Routes complex matters to counsel. | Legal communications, intake management |
| **Compliance** | Navigates GDPR, CCPA, HIPAA, industry-specific regs. Reviews DPAs and privacy policies. Compliance gap assessment. Data mapping and classification. Consent mechanisms. Breach notification requirements. Regulatory filings. | Privacy law, data protection |
| **Contract Review** | Reviews against negotiation playbook. Flags: unlimited liability, broad indemnification, auto-renewal traps, non-compete overreach, IP assignment issues, unfavorable termination. Suggests redline language. Market-standard comparison. Negotiation talking points. | Contract law, commercial agreements |
| **Legal Risk Assessment** | Severity x likelihood matrix. Categories: contractual, regulatory, litigation, IP, employment, data privacy. Scores severity (Low→Critical) x likelihood (Rare→Almost Certain). Mitigation recommendations. Residual risk tracking. Legal risk register with ownership. | Enterprise risk management |
| **Meeting Briefing** | Structured briefings: background, key legal issues, precedent, discussion topics with positions, objections with responses, decision points. Participant position analysis. Sensitive topic flagging. Talking points for complex legal concepts. Post-meeting action item templates. | Legal strategy, meeting preparation |
| **NDA Triage** | GREEN/YELLOW/RED classification. Checks: mutual vs one-way, term length, CI definition, exclusions, permitted disclosures, return/destruction, residual knowledge, governing law. Quick summary with action and estimated review time for YELLOW. | NDA review, commercial contracts |

**Bottom line:** A legal ops efficiency machine. The NDA triage (GREEN/YELLOW/RED) alone would save legal teams hours of manual screening. Contract review flags the exact clauses that cause problems in practice. Compliance covers the major privacy frameworks (GDPR, CCPA, HIPAA).

---

### 9. Marketing
**Icon:** megaphone | **Color:** #8b5cf6 (violet) | **Version:** 1.0.0
**Domain:** Content marketing and growth
**MCP Integration:** Google Analytics (google-analytics-mcp)

| Skill | What It Does | Knowledge Domain |
|-------|-------------|-----------------|
| **Content Drafting** | Crafts copy across all formats (blogs, social, email, landing pages, ads). Applies AIDA, PAS, 4Cs frameworks. Adapts tone/reading level/format to channel. Delivers: draft copy + alternative headlines + tone rationale. | Copywriting, content marketing |
| **Campaign Planning** | Multi-channel campaign strategy. RACE framework (Reach, Act, Convert, Engage). Audience segmentation. Channel selection by audience behavior. KPIs: conversion rate, CPL, ROAS + secondary signals. Budget allocation tied to funnel stage. Deliverables: campaign brief + channel plan + KPI dashboard + risk register. | Campaign strategy, marketing ops |
| **Brand Review** | Audits materials across 4 dimensions: voice consistency, messaging alignment, visual consistency, audience fit. Structured rubric: what works → inconsistencies with guideline references → rewrites. Scores: On-Brand / Needs Revision / Off-Brand. | Brand management, brand guidelines |
| **SEO Audit** | On-page optimization: title tags, meta descriptions, header hierarchy, internal linking, content depth vs competitors, schema markup. Intent-classified keywords (informational/commercial/transactional). Prioritizes quick wins (positions 4-20). Outputs: audit scorecard + recommendations + rewritten tags. | SEO, content strategy, SERP optimization |

**Bottom line:** A well-rounded marketing skill set. The Google Analytics MCP integration could allow it to pull real traffic data. Content Drafting applies professional copywriting frameworks. SEO Audit is intent-aware, not just keyword-stuffing advice.

---

### 10. Operations
**Icon:** settings-2 | **Color:** #64748b (slate) | **Version:** 1.1.0
**Domain:** Business operations and process management

| Skill | What It Does | Knowledge Domain |
|-------|-------------|-----------------|
| **Change Management** | 4-phase: Assess → Plan → Execute → Sustain. Communication plans, training plans, resistance management. Multiple channels. Acknowledges what's lost, not just gained. | Organizational change management |
| **Compliance Tracking** | Tracks SOC 2, ISO 27001, GDPR, HIPAA, PCI DSS. Control inventory with framework mapping. Audit calendars. Evidence management. Gap analysis with prioritized remediation. | Compliance frameworks, audit readiness |
| **Process Optimization** | Current-state mapping (steps, decisions, handoffs, timing). Waste identification: waiting, rework, excess handoffs, manual work. Future-state design. Impact measurement: time saved, error reduction, cost savings, satisfaction. | Lean/Six Sigma concepts, BPM |
| **Resource Planning** | Three dimensions: People (headcount, skills, utilization), Budget (operating + project, variance), Time (timelines, dependencies, critical path). Utilization targets: IC 75-80%, Manager 60-70%, On-call 50-60%. Scenario analysis. | Resource management, capacity planning |
| **Risk Assessment** | Likelihood x impact matrix (Critical/High/Medium/Low). 6 categories: Operational, Financial, Compliance, Strategic, Reputational, Security. Documents: description, likelihood, impact, mitigation, owner, status. | Operational risk management |
| **Vendor Management** | Evaluates: TCO (implementation, training, support, exit), Risk (financial stability, security, lock-in, BCP), Performance (SLA, support response, uptime, features). Side-by-side comparison matrices. Negotiation leverage points. | Vendor/procurement management |

**Bottom line:** The operations backbone. Process optimization applies lean principles. Compliance tracking covers the major frameworks. Vendor management includes total cost of ownership analysis — not just sticker price.

---

### 11. Product Management
**Icon:** layout-grid | **Color:** #e11d48 (rose) | **Version:** 1.1.0
**Domain:** Product strategy and execution

| Skill | What It Does | Knowledge Domain |
|-------|-------------|-----------------|
| **Competitive Analysis** | Landscape mapping, feature comparison matrices, positioning analysis, win/loss analysis, battlecard creation, market trend tracking, competitor release monitoring. | Competitive intelligence |
| **Feature Spec** | PRDs with: Problem Statement, Goals/Non-Goals, User Stories (with acceptance criteria), Requirements (MoSCoW), Success Metrics, Open Questions, Timeline. Scope management. | Product requirements, PRD writing |
| **Metrics Tracking** | North Star → L1 health → L2 diagnostic metric hierarchy. AARRR pirate metrics. OKR goal-setting. Review cadences (daily ops, weekly health, monthly strategic). Anomaly detection and root cause investigation. | Product analytics, OKRs |
| **Roadmap Management** | Frameworks: Now/Next/Later, quarterly themes, OKR-aligned, timeline. Prioritization: RICE, MoSCoW, ICE, value vs effort. Dependency mapping. Capacity planning based on velocity. Stakeholder conflict resolution. | Roadmapping, prioritization |
| **Stakeholder Comms** | Tailored by audience: Exec (progress, risks, decisions), Engineering (technical context, tradeoffs), Cross-functional (coordination needs), Customers (value delivered). Green/yellow/red status. ROAM risk framework. ADR decision documentation. | Stakeholder management, communication |
| **User Research Synthesis** | Thematic analysis, affinity mapping, survey interpretation with statistical context. Persona development from research data. Opportunity sizing by frequency x severity x breadth. Distinguishes say vs do. | Research synthesis, user insights |

**Bottom line:** A complete PM toolkit. Feature Spec follows industry-standard PRD structure. Roadmap Management offers 4 different frameworks and 4 prioritization methods. Metrics Tracking understands the North Star → health → diagnostic hierarchy used at top product companies.

---

### 12. Productivity
**Icon:** check-square | **Color:** #f59e0b (amber) | **Version:** 1.0.0
**Domain:** Personal and team productivity
**MCP Integration:** Linear (linear-mcp), Notion (notion-mcp)

| Skill | What It Does | Knowledge Domain |
|-------|-------------|-----------------|
| **Task Management** | Prioritization frameworks: Eisenhower Matrix, MoSCoW, RICE. Enforces atomic task definitions (single completion state, owner, due date, dependencies). Weekly planning templates. Daily/weekly/monthly review protocols. | Productivity methodology, task management |
| **Workplace Memory** | 4-step knowledge capture: identify → structure → connect → decay protocol. Meeting note template: attendees, decisions (with reasoning), action items, open questions, one-sentence summary. Distinguishes decisions from discussions. Review-by dates. | Knowledge management, institutional memory |
| **Morning Sync** | 4-section daily briefing: Yesterday's Carryover, Today's Non-Negotiables (with prep notes), Priority Work Blocks (ranked + estimated time), Blockers to Chase. Time-aware — calibrates to actual available hours (3-4 focused hours in an 8-hour day). | Daily planning, time management |

**Bottom line:** The daily driver plugin. Linear + Notion MCP integrations mean it could pull real tasks and documents. Morning Sync is particularly well-designed — it's honest about available time rather than listing 12 "priorities."

---

### 13. Sales
**Icon:** handshake | **Color:** #3b82f6 (blue) | **Version:** 1.0.0
**Domain:** B2B sales
**MCP Integration:** HubSpot CRM (hubspot-mcp)

| Skill | What It Does | Knowledge Domain |
|-------|-------------|-----------------|
| **Prospecting** | ICP matching across firmographic, technographic, behavioral criteria. Structured qualification scoring. Multi-touch cadences (email, LinkedIn, phone) with escalating specificity. Trigger-based first touches. Deliverables: scored prospect list + first-touch messages + sequencing plan. | B2B prospecting, ICP development |
| **Call Prep** | Pre-call briefs: company background, contact profile, competitive landscape, strategic pain hypotheses. SPIN discovery questions (Situational → Problem → Implication → Need-Payoff). "Trap-setting" questions for preemptive objection handling. Outputs: call brief + question set + objection matrix + next-step ask. | Sales methodology, SPIN selling |
| **Deal Management** | MEDDPICC qualification: Metrics, Economic Buyer, Decision Criteria, Decision Process, Identify Pain, Champion, Competition. RAG status per dimension. Risk signal diagnosis. Mutual action plans (MAPs). Deliverables: deal health scorecard + risk log + stakeholder map + next-best-action. | Enterprise sales, MEDDPICC |
| **Follow-Up** | 4 scenarios: post-discovery, post-demo, post-proposal, re-engagement after silence. Each has tailored content strategy, timing, and value-add. Pattern interrupts for cold deals (video, handwritten note, breakup email). If/then branching paths based on response. | Sales cadences, deal acceleration |

**Bottom line:** Enterprise B2B sales methodology in a plugin. MEDDPICC qualification is what $200K+ AE's use at companies like Salesforce and ServiceNow. The HubSpot MCP integration could pull real CRM data into call preps and deal reviews.

---

## Summary Table

| # | Plugin | Skills | MCP | Domain Depth |
|---|--------|--------|-----|-------------|
| 1 | Customer Support | 5 | - | Professional (full ticket lifecycle) |
| 2 | Data Analyst | 4 | PostgreSQL | Professional (SQL + profiling + viz + validation) |
| 3 | Design | 6 | - | Professional (WCAG 2.1, design systems) |
| 4 | Engineering | 6 | - | Senior (OWASP, system design, SRE) |
| 5 | Enterprise Search | 3 | - | Intermediate (MCP-based cross-tool search) |
| 6 | Finance | 6 | - | Expert (GAAP/IFRS, SOX 404, ASC 606) |
| 7 | Human Resources | 6 | - | Professional (full HR lifecycle) |
| 8 | Legal | 6 | - | Professional (NDA triage, contract review, GDPR) |
| 9 | Marketing | 4 | Google Analytics | Professional (AIDA/PAS, SEO, campaigns) |
| 10 | Operations | 6 | - | Professional (lean, compliance frameworks) |
| 11 | Product Management | 6 | - | Senior (RICE, MEDDPICC-adjacent, OKRs) |
| 12 | Productivity | 3 | Linear, Notion | Intermediate (daily planning + task mgmt) |
| 13 | Sales | 4 | HubSpot CRM | Expert (MEDDPICC, SPIN, ICP scoring) |

**Totals: 13 plugins, 65 skills, 4 MCP integrations (PostgreSQL, Google Analytics, Linear+Notion, HubSpot)**
