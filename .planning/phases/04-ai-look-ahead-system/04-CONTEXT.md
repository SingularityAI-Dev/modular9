# Phase 4: AI Look-Ahead System - Context

**Gathered:** 2026-02-28
**Status:** Ready for planning

<domain>
## Phase Boundary

Data passing between connected nodes is intelligently filtered and schema-normalized by an LLM, visibly reducing noise before it reaches the next specialist agent. Includes LLM-powered inter-node filter with token ceiling, content-hash caching, schema normalization via plugin metadata, per-edge cost visibility in the execution monitor, and click-to-configure edge interaction on the canvas.

</domain>

<decisions>
## Implementation Decisions

### Filter Visibility in Monitor
- Side-by-side diff view in edge cards: raw upstream output on the left, filtered result on the right. Users can see exactly what the filter changed.
- Separate edge cards in the execution monitor timeline, placed between the upstream and downstream node cards. Each edge card is visually distinct with an accent color (indigo/purple) and filter/funnel icon.
- Final result only — no token-by-token streaming for filter calls. The edge card appears with the completed result once the filter finishes. Filter calls are utility work, not something users watch character-by-character.
- Subtle accent color (indigo/purple) + filter/funnel icon distinguishes edge cards from node cards in the timeline. Not a drastically different design — same card structure, just tinted.

### Edge Interaction UX
- Click-to-edit on edge: clicking an edge line on the canvas opens an inline popover with a text area for the filter instruction. Lightweight, stays in the flow.
- Off by default, opt-in: edges pass data raw unless the user clicks and adds a filter instruction. Simple workflows stay simple, no LLM cost on unfiltered edges.
- Inline badge/icon: a small funnel icon appears at the midpoint of edges that have an active filter. Edges without filters have no icon. Clicking the icon opens the config popover.
- Instruction-only popover: text area for the natural language filter instruction + enable/disable toggle. No schema preview or cost estimate in the popover — keep it minimal and fast.

### Caching & Cost Display
- Badge on edge card for cache hits: "Cached" badge + $0.00 cost. Card still appears in the timeline so the user sees data was filtered, just not re-processed.
- Cost displayed in edge card only: each edge card shows token count and estimated cost. The monitor header shows running total including look-ahead costs. No cost figures on the canvas itself.
- Content hash only — no TTL: cache keyed by hash of (upstream output + filter instruction + downstream schema). Identical input always returns cached result. No time-based expiry.
- Cheapest available model powers filter calls: always use the fastest/cheapest model from the user's BYOK keys (e.g., gpt-4o-mini, claude-3-5-haiku). Look-ahead is utility work — speed and cost matter more than quality.

### Schema Mapping Behavior
- Best-effort mapping via LLM: the filter reshapes upstream data to match the downstream node's expected input schema. Missing fields filled with nulls/empty and flagged. No hard failure on mismatch.
- Plugin skill metadata is the schema source: each skill in the plugin spec declares an optional `inputSchema`. If absent, the filter uses a generic "pass relevant context" instruction. No user configuration required.
- Independent filters per edge on fan-out: when a node connects to multiple downstream nodes, each edge gets its own filter call tailored to that specific downstream node's needs.
- Combined single LLM call: user filter instruction and schema normalization are combined into one prompt. Example: "Extract only emails (user instruction), format as {emails: string[]} (schema)". One call does both.

### Claude's Discretion
- Exact LLM prompt template for filter + schema normalization
- Content hash algorithm (SHA-256 vs xxhash)
- Redis key structure for cache entries
- Popover positioning and animation behavior
- Edge icon SVG design and hover states
- How to select "cheapest available model" from user's BYOK keys
- Token cost estimation formula per provider

</decisions>

<specifics>
## Specific Ideas

- The edge popover should feel as lightweight as renaming a file — click, type, done
- Cache hits should be celebrated subtly (fast execution = good UX)
- The diff view in edge cards should use color coding: red for removed content, green for kept/added — like a git diff
- Schema normalization should be invisible to users who don't think about schemas — it just works via plugin metadata

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope

</deferred>

---

*Phase: 04-ai-look-ahead-system*
*Context gathered: 2026-02-28*
