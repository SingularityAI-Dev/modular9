# Requirements: Modular9

**Defined:** 2026-04-02
**Core Value:** Users can build sophisticated multi-agent AI workflows by wiring together specialist nodes on a visual canvas — without touching code.

## v1.1 Requirements

Requirements for Logic-MD reasoning middleware integration. Each maps to roadmap phases.

### Middleware Engine

- [x] **MW-01**: LogicMiddleware class wraps LLM calls with reasoning scaffold injection via compileStep()
- [x] **MW-02**: Middleware loads node-level LOGIC.md from plugin definitions at execution time
- [x] **MW-03**: Middleware merges workflow-level LOGIC.md with node-level LOGIC.md (node overrides workflow, specificity cascade)
- [x] **MW-04**: Compiled systemPromptSegment is injected between system prompt and user message in agent-runner
- [x] **MW-05**: Middleware validates LLM outputs against contract output schemas post-call
- [x] **MW-06**: Middleware runs quality gate validators using expression engine evaluate()
- [x] **MW-07**: Quality gate failures trigger retry, escalate, or fallback per step config
- [x] **MW-08**: Circuit breaker enforces max retries + cooldown from fallbacks.circuit_breaker config
- [x] **MW-09**: Middleware produces execution trace per run: steps executed, branches taken, confidence scores, gate results, retry attempts

### Plugin SDK

- [x] **SDK-01**: Plugin manifest schema accepts optional `logic` field pointing to a LOGIC.md file
- [x] **SDK-02**: Plugin registry loads and parses LOGIC.md from plugin directory when `logic` field is present
- [x] **SDK-03**: Plugins without a LOGIC.md field continue to work unchanged (backward compatible)
- [x] **SDK-04**: User can provide per-node LOGIC.md overrides that merge on top of plugin defaults at runtime

### Visual Editor

- [x] **VE-01**: Node configuration panel includes a "Logic" tab for LOGIC.md editing
- [x] **VE-02**: Strategy selector dropdown with description tooltips for each reasoning strategy
- [x] **VE-03**: Contract editor with input/output field definitions and type selectors
- [x] **VE-04**: Quality gate builder with expression input and autocomplete for available variables
- [x] **VE-05**: Raw YAML tab with syntax highlighting and live validation against LOGIC.md schema
- [x] **VE-06**: User can import LOGIC.md from file and export current config to file

### Execution Trace

- [x] **TR-01**: Execution trace data (steps, branches, confidence, gates, retries) is emitted as SSE events during run
- [x] **TR-02**: Run inspector displays reasoning trace with step-by-step breakdown per node
- [x] **TR-03**: Trace shows which quality gates passed/failed and what action was taken (retry, escalate, fallback)
- [x] **TR-04**: Trace shows branch decisions taken and alternative branches that were available

## v2 Requirements

Deferred to future release. Tracked but not in current roadmap.

### Advanced Reasoning

- **AR-01**: Multi-step reasoning chains with intermediate tool calls between steps
- **AR-02**: Cross-node reasoning context sharing (node A's reasoning informs node B's strategy)
- **AR-03**: Adaptive strategy selection based on input complexity scoring

## Out of Scope

| Feature | Reason |
|---------|--------|
| New reasoning strategies beyond what @logic-md/core supports | Compiler already defines the strategy set — extend in core, not Modular9 |
| LOGIC.md marketplace / sharing | No plugin marketplace exists yet — prerequisite missing |
| LLM-based contract validation | Must be < 50ms — pure schema comparison only |
| Modifying @logic-md/core compiler code | Core is a separate package — reuse as-is |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| MW-01 | Phase 8 | Complete |
| MW-02 | Phase 8 | Complete |
| MW-03 | Phase 8 | Complete |
| MW-04 | Phase 8 | Complete |
| MW-05 | Phase 9 | Complete |
| MW-06 | Phase 9 | Complete |
| MW-07 | Phase 9 | Complete |
| MW-08 | Phase 9 | Complete |
| MW-09 | Phase 11 | Complete |
| SDK-01 | Phase 8 | Complete |
| SDK-02 | Phase 8 | Complete |
| SDK-03 | Phase 8 | Complete |
| SDK-04 | Phase 8 | Complete |
| VE-01 | Phase 10 | Complete |
| VE-02 | Phase 10 | Complete |
| VE-03 | Phase 10 | Complete |
| VE-04 | Phase 10 | Complete |
| VE-05 | Phase 10 | Complete |
| VE-06 | Phase 10 | Complete |
| TR-01 | Phase 11 | Complete |
| TR-02 | Phase 11 | Complete |
| TR-03 | Phase 11 | Complete |
| TR-04 | Phase 11 | Complete |

**Coverage:**
- v1.1 requirements: 23 total
- Mapped to phases: 23
- Unmapped: 0

---
*Requirements defined: 2026-04-02*
*Last updated: 2026-04-02 — all 23 requirements mapped to Phases 8-11*
