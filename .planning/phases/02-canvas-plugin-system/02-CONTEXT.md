# Phase 2: Canvas, Plugin System, and Workflow Manager - Context

**Gathered:** 2026-02-27
**Status:** Ready for planning

<domain>
## Phase Boundary

Build a visual canvas where users drag specialist nodes from a plugin library, wire them together, configure each node (Plugin/Skill/Model), and save/load their workflows. Execution, LLM calls, and triggers are Phase 3. Look-ahead filtering is Phase 4.

</domain>

<decisions>
## Implementation Decisions

### Node Design
- Plugin/Skill/Model configuration is exposed as **tabs inside the card** — always visible inline on the canvas, no panel/popover required
- Nodes are **compact**: show plugin name + selected skill + selected model; tabs always visible without expanding
- **IN port on the left edge, OUT port on the right edge** — standard left-to-right data flow
- Each plugin has a **color accent + icon** for visual identity (e.g., Marketing = purple, Sales = blue); nodes get a colored header strip or border

### Canvas Look & Feel
- Background is a **dot grid** (small dots on dark background) — modern, technical, not heavy
- Connection edges are **smooth bezier curves** between ports
- Empty canvas state shows **subtle center hint text** ("Drag a plugin from the library to start") with the **plugin library sidebar open by default**
- Nodes **snap to grid** when placed or moved — keeps the canvas tidy automatically

### Plugin Library Sidebar
- **Left slide-out panel**, toggled from a toolbar button — canvas may overlap when open
- Plugins presented as **cards**: colored icon + plugin name + one-line description (scannable, VS Code extension style)
- **Live filter search as you type** — input at top of panel, immediately filters visible plugins, no submit
- Dragging a plugin card onto the canvas: **node snaps to drop position** with the plugin already pre-selected; Skill and Model still require selection

### Workflow Management
- Workflow list lives in the **left sidebar alongside the plugin library** (tabbed or sectioned) — no separate page
- **Save button in top bar** commits current state; **workflow name is inline-editable** in the top bar (click to rename, no modal)
- Opening `/canvas` with no existing workflows: **a fresh untitled workflow is created automatically** — user lands directly on blank canvas
- Workflow duplication via **right-click or 3-dot menu** on the workflow item in the sidebar (also Rename, Delete)

### Claude's Discretion
- Exact spacing, typography, and color values for nodes and canvas elements
- Keyboard shortcut assignments
- Exact toolbar layout and button ordering
- Animation/transition timing for sidebar open/close
- Default grid spacing value for snap-to-grid

</decisions>

<specifics>
## Specific Ideas

- Node cards should feel compact and scannable — user should be able to read a 5-node workflow at a glance without scrolling
- The plugin library panel should feel like VS Code's extensions sidebar: search at top, scrollable card list below
- Sidebar toggle open-by-default on empty canvas is intentional onboarding — close state is remembered after first use (Claude's discretion on persistence)

</specifics>

<deferred>
## Deferred Ideas

- None — discussion stayed within phase scope

</deferred>

---

*Phase: 02-canvas-plugin-system*
*Context gathered: 2026-02-27*
