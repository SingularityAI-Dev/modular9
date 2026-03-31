# LOGIC.md: the missing reasoning layer for AI agents

**No standardized way to define *how* an AI agent reasons exists today — and this gap is real, confirmed, and ripe for filling.** After exhaustive search across GitHub, academic literature, framework documentation, and visual builder architectures, not a single project implements a dedicated, declarative reasoning scaffold file for LLM agents. The entire .md convention ecosystem (CLAUDE.md, SOUL.md, .cursorrules, AGENTS.md) focuses exclusively on identity, style, and project context. Every major agent framework — LangGraph, CrewAI, AutoGen, DSPy, Semantic Kernel — defines reasoning logic in imperative code, not portable configuration. This means LOGIC.md would occupy a genuinely novel position in the emerging agent architecture stack: the layer between *who the agent is* (identity) and *what the agent can do* (tools), specifying *how the agent should think*.

The opportunity is substantial. The AI agent market stands at **$7.8 billion** in 2025, growing at **46% CAGR** toward $50B+ by 2030. MCP (Model Context Protocol) achieved 97 million monthly SDK downloads within a year of its open-source release. The playbook for open-spec-to-commercial-ecosystem is well-proven — and the reasoning layer remains unclaimed.

---

## The current landscape has a reasoning-shaped hole

The convention file ecosystem for AI agents is surprisingly rich — and uniformly focused on everything *except* reasoning. **CLAUDE.md** (Anthropic) stores project context: build commands, test instructions, code style guidelines. It supports hierarchical loading (global → project → subdirectory) and `@imports` for referencing other files, but contains zero specification of how the agent should reason, decide, or sequence its thinking. **OpenClaw's ecosystem** (SOUL.md, HEARTBEAT.md, AGENTS.md, TOOLS.md, MEMORY.md) is the most comprehensive convention file system — SOUL.md defines personality, HEARTBEAT.md defines scheduled checks, AGENTS.md defines behavioral rules — yet none specify reasoning strategy. One practitioner documented having to iteratively patch SOUL.md after incidents (an agent deleting its own cron jobs), suggesting reactive rule-adding rather than proactive reasoning design.

