# Phase 3: Execution Engine, LLM Gateway, and Triggers - Context

**Gathered:** 2026-02-27
**Status:** Ready for planning

<domain>
## Phase Boundary

Users can run a saved workflow and watch it execute node-by-node in real time, with results flowing between specialist agents. Includes queue-backed DAG execution, multi-provider LLM calls (OpenAI + Anthropic via BYOK keys), four trigger types (manual run button, chat prompt, cron schedule, webhook), live execution monitor with SSE streaming, safety limits (token ceiling, time limit), and full run isolation.

</domain>

<decisions>
## Implementation Decisions

### Execution Monitor UX
- Bottom panel that slides up from the canvas, like a terminal/console panel. Canvas stays visible above. Panel can be resized or collapsed.
- Node status shown via glowing/pulsing border animation on the canvas: blue = running, green = complete, red = error. Existing status dot also updates.
- Monitor panel shows a timeline of expandable cards in execution order. Each card shows status icon, node name, and duration. Click to expand for full input/output data.
- Canvas auto-pans to center the currently executing node. User can manually pan to override; auto-follow resumes when the next node starts.

### Trigger Configuration
- Triggers configured via a "Triggers" button in the canvas toolbar that opens a popover/dropdown. Shows configured triggers with add/edit/remove. Stays on the canvas page.
- Cron triggers use preset schedule options (every hour, daily at 9am, weekly Monday, etc.) with an "Advanced" option for raw cron expression input.
- Webhook triggers are minimal: system auto-generates a unique webhook URL and HMAC secret. User copies them out. Just enable/disable and copy credentials.
- Chat triggers use natural language matching — user types a message in chat, system matches it to a workflow based on description/keywords. e.g., "Draft a marketing email" triggers the Marketing workflow.

### Run Behavior & Safety
- On node failure: execution halts at the failed node. Error displayed in monitor panel. User can inspect, fix, and manually retry from the failed node.
- Per-run token ceiling: each workflow run has a configurable max token limit (default e.g., 100k tokens). When reached, execution stops with a clear "limit reached" message. Configurable in workflow settings.
- Manual stop: red "Stop" button appears in toolbar and monitor panel during execution. One-click stop with brief confirmation dialog. Partial results preserved.
- Default 5-minute timeout per workflow run. Configurable per workflow. Prevents forgotten runs from consuming resources indefinitely.

### LLM Response Display
- Real-time streaming: text appears token-by-token in the monitor panel as the LLM generates it. Users see progress happening live (ChatGPT-style).
- Output rendered as formatted markdown (headings, bold, lists, code blocks). Toggle available to view raw text if needed.
- Each node's card in the monitor shows both input (what it received from the previous node) and output (what it produced). Makes the data pipeline visible.
- Per-node token usage and estimated cost displayed on each card. Running total visible in the monitor panel header.

### Claude's Discretion
- Exact animation timing and easing for node glow effects
- Monitor panel default height and resize behavior
- SSE vs WebSocket implementation choice for streaming
- Queue implementation details (in-process vs external)
- Exact natural language matching approach for chat triggers
- Token cost estimation formula per provider

</decisions>

<specifics>
## Specific Ideas

- Monitor panel should feel like a VS Code terminal panel — familiar developer UX, resizable, collapsible
- Node execution cards should be compact by default, expand on click for full detail
- The auto-pan during execution should feel smooth, not jarring — think presentation mode
- Chat trigger matching should be forgiving — partial matches, fuzzy matching on workflow description keywords

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope

</deferred>

---

*Phase: 03-execution-engine-llm-gateway-and-triggers*
*Context gathered: 2026-02-27*