**Cursor rules** (.cursorrules, now .cursor/rules/*.mdc with YAML frontmatter for activation modes) and **Windsurf rules** (.windsurf/rules/ with trigger modes like `always_on`, `model_decision`, `glob`) handle coding conventions only. **Aider's CONVENTIONS.md** provides read-only library preferences. The emerging **AGENTS.md** cross-tool standard (supported by Claude Code, Cursor, Zed, OpenCode) remains identity-and-context-only. A comprehensive GitHub Gist cataloging AI convention files across the ecosystem shows dozens of variants — none addressing reasoning.

The gap extends to every major agent framework:

- **LangGraph** defines reasoning as Python `StateGraph` objects with `add_node()`, `add_edge()`, and `add_conditional_edges()` — powerful but entirely imperative, opaque to non-developers
- **CrewAI** uses YAML for agent roles (`agents.yaml`) and task definitions (`tasks.yaml`), but its `reasoning=True` flag is a boolean toggle, not a specification — you cannot declaratively state "when research results conflict, weight peer-reviewed sources higher"
- **AutoGen/AG2** orchestrates via Python conversation patterns (two-agent chat, group chat, nested chats) with reasoning strategy embedded in system message strings
- **DSPy** comes closest with its signature system (`"question -> answer"`) and composable modules (`dspy.ChainOfThought`, `dspy.ReAct`), but signatures specify I/O behavior, not reasoning strategy, and everything is Python
- **Semantic Kernel** evolved through five generations of planners (Action → Sequential → Stepwise → Handlebars → Function Calling) and is now moving *away* from explicit planners entirely — assuming frontier LLMs will "figure out" reasoning

The industry assumption that models will handle reasoning implicitly creates a dangerous gap for cases requiring **controllable, auditable, repeatable** reasoning — precisely the enterprise use case.

## Academic paradigms confirm the specification gap

Every major reasoning paradigm in the literature — Chain-of-Thought, Tree-of-Thoughts, Graph-of-Thoughts, ReAct, Reflexion — is implemented in code or embedded in prompts with no file-based specification format.

**Chain-of-Thought** (Wei et al., 2022) and its variants (Zero-Shot CoT, Auto-CoT, Self-Consistency) exist as prompt text or few-shot exemplars. No schema defines CoT templates. **Tree-of-Thoughts** (Yao et al., NeurIPS 2023) supports configuration via CLI arguments (`--method_generate sample`, `--n_select_sample 5`) in the Princeton NLP implementation, but prompts are hard-coded per task. **Graph-of-Thoughts** (Besta et al., AAAI 2024) introduces the most architecturally interesting concept — a **Graph of Operations (GoO)** that defines operations like Generate, Score, KeepBest, and Aggregate — but constructs this graph programmatically in Python, not declaratively.

**ReAct** (Yao et al., 2022) interleaves Thought → Action → Observation loops, with the NVIDIA Agent Toolkit offering partial YAML configuration for `max_retries` and `max_iterations` — but the core reasoning loop structure remains hard-coded. **Reflexion** (Shinn et al., NeurIPS 2023) parameters (number of trials, memory capacity, reflection strategy) scatter across shell scripts and Python code.

The closest existing work to a reasoning specification file is **Meta-Prompting** (Zhang et al., 2023), which uses JSON-structured "type signatures" for reasoning outputs and demonstrates that a single structure-focused meta-prompt can outperform content-heavy few-shot prompts. The paper grounds this in category theory — a Meta Prompting Functor maps task categories to structured prompt templates. But it lacks a standardized file format, integration with tool definitions, or coverage of the full agent reasoning lifecycle.

Three pieces of prior art deserve special attention:

- **LLM-MD** (llm.md) — a markdown DSL for agent conversation flows with operators for chains (`>>>`), fan-out (`>>=`), fan-in (`=>>`), loops (`!>>`), and even belief management with confidence levels. This is the closest structural analog to LOGIC.md, though it defines *conversation flows between agents* rather than *reasoning strategies within an agent*.
- **DSPy's signatures** — the most declarative reasoning specification in the ecosystem, mapping `"context, question -> reasoning -> answer"` as composable type annotations. If these were externalized from Python to a config file, they would approach what LOGIC.md needs to be.
- **GoT's Graph of Operations** — a static reasoning plan specifying operation sequences. If serialized to YAML instead of Python, this would be a reasoning scaffold.

## What a LOGIC.md specification should look like

Synthesizing patterns from workflow engines, API specifications, and agent frameworks reveals a clear design direction: **YAML frontmatter in Markdown** — the Jekyll/Hugo convention — with JSON Schema validation for machine-parseable logic and a markdown body for human-readable reasoning documentation.

The format choice is well-supported. GitHub Actions YAML is the most directly transferable model — its `if:` conditional syntax, `needs:` dependency declarations, `strategy.matrix` for parameterization, and `continue-on-error` handling map almost directly to agent reasoning specification. Temporal's retry policy structure (`initialInterval`, `backoffCoefficient`, `maximumAttempts`, `nonRetryableErrors`) is the gold standard for resilience configuration. MCP's tool definition pattern (name + description + `inputSchema`/`outputSchema` + `annotations`) provides the ideal template for step definitions. OpenAPI's `$ref` composability and `components` section enable reusable definitions. Google's A2A protocol's Agent Card pattern offers capability advertisement for multi-agent discovery.

A LOGIC.md file should express four categories of reasoning specification:

**Single-agent reasoning scaffolds** define how one agent works through a problem. This includes the reasoning strategy selection (CoT vs. ReAct vs. ToT), step-by-step reasoning templates with typed intermediate outputs, confidence thresholds (minimum, target, escalation triggers), and verification loops. The specification should support expressing these as a sequence of named steps, each with input/output schemas validated against JSON Schema, and configurable parameters like `max_iterations` and `temperature`.

**Decision trees and conditional routing** use expression syntax following n8n and GitHub Actions conventions (`{{ output.sentiment == 'negative' && output.confidence > 0.8 }}`). Branches specify conditions mapping to next steps, with a default fallback. Airflow's trigger rules (`all_success`, `one_success`, `none_failed`) provide a proven pattern for step preconditions.

**Multi-agent inter-node contracts** define what agents promise to output and what they expect as input. Each agent publishes capability metadata (inspired by A2A Agent Cards) alongside typed input/output schemas. Contracts enable validation at connection time in visual builders and at runtime in orchestrators.

**Quality gates and self-verification loops** specify pre-output validation, confidence checks, and retry/fallback strategies. The retry block draws directly from Temporal's battle-tested model: `initial_interval`, `backoff_coefficient`, `maximum_interval`, `maximum_attempts`, and `non_retryable_errors`. Post-step validation can reference output schemas with `strict: true` (from OpenAI's structured outputs pattern) and custom evaluation criteria.

Here is a representative specification structure:

```markdown
---
spec_version: "1.0"
name: "research-synthesizer"

imports:
  - ref: "./shared/retry-policies.logic.md"
    as: policies
  - ref: "./shared/validation.logic.md"
    as: validation

reasoning:
  strategy: react
  max_iterations: 8

steps:
  gather_sources:
    description: "Collect and evaluate source material"
    output_schema:
      type: object
      required: [sources, quality_scores]
      properties:
        sources: { type: array, minItems: 3 }
        quality_scores: { type: array, items: { type: number, minimum: 0, maximum: 1 } }
    confidence:
      minimum: 0.7
      escalate_below: 0.5
    retry:
      max_attempts: 3
      backoff_coefficient: 2.0
      non_retryable_errors: [AuthenticationError]

  synthesize:
    needs: [gather_sources]
    description: "Synthesize findings into coherent analysis"
    branches:
      - if: "{{ steps.gather_sources.output.sources.length < 3 }}"
        then: expand_search
      - default: true
        then: draft_report
    verification:
      check: "{{ output.word_count > 200 && output.citations.length >= 3 }}"
      on_fail: retry

contracts:
  inputs:
    - name: research_query
      type: string
      required: true
  outputs:
    - name: report
      type: Message
    - name: confidence_score
      type: number
---

# Research Synthesizer — Reasoning Documentation

## Source gathering strategy
When collecting sources, prioritize recency and authority...

## Synthesis approach
Cross-reference claims across minimum three independent sources...
```

This structure composes cleanly with existing .md files: CLAUDE.md defines *who* the agent is, SKILL.md defines *what* it knows, and LOGIC.md defines *how* it thinks. The YAML frontmatter is machine-parseable and schema-validatable; the markdown body provides human-readable reasoning documentation that helps developers understand the agent's cognitive architecture without reading code.

## The market window is open but narrowing fast

The positioning for LOGIC.md is compelling: **it fills the only unstandardized layer in the emerging agent architecture stack**. MCP handles agent-to-tool connectivity (97 million monthly SDK downloads, donated to Linux Foundation with OpenAI and Google as backers). A2A handles agent-to-agent communication (launched by Google with 100+ partners including Salesforce, SAP, AWS). AGENTS.md/CLAUDE.md handles identity and context. SKILL.md handles capabilities. Nothing handles reasoning.

The agent framework ecosystem is massive and growing. LangChain has **115K+ GitHub stars**. AutoGPT has **~178K stars**. CrewAI raised an **$18M Series A** and reports **100K+ agent executions daily** with 150+ enterprise customers. Microsoft merged AutoGen and Semantic Kernel into a unified Agent Framework (GA Q1 2026). The total addressable market for AI agent development tooling ranges from **$400M to $5B by 2030**, with the reasoning configuration niche representing a **$50M–$500M opportunity**.

Enterprise demand is acute. **79% of enterprises** have adopted AI agents in some form, but **only 11% run them in production** — a 68-point gap driven primarily by governance, reproducibility, and standardization challenges. Only 23% have agent-specific security frameworks. The shift from "prompt engineering" to "context engineering" is underway, and LOGIC.md fits squarely in the context engineering paradigm.

The adoption playbook is well-proven. .editorconfig succeeded through vendor-neutrality from day one and plugin-to-native-support adoption. Conventional Commits succeeded through interoperability with existing tooling (SemVer, changelog generation). .cursorrules grew through community template sharing (cursor.directory, awesome-cursorrules). MCP succeeded through timing — arriving exactly when agents needed tool connectivity. The lesson: **vendor-neutral spec + tooling ecosystem + community templates + framework integration = adoption**.

The strongest monetization path follows the open-spec-to-commercial-ecosystem model: publish the spec as open-source (like OpenAPI), build a reference parser/validator and CLI linter, establish a community template marketplace (like cursor.directory for reasoning patterns), then layer enterprise features — hosted management, analytics tracking which reasoning patterns produce best outcomes, compliance/governance ensuring agents follow approved reasoning, and native integration with LangGraph, CrewAI, and Microsoft Agent Framework. Apollo GraphQL reached a **$1.6B valuation** building commercial tools on an open standard. CrewAI hit **$3.2M revenue** by mid-2025 on its enterprise platform alone.

The primary risk is **platform capture** — Anthropic, OpenAI, or Google defining their own reasoning configuration format. The AGENTS.md vs. CLAUDE.md dynamic already illustrates this tension. Mitigation requires speed: publish early, seek Linux Foundation governance, and secure 2–3 framework integration partnerships before incumbents act. A secondary risk is the assumption that frontier models won't need explicit reasoning scaffolds — but enterprise requirements for auditability and reproducibility make this a feature, not a liability.

## Visual agent builders need this most urgently

Research across seven visual builder platforms — Flowise, Langflow, Dify, Rivet, ComfyUI, n8n, and BuildShip — reveals a universal architectural gap: **no platform has a unified reasoning specification layer**. Reasoning configuration scatters across system prompt fields, node parameters, custom code blocks, and tool descriptions.

**Dify** comes closest with its Agent Strategy plugin system — swappable reasoning algorithms (Function Calling, ReAct, CoT, ToT) that plug into Agent nodes via a marketplace. Each strategy plugin has an identity manifest, parameter definitions, and source code location. But the strategy is the *algorithm*, not the *reasoning specification* — it defines "use ReAct" but not "when encountering conflicting data, prefer the more recent source" or "if confidence drops below 0.7, request human review."

The integration architecture for a visual builder like Modular9 should operate at three levels:

**Node-level LOGIC.md** ships with each plugin/node type, defining default reasoning instructions, input/output contracts, constraint rules, and failure modes. The visual builder loads this at node instantiation, pre-populating the reasoning configuration panel. Users can override visually. At runtime, the node's LOGIC.md compiles into the actual system prompt sent to the LLM — a **reasoning middleware layer** that no current platform implements.

**Workflow-level LOGIC.md** sits at the workflow root, defining global reasoning constraints, inter-node data contracts, escalation policies, and cross-cutting concerns. This gets injected as a preamble across all LLM calls in the workflow, ensuring consistent reasoning behavior. The workflow LOGIC.md also specifies execution strategy — max parallelism, fail-fast behavior, overall timeout — borrowing from GitHub Actions' `strategy` block.

**Composition between levels** follows a specificity hierarchy (global → workflow → node), where more specific configurations override more general ones, mirroring CSS cascade or CLAUDE.md's hierarchical loading. ComfyUI's dual-format serialization pattern (visual JSON for the canvas, execution JSON for runtime) suggests maintaining LOGIC.md as a separate artifact from the workflow serialization — version-controlled independently, enabling reasoning changes without workflow edits.

The critical architectural insight from this research: **LOGIC.md should sit as a middleware layer between the system prompt and the user message injection**, not wrap the entire prompt. The system prompt (from CLAUDE.md/AGENTS.md) establishes identity. LOGIC.md injects reasoning structure, decision rules, and quality gates. The user message provides the task. This mirrors how none of the visual builders currently separate these concerns — and why reasoning behavior is so difficult to manage, audit, or reproduce across them.

## Conclusion

LOGIC.md occupies a verified gap in the agent architecture stack — the only layer between identity and capability that lacks a declarative specification standard. The technical design should use YAML-in-markdown format, drawing heavily from GitHub Actions (conditionals, dependencies), Temporal (retry policies), MCP (typed schemas, annotations), and A2A (capability advertisement). The specification must express four reasoning pattern categories: single-agent scaffolds, multi-agent contracts, conditional routing, and quality gates.

The market timing is optimal: enterprises face a 68-point gap between agent adoption and production deployment, driven by exactly the governance and reproducibility problems LOGIC.md solves. The competitive landscape for reasoning specification is **empty** — no direct competitor exists. The technical foundation is sound, drawing from battle-tested patterns across workflow engines, API specifications, and agent frameworks.

Three non-obvious insights emerge from this research. First, the industry trend toward *less* explicit reasoning (Semantic Kernel deprecating planners, DSPy's optimizers auto-tuning prompts) actually *increases* the need for LOGIC.md — as reasoning becomes implicit in frontier models, the need for auditable, enterprise-grade reasoning specifications grows, not shrinks. Second, Dify's Agent Strategy plugin system validates the core architectural concept — pluggable reasoning algorithms per node — but stops short of a portable, declarative specification format. Third, the strongest wedge for adoption is not the open-source spec itself but the **template marketplace** — a cursor.directory-style repository of reasoning patterns that developers can immediately use, building community before framework integration.

The path forward: publish the spec, build the linter, ship the templates, partner with frameworks, and move before the window closes.