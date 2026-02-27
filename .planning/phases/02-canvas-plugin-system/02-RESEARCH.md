# Phase 2: Canvas, Plugin System, and Workflow Manager - Research

**Researched:** 2026-02-27
**Domain:** React Flow canvas, plugin filesystem registry, Zustand state management, Drizzle workflow persistence
**Confidence:** HIGH (core libraries), MEDIUM (plugin schema design)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Node Design**
- Plugin/Skill/Model configuration is exposed as **tabs inside the card** — always visible inline on the canvas, no panel/popover required
- Nodes are **compact**: show plugin name + selected skill + selected model; tabs always visible without expanding
- **IN port on the left edge, OUT port on the right edge** — standard left-to-right data flow
- Each plugin has a **color accent + icon** for visual identity (e.g., Marketing = purple, Sales = blue); nodes get a colored header strip or border

**Canvas Look & Feel**
- Background is a **dot grid** (small dots on dark background) — modern, technical, not heavy
- Connection edges are **smooth bezier curves** between ports
- Empty canvas state shows **subtle center hint text** ("Drag a plugin from the library to start") with the **plugin library sidebar open by default**
- Nodes **snap to grid** when placed or moved — keeps the canvas tidy automatically

**Plugin Library Sidebar**
- **Left slide-out panel**, toggled from a toolbar button — canvas may overlap when open
- Plugins presented as **cards**: colored icon + plugin name + one-line description (scannable, VS Code extension style)
- **Live filter search as you type** — input at top of panel, immediately filters visible plugins, no submit
- Dragging a plugin card onto the canvas: **node snaps to drop position** with the plugin already pre-selected; Skill and Model still require selection

**Workflow Management**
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

### Deferred Ideas (OUT OF SCOPE)
- None — discussion stayed within phase scope
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| CANV-01 | User can drag and drop specialist nodes onto a visual canvas | React Flow drag-and-drop with `useReactFlow().screenToFlowPosition` + Pointer Events API |
| CANV-02 | Canvas defaults to linear left-to-right layout with support for branching paths | React Flow default layout; `Handle` with `Position.Left`/`Position.Right` enforces LTR flow |
| CANV-03 | User can wire nodes together by connecting output port to input port | React Flow `Handle` component with `type="source"` / `type="target"` + `onConnect` callback |
| CANV-04 | User can delete nodes and connections from the canvas | React Flow built-in keyboard `Delete`/`Backspace` + `onNodesDelete` / `onEdgesDelete` callbacks |
| CANV-05 | Canvas remains performant with 30+ nodes (React.memo, selective state) | Zustand store for nodes/edges, `React.memo` on custom nodes, `useCallback` for handlers, `nodeTypes` defined outside component |
| CANV-06 | User can zoom, pan, and navigate the canvas fluidly | Built-in React Flow Controls component; `fitView` on load |
| NODE-01 | Each node displays a Plugin selector tab to choose the domain specialist | shadcn `Tabs` inside custom node component with `nodrag` class on interactive elements |
| NODE-02 | Each node displays a Skill selector tab showing available skills for the chosen plugin | shadcn `Select` inside node Tabs; skills derived from selected plugin data |
| NODE-03 | Each node displays a Model selector tab to choose which LLM (from BYOK settings) | shadcn `Select` inside node Tabs; model list from user's stored credentials |
| NODE-04 | Each node has a JSON button for advanced plugin/skill configuration editing | Button inside node with `nodrag` class; opens a dialog (deferred to v2 per REQUIREMENTS.md ADVF-01) |
| NODE-05 | Each node has a settings gear for advanced configuration | Gear icon button inside node with `nodrag` class |
| NODE-06 | Each node visually shows IN/OUT ports for data flow | `Handle type="target" position={Position.Left}` and `Handle type="source" position={Position.Right}` |
| NODE-07 | Each node displays its execution status in real-time (pending, running, complete, error) | Status field in node `data`; color-coded border/badge on node component (wired in Phase 3) |
| PLUG-01 | Plugins are defined as markdown + JSON files (skills, commands, MCP connectors) | Filesystem directory per plugin: `plugin.json` + `skills/` directory with `.md` files |
| PLUG-02 | Plugin manifests (plugin.json) are Zod-validated at load time with unknown key rejection | `z.object({...}).strict()` (Zod v4: `z.strictObject({...})`) rejects unknown keys |
| PLUG-03 | Plugin registry loads plugins from filesystem and serves metadata via API | Next.js Route Handler using `fs.promises` + `process.cwd()` + manual directory traversal |
| PLUG-04 | Plugin skills are loaded as system prompt context for the AI agent (not executed as code) | Skills stored as `string` fields in node data; Agent Runner (Phase 3) reads them as strings |
| PLUG-05 | Plugin MCP connectors declared in .mcp.json spawn per-execution MCP clients with user credentials | `.mcp.json` field in `plugin.json`; client lifecycle is Phase 3 concern |
| MPLG-01 | Marketing plugin ships with content drafting, campaign planning, brand review, SEO audit skills | 4 markdown skill files under `plugins/marketing/skills/` |
| MPLG-02 | Sales plugin ships with prospecting, call prep, deal management, follow-up skills | 4 markdown skill files under `plugins/sales/skills/` |
| MPLG-03 | Data Analyst plugin ships with query writing, data profiling, visualization, validation skills | 4 markdown skill files under `plugins/data-analyst/skills/` |
| MPLG-04 | Productivity plugin ships with task management, workplace memory, morning sync skills | 3+ markdown skill files under `plugins/productivity/skills/` |
| MPLG-05 | Each MVP plugin includes pre-wired MCP connector declarations for its domain tools | `.mcp.json` key in each `plugin.json` with tool server stubs |
| PLIB-01 | User can browse available plugins in a sidebar library panel | React state + plugin API response; sidebar toggle with `useState` |
| PLIB-02 | User can search plugins by name or domain | Client-side `useMemo` filter over plugins array; no server roundtrip needed |
| PLIB-03 | User can drag a plugin from the sidebar onto the canvas to create a new node | Pointer Events drag pattern: `onPointerDown` → `setPointerCapture` → `pointerup` + `screenToFlowPosition` |
| WFLW-01 | User can save a workflow (nodes, edges, configurations) to their account | Server action: Drizzle `onConflictDoUpdate` upsert into `workflows.canvas` JSONB column |
| WFLW-02 | User can load a previously saved workflow | Server action + GET route: read `workflows` for user, hydrate React Flow state |
| WFLW-03 | User can duplicate an existing workflow | Server action: insert new workflow copying canvas JSONB with new name |
</phase_requirements>

---

## Summary

Phase 2 builds the entire interactive canvas experience on top of the Phase 1 foundation. The core technology is **@xyflow/react** (React Flow v12), which is the industry standard for node-based UIs in React and is used in production by Stripe and Typeform. React Flow is React 19 and Tailwind 4 compatible and ships with everything needed: drag-and-drop, snap-to-grid, bezier edges, Background (dots), Controls, and performant node rendering.

The **canvas state** (nodes + edges) is managed by **Zustand** — which React Flow uses internally and recommends for performance-sensitive applications. Zustand's selective subscriptions prevent the re-render cascade that useState or Context would cause when 30+ nodes are being dragged. Workflow persistence is a simple Drizzle `onConflictDoUpdate` upsert into the existing `workflows.canvas` JSONB column already in the Phase 1 schema.

The **plugin system** is a custom filesystem-based registry: each plugin is a directory under `src/plugins/` containing a `plugin.json` (Zod-validated at load) and a `skills/` subdirectory of markdown files. A Next.js Route Handler reads this directory tree at runtime using `fs.promises` + `process.cwd()`, validates manifests, and serves plugin metadata to the client. The sidebar drag-to-canvas flow uses React Flow's official Pointer Events pattern (`onPointerDown` → `setPointerCapture` → `screenToFlowPosition` on drop).

**Primary recommendation:** Install `@xyflow/react` + `zustand`, build a single Zustand store for canvas state, implement custom node with shadcn Tabs for Plugin/Skill/Model, and build the plugin registry as a Route Handler reading from `src/plugins/`. The existing `workflows` DB table is already structured for Phase 2 — only the `canvas` JSONB column needs to be populated.

---

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@xyflow/react` | ^12.10.1 | Node-based canvas: drag, connect, pan/zoom, edges | Industry standard; used by Stripe/Typeform; React 19 + Tailwind 4 compatible; official shadcn integration |
| `zustand` | ^5.x | Canvas state management (nodes, edges, workflow metadata) | React Flow internally uses Zustand; prevents re-render cascade with 30+ nodes; selective subscriptions |
| `zod` | ^4.3.6 (already installed) | Plugin manifest validation at load time | Already in project; `z.strictObject()` rejects unknown keys per PLUG-02 requirement |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| shadcn `Tabs` | (already in project) | Inline Plugin/Skill/Model tabs inside each node | NODE-01/02/03 — always visible inline per locked decision |
| shadcn `Select` | (already in project) | Dropdown for skill and model selection inside node Tabs | NODE-02/03 |
| shadcn `Input` | (already in project) | Live-filter search in plugin library sidebar | PLIB-02 |
| `lucide-react` | ^0.575.0 (already installed) | Plugin icons and node action buttons | Visual identity per locked decision |
| Node.js `fs.promises` | built-in | Read plugin directory tree at runtime in Route Handler | PLUG-03 — no extra dependency needed |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `@xyflow/react` | `reactflow` (v11) | v11 is deprecated; v12 (`@xyflow/react`) is the current package name |
| `@xyflow/react` | Custom SVG canvas | 6+ months of edge cases (hit testing, viewport math, handle connections) — pointless when React Flow exists |
| Zustand | `useState` / Context | With 30+ nodes, every drag event re-renders all subscribers — fails CANV-05 |
| Zustand | Redux / Jotai | Zustand is explicitly recommended by React Flow docs; simpler API for this use case |
| fs.promises + Route Handler | External plugin registry service | Overkill for Phase 2; filesystem is sufficient and avoids network hop |

**Installation:**
```bash
npm install @xyflow/react zustand
```

Shadcn Tabs (if not yet added):
```bash
npx shadcn@latest add tabs
```

React Flow BaseNode (optional, from React Flow UI):
```bash
npx shadcn@latest add https://ui.reactflow.dev/base-node
```

---

## Architecture Patterns

### Recommended Project Structure

```
src/
├── app/
│   ├── (platform)/
│   │   └── canvas/
│   │       └── page.tsx              # Canvas page — 'use client', renders CanvasShell
│   └── api/
│       └── plugins/
│           └── route.ts              # GET: reads plugin registry, validates, returns JSON
├── components/
│   ├── canvas/
│   │   ├── canvas-shell.tsx          # ReactFlow + ReactFlowProvider wrapper
│   │   ├── canvas-toolbar.tsx        # Top toolbar: workflow name (inline edit), Save, sidebar toggle
│   │   ├── canvas-sidebar.tsx        # Left slide-out: Tabs[Plugin Library | Workflows]
│   │   ├── plugin-library.tsx        # Plugin cards + search filter
│   │   ├── workflow-list.tsx         # Saved workflow list + 3-dot menus
│   │   ├── nodes/
│   │   │   └── specialist-node.tsx   # Custom node: colored header, Tabs[Plugin|Skill|Model], Handles
│   │   └── edges/
│   │       └── default-edge.tsx      # Bezier edge (may use React Flow default)
│   └── shell/
│       ├── sidebar.tsx               # Existing — update placeholder nav items
│       └── top-bar.tsx               # Existing — will gain workflow name + save button
├── lib/
│   ├── canvas/
│   │   └── store.ts                  # Zustand store: nodes, edges, workflow metadata, actions
│   └── plugins/
│       └── registry.ts               # Server-side: readPlugins(), validateManifest() with Zod
├── actions/
│   └── workflows.ts                  # Server actions: saveWorkflow, loadWorkflow, duplicateWorkflow
├── types/
│   └── plugin.ts                     # PluginManifest, SkillDefinition TypeScript types
└── plugins/                          # Plugin data directory (filesystem source of truth)
    ├── marketing/
    │   ├── plugin.json
    │   └── skills/
    │       ├── content-drafting.md
    │       ├── campaign-planning.md
    │       ├── brand-review.md
    │       └── seo-audit.md
    ├── sales/
    │   ├── plugin.json
    │   └── skills/
    │       ├── prospecting.md
    │       ├── call-prep.md
    │       ├── deal-management.md
    │       └── follow-up.md
    ├── data-analyst/
    │   ├── plugin.json
    │   └── skills/
    │       ├── query-writing.md
    │       ├── data-profiling.md
    │       ├── visualization.md
    │       └── validation.md
    └── productivity/
        ├── plugin.json
        └── skills/
            ├── task-management.md
            ├── workplace-memory.md
            └── morning-sync.md
```

### Pattern 1: Zustand Canvas Store

**What:** Single Zustand store owns all canvas state (nodes, edges, current workflow metadata). React Flow reads from and writes back to the store via `applyNodeChanges` / `applyEdgeChanges`.

**When to use:** Always — avoids useState performance problems with 30+ interactive nodes.

**Example:**
```typescript
// Source: https://reactflow.dev/learn/advanced-use/state-management
import { create } from 'zustand'
import { applyNodeChanges, applyEdgeChanges, addEdge } from '@xyflow/react'
import type { Node, Edge, OnNodesChange, OnEdgesChange, OnConnect } from '@xyflow/react'

interface WorkflowMeta {
  id: string | null
  name: string
  isDirty: boolean
}

interface CanvasStore {
  nodes: Node[]
  edges: Edge[]
  workflow: WorkflowMeta
  onNodesChange: OnNodesChange
  onEdgesChange: OnEdgesChange
  onConnect: OnConnect
  setNodes: (nodes: Node[]) => void
  setEdges: (edges: Edge[]) => void
  setWorkflowName: (name: string) => void
  setWorkflowId: (id: string) => void
  markDirty: () => void
  markClean: () => void
}

export const useCanvasStore = create<CanvasStore>((set, get) => ({
  nodes: [],
  edges: [],
  workflow: { id: null, name: 'Untitled Workflow', isDirty: false },
  onNodesChange: (changes) =>
    set({ nodes: applyNodeChanges(changes, get().nodes), workflow: { ...get().workflow, isDirty: true } }),
  onEdgesChange: (changes) =>
    set({ edges: applyEdgeChanges(changes, get().edges), workflow: { ...get().workflow, isDirty: true } }),
  onConnect: (connection) =>
    set({ edges: addEdge(connection, get().edges), workflow: { ...get().workflow, isDirty: true } }),
  setNodes: (nodes) => set({ nodes }),
  setEdges: (edges) => set({ edges }),
  setWorkflowName: (name) => set((s) => ({ workflow: { ...s.workflow, name, isDirty: true } })),
  setWorkflowId: (id) => set((s) => ({ workflow: { ...s.workflow, id } })),
  markDirty: () => set((s) => ({ workflow: { ...s.workflow, isDirty: true } })),
  markClean: () => set((s) => ({ workflow: { ...s.workflow, isDirty: false } })),
}))
```

### Pattern 2: React Flow Canvas Setup

**What:** The `ReactFlowProvider` wraps the canvas so hooks like `useReactFlow()` work in child components. The `ReactFlow` component receives props from the Zustand store.

**When to use:** Every time — hooks like `useReactFlow()` (needed for `screenToFlowPosition` in drag-drop) require this provider.

**Example:**
```typescript
// Source: https://reactflow.dev/learn
'use client'
import { ReactFlow, ReactFlowProvider, Background, Controls, BackgroundVariant } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { useCanvasStore } from '@/lib/canvas/store'
import { SpecialistNode } from './nodes/specialist-node'
import { shallow } from 'zustand/shallow'

// CRITICAL: defined outside component to prevent re-render on every render
const nodeTypes = { specialist: SpecialistNode }

export function CanvasShell() {
  const { nodes, edges, onNodesChange, onEdgesChange, onConnect } = useCanvasStore(
    (s) => ({ nodes: s.nodes, edges: s.edges, onNodesChange: s.onNodesChange, onEdgesChange: s.onEdgesChange, onConnect: s.onConnect }),
    shallow
  )
  return (
    <ReactFlowProvider>
      <div className="h-full w-full">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          nodeTypes={nodeTypes}
          snapToGrid
          snapGrid={[16, 16]}
          defaultEdgeOptions={{ type: 'smoothstep' }}
          colorMode="dark"
          fitView
        >
          <Background variant={BackgroundVariant.Dots} gap={16} size={1} />
          <Controls />
        </ReactFlow>
      </div>
    </ReactFlowProvider>
  )
}
```

### Pattern 3: Drag from Sidebar to Canvas

**What:** Uses Pointer Events API (not HTML5 Drag API) for cross-device support. On `pointerdown`, capture pointer. On `pointerup` over the canvas, convert screen coordinates to flow coordinates and create a node.

**When to use:** PLIB-03 — dragging plugin cards onto canvas.

**Example:**
```typescript
// Source: https://reactflow.dev/examples/interaction/drag-and-drop
// In PluginCard component:
import { useReactFlow } from '@xyflow/react'
import { useCanvasStore } from '@/lib/canvas/store'

function PluginCard({ plugin }: { plugin: PluginManifest }) {
  const { screenToFlowPosition } = useReactFlow()
  const { setNodes } = useCanvasStore()

  const onPointerDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    // store draggedPlugin in ref or context
  }

  const onPointerUp = (e: React.PointerEvent) => {
    const position = screenToFlowPosition({ x: e.clientX, y: e.clientY })
    const snapped = { x: Math.round(position.x / 16) * 16, y: Math.round(position.y / 16) * 16 }
    const newNode = {
      id: crypto.randomUUID(),
      type: 'specialist',
      position: snapped,
      data: { pluginId: plugin.id, pluginName: plugin.name, skill: null, model: null }
    }
    setNodes([...currentNodes, newNode])
  }

  return (
    <div onPointerDown={onPointerDown} onPointerUp={onPointerUp} className="cursor-grab ...">
      {/* card content */}
    </div>
  )
}
```

**Note:** `useReactFlow()` requires the component to be inside `<ReactFlowProvider>`. The plugin library sidebar needs to be rendered inside the provider boundary or the provider must wrap the entire canvas page layout.

### Pattern 4: Custom Specialist Node with Inline Tabs

**What:** A React component rendered by React Flow at each node position. Uses shadcn `Tabs` for Plugin/Skill/Model selection. Handle components at left (IN) and right (OUT) edges. `nodrag` class on all interactive elements.

**When to use:** NODE-01 through NODE-06.

**Example:**
```typescript
// Source: https://reactflow.dev/learn/customization/custom-nodes
import { memo } from 'react'
import { Handle, Position } from '@xyflow/react'
import type { NodeProps } from '@xyflow/react'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Select, SelectTrigger, SelectContent, SelectItem } from '@/components/ui/select'

interface SpecialistNodeData {
  pluginId: string | null
  pluginName: string | null
  pluginColor: string
  skill: string | null
  model: string | null
  status: 'idle' | 'pending' | 'running' | 'complete' | 'error'
}

export const SpecialistNode = memo(({ data, selected }: NodeProps<SpecialistNodeData>) => {
  return (
    <div className={`w-64 rounded-lg border bg-card shadow-sm ${selected ? 'ring-2 ring-ring' : ''}`}>
      {/* Colored header strip */}
      <div
        className="h-2 rounded-t-lg"
        style={{ backgroundColor: data.pluginColor || '#6366f1' }}
      />
      <div className="p-3">
        <Tabs defaultValue="plugin" className="nodrag">
          <TabsList className="h-7 text-xs">
            <TabsTrigger value="plugin" className="text-xs px-2">Plugin</TabsTrigger>
            <TabsTrigger value="skill" className="text-xs px-2">Skill</TabsTrigger>
            <TabsTrigger value="model" className="text-xs px-2">Model</TabsTrigger>
          </TabsList>
          <TabsContent value="plugin">
            {/* Plugin selector */}
          </TabsContent>
          <TabsContent value="skill">
            {/* Skill selector */}
          </TabsContent>
          <TabsContent value="model">
            {/* Model selector */}
          </TabsContent>
        </Tabs>
      </div>
      <Handle type="target" position={Position.Left} id="in" />
      <Handle type="source" position={Position.Right} id="out" />
    </div>
  )
})
SpecialistNode.displayName = 'SpecialistNode'
```

### Pattern 5: Plugin Manifest Schema (Zod v4)

**What:** Each `plugin.json` is validated with a strict Zod schema at registry load time. Unknown keys are rejected (PLUG-02 requirement).

**When to use:** Every plugin load — `strictObject` mode enforces manifest contract.

**Example:**
```typescript
// Source: Zod v4 docs https://zod.dev/api
import { z } from 'zod'

export const PluginManifestSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  icon: z.string(),        // lucide icon name or emoji
  color: z.string(),       // hex color
  skills: z.array(z.string()),  // list of skill file names (without .md)
  mcp: z.array(z.object({
    name: z.string(),
    server: z.string(),
  })).optional(),
})

export type PluginManifest = z.infer<typeof PluginManifestSchema>
```

Note: Zod v4 uses `z.strictObject()` — in Zod v3 this was `.strict()` on a z.object(). Project uses Zod v4 (see package.json `"zod": "^4.3.6"`).

### Pattern 6: Plugin Registry Route Handler

**What:** Server-side filesystem scan returning validated plugin manifests. Runs at request time in the App Router Route Handler.

**When to use:** GET /api/plugins — called once on canvas page load.

**Example:**
```typescript
// Source: https://vercel.com/kb/guide/loading-static-file-nextjs-api-route
// src/app/api/plugins/route.ts
import { promises as fs } from 'fs'
import path from 'path'
import { NextResponse } from 'next/server'
import { PluginManifestSchema } from '@/types/plugin'

export async function GET() {
  const pluginsDir = path.join(process.cwd(), 'src/plugins')
  const entries = await fs.readdir(pluginsDir, { withFileTypes: true })
  const plugins = []

  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    try {
      const manifestPath = path.join(pluginsDir, entry.name, 'plugin.json')
      const raw = JSON.parse(await fs.readFile(manifestPath, 'utf8'))
      const manifest = PluginManifestSchema.parse(raw) // throws ZodError if invalid
      plugins.push(manifest)
    } catch (err) {
      console.error(`Failed to load plugin ${entry.name}:`, err)
      // skip invalid plugins — don't crash the registry
    }
  }

  return NextResponse.json(plugins)
}
```

**Important:** For Docker/production deployment, the plugins directory must be included in the build trace. Add to `next.config.ts`:
```typescript
const nextConfig = {
  experimental: {
    outputFileTracingIncludes: {
      '/api/plugins': ['./src/plugins/**/*'],
    },
  },
}
```

### Pattern 7: Workflow Save/Load Server Actions

**What:** Server actions using Drizzle `onConflictDoUpdate` upsert. The `workflows.canvas` JSONB column (already in schema) stores `{ nodes, edges }`.

**When to use:** WFLW-01/02/03.

**Example:**
```typescript
// src/actions/workflows.ts
'use server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { workflows } from '@/lib/db/schema'
import { eq, and } from 'drizzle-orm'

export async function saveWorkflow(
  workflowId: string | null,
  name: string,
  canvas: { nodes: unknown[]; edges: unknown[] }
) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  if (workflowId) {
    // update existing
    await db.update(workflows)
      .set({ name, canvas, updatedAt: new Date() })
      .where(and(eq(workflows.id, workflowId), eq(workflows.userId, session.user.id)))
    return workflowId
  } else {
    // create new
    const [created] = await db.insert(workflows)
      .values({ userId: session.user.id, name, canvas })
      .returning({ id: workflows.id })
    return created.id
  }
}

export async function getUserWorkflows() {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')
  return db.select({ id: workflows.id, name: workflows.name, updatedAt: workflows.updatedAt })
    .from(workflows)
    .where(eq(workflows.userId, session.user.id))
}

export async function duplicateWorkflow(workflowId: string) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')
  const [source] = await db.select().from(workflows)
    .where(and(eq(workflows.id, workflowId), eq(workflows.userId, session.user.id)))
  if (!source) throw new Error('Not found')
  const [copy] = await db.insert(workflows)
    .values({ userId: session.user.id, name: `${source.name} (copy)`, canvas: source.canvas })
    .returning({ id: workflows.id })
  return copy.id
}
```

### Anti-Patterns to Avoid

- **`nodeTypes` defined inside a component:** Causes a new object reference on every render, triggering a React Flow warning and forcing all nodes to re-mount. Always define `nodeTypes` at module scope or memoize with `useMemo`.
- **Using `useNodes()` in components that don't need every node:** This hook subscribes to the entire nodes array. Any node drag re-renders every subscriber. Use targeted Zustand selectors instead.
- **Canvas page without `ReactFlowProvider` wrapping:** `useReactFlow()` (needed for `screenToFlowPosition`) will throw if called outside the provider. The provider must wrap the sidebar too if it contains drag logic.
- **Calling `fs` in client components:** Plugin registry must run only in Route Handlers or Server Components (never in `'use client'` files).
- **Storing `canvas` JSONB as a serialized string inside a string:** Drizzle's `jsonb()` column handles JSON serialization — pass the object directly, don't `JSON.stringify()` before inserting.
- **Using Zod v3 `.strict()` syntax in a Zod v4 project:** The project uses Zod v4 (`"zod": "^4.3.6"`). In v4, the correct method is `z.strictObject({...})` not `z.object({...}).strict()`.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Node canvas with pan/zoom | Custom SVG viewport | `@xyflow/react` | Hit testing, viewport transforms, handle connection math are all edge-case-heavy |
| Drag-from-sidebar coordinates | Custom coordinate math | `useReactFlow().screenToFlowPosition` | Accounts for zoom level, pan offset, and viewport transform |
| Node connection validation | Custom edge drawing | React Flow `onConnect` + `isValidConnection` | Handles all pointer events, ghost edge rendering, and connect callbacks |
| Background dot pattern | Custom SVG pattern | `<Background variant={BackgroundVariant.Dots} />` | Already built, properly scaled with zoom |
| Canvas controls (zoom in/out/fit) | Custom buttons | `<Controls />` component | Built-in, accessible, theme-aware |
| Node selection + multi-select | Custom mouse event tracking | Built-in React Flow selection | Shift+click, rubber-band select, keyboard nav all work out of box |
| Schema validation for plugins | Custom JSON validator | `z.strictObject()` | Zod v4 already in project; unknown key rejection is one method call |

**Key insight:** React Flow solves 6-12 months of canvas engineering work. Any custom canvas implementation would miss dozens of edge cases (touch events, zoom-dependent coordinate math, handle connection snapping, edge path recalculation on node move).

---

## Common Pitfalls

### Pitfall 1: ReactFlowProvider scope too narrow
**What goes wrong:** `useReactFlow()` is called in the plugin library sidebar but `ReactFlowProvider` only wraps the canvas `<div>`. Hook throws: "Seems like you have not used zustand provider as an ancestor."
**Why it happens:** The sidebar drag logic needs `screenToFlowPosition` which requires provider context. The sidebar is rendered outside the canvas div.
**How to avoid:** Wrap the entire canvas page (or its layout) in `ReactFlowProvider` — including the sidebar. The provider has no visual output so it can wrap the full page layout safely.
**Warning signs:** "Seems like you have not used zustand provider as an ancestor" error in console.

### Pitfall 2: nodeTypes recreated on every render
**What goes wrong:** React Flow logs "It looks like you have created a new nodeTypes object" and nodes briefly unmount/remount on each state change.
**Why it happens:** `const nodeTypes = { specialist: SpecialistNode }` defined inside the component body gets a new object reference every render.
**How to avoid:** Define `nodeTypes` at module scope (outside the component function), or use `useMemo` with an empty dependency array.
**Warning signs:** React Flow warning in console; nodes flicker during drag.

### Pitfall 3: Next.js fs access in 'use client' components
**What goes wrong:** `TypeError: fs.promises is not a function` or build error about server-only modules in client bundles.
**Why it happens:** `fs` is a Node.js built-in — only available server-side. Plugin registry must live in Route Handlers or Server Components.
**How to avoid:** Keep `src/lib/plugins/registry.ts` as a server-only module; never import it in a `'use client'` component. The canvas fetches plugins via `fetch('/api/plugins')`.
**Warning signs:** Build error referencing `fs` or `path` in client bundle.

### Pitfall 4: Plugin files missing from production Docker build
**What goes wrong:** `ENOENT: no such file or directory` when reading `src/plugins/` in production. Works in development, fails after `npm run build`.
**Why it happens:** Next.js output file tracing only includes files that are statically `import`ed or explicitly configured. Dynamically read directories are not traced automatically.
**How to avoid:** Add `outputFileTracingIncludes` in `next.config.ts` to include `./src/plugins/**/*` for the `/api/plugins` route.
**Warning signs:** 500 errors on `/api/plugins` in production but not development.

### Pitfall 5: Zustand `isDirty` state causing excessive save prompts
**What goes wrong:** Every node drag marks the workflow dirty, prompting the user to save too frequently or auto-saving on every move (expensive DB writes).
**Why it happens:** `onNodesChange` fires continuously during drag (position updates).
**How to avoid:** Distinguish between `dragstart`/`dragend` (meaningful changes) vs. continuous drag position events. Only set `isDirty = true` on `onNodeDragStop` and `onEdgeChange` events that represent committed changes. Or debounce auto-save with a 2-second delay.
**Warning signs:** DB write on every pointer move during node drag.

### Pitfall 6: shadcn Tabs drag conflict inside nodes
**What goes wrong:** Clicking a Tab trigger causes the entire node to start dragging instead of switching tabs.
**Why it happens:** React Flow intercepts pointer events on all node children for drag initiation.
**How to avoid:** Add the `nodrag` CSS class to the `Tabs` container and all interactive elements (Select, Input, Button) inside the node. React Flow's drag handler skips elements with `nodrag`.
**Warning signs:** Tabs don't switch; clicking them starts node drag instead.

### Pitfall 7: Zod v3 vs v4 strict mode API mismatch
**What goes wrong:** `z.object({...}).strict()` fails to reject unknown keys or TypeScript type errors appear.
**Why it happens:** The project uses Zod v4 (`^4.3.6`). In Zod v4, the API changed: `z.object({}).strict()` is no longer the way; use `z.strictObject({})` instead.
**How to avoid:** Always use `z.strictObject({...})` in this project for unknown-key-rejection schemas.
**Warning signs:** Extra keys in plugin.json not rejected during validation.

---

## Code Examples

### ReactFlow import and stylesheet (CRITICAL)
```typescript
// Source: https://reactflow.dev/learn/getting-started/installation-and-requirements
// Must import stylesheet — React Flow will not render correctly without it
// In globals.css (import before tailwindcss, or as separate import in layout):
// @import '@xyflow/react/dist/style.css';
// OR in the component file:
import '@xyflow/react/dist/style.css'
import { ReactFlow, Background, Controls, BackgroundVariant } from '@xyflow/react'
```

### Handle component for IN/OUT ports
```typescript
// Source: https://reactflow.dev/api-reference/components/handle
import { Handle, Position } from '@xyflow/react'

// IN port — left edge
<Handle type="target" position={Position.Left} id="in" />

// OUT port — right edge
<Handle type="source" position={Position.Right} id="out" />
```

### Background dots configuration
```typescript
// Source: https://reactflow.dev/api-reference/components/background
import { Background, BackgroundVariant } from '@xyflow/react'

<Background
  variant={BackgroundVariant.Dots}
  gap={16}       // spacing between dots (px)
  size={1}       // dot radius (px)
  color="#334155" // dot color — slate-700 works on dark background
/>
```

### Snap to grid
```typescript
// Source: https://reactflow.dev/api-reference/types/snap-grid
<ReactFlow
  snapToGrid
  snapGrid={[16, 16]}  // x and y snap interval in pixels
  ...
/>
```

### Drizzle upsert workflow canvas
```typescript
// Source: https://orm.drizzle.team/docs/insert
await db.update(workflows)
  .set({ name, canvas: canvasState, updatedAt: new Date() })
  .where(and(eq(workflows.id, workflowId), eq(workflows.userId, userId)))
```

### Inline workflow name editing in TopBar
```typescript
// useOptimistic for immediate UI feedback while server action runs
// Source: https://react.dev/reference/react/useOptimistic
const [optimisticName, setOptimisticName] = useOptimistic(workflowName)

// Click to edit pattern: show <input> when isEditing, <span> when not
const [isEditing, setIsEditing] = useState(false)
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `reactflow` npm package | `@xyflow/react` npm package | React Flow v12 (2023) | Different import: `import { ReactFlow } from '@xyflow/react'` |
| `z.object({}).strict()` | `z.strictObject({})` | Zod v4 (2024) | Must use new API for unknown key rejection |
| `import '@reactflow/core/dist/style.css'` | `import '@xyflow/react/dist/style.css'` | React Flow v12 | New stylesheet path |
| React Flow `flowInstance.project()` | `useReactFlow().screenToFlowPosition()` | React Flow v12 | New API name for screen-to-flow coordinate conversion |
| React Flow default edges `type: 'default'` | Use `type: 'smoothstep'` for clean bezier look | UI convention | Smoothstep gives cleaner right-angle curves; `default` gives pure bezier |

**Deprecated/outdated:**
- `reactflow` (old npm package): deprecated, use `@xyflow/react` instead
- `flowInstance.project()`: replaced by `useReactFlow().screenToFlowPosition()`
- `z.object({}).strict()` in Zod v4: use `z.strictObject({})` instead

---

## Open Questions

1. **Plugin file location: `src/plugins/` vs project root `plugins/`**
   - What we know: `process.cwd()` returns the project root in Next.js. Both locations technically work.
   - What's unclear: Docker `WORKDIR` and Next.js output tracing behavior differs between `src/` subdirectories and project root.
   - Recommendation: Use `src/plugins/` (colocated with source, easier to trace). Configure `outputFileTracingIncludes` targeting `./src/plugins/**/*`.

2. **Skill markdown content: raw string vs parsed sections**
   - What we know: PLUG-04 says skills are loaded as system prompt context (strings). The markdown content is the prompt text.
   - What's unclear: Whether skill files need frontmatter (for name/description metadata) or just raw prompt text.
   - Recommendation: Use YAML frontmatter for `name` + `description`, markdown body as the skill prompt. Parse with a lightweight frontmatter parser or a simple regex split on `---`.

3. **Canvas page layout: who owns the ReactFlowProvider**
   - What we know: The sidebar drag-to-canvas requires `useReactFlow()`, which needs the provider as ancestor. The current `(platform)/layout.tsx` renders a fixed `Sidebar` + `TopBar` shell.
   - What's unclear: Whether the canvas layout gets its own layout.tsx with the provider, or if the provider wraps the canvas page component.
   - Recommendation: Add a `(platform)/canvas/layout.tsx` that wraps children in `ReactFlowProvider`. This scopes the provider to the canvas route only and keeps the platform layout clean.

4. **Auto-save vs manual save**
   - What we know: A "Save button in top bar" is a locked decision (CONTEXT.md). The `isDirty` flag pattern is clear.
   - What's unclear: Whether there should also be auto-save on tab close / navigation away.
   - Recommendation: Implement manual save button + `beforeunload` browser warning when `isDirty = true`. Auto-save can be added in a later iteration.

5. **Workflow name inline edit: TopBar is a Server Component in Phase 1**
   - What we know: `top-bar.tsx` currently renders as a server component (called from the server layout). The workflow name needs to be interactive.
   - What's unclear: Whether the TopBar needs to become a client component or if the workflow name edit is a client island inside it.
   - Recommendation: Create a `WorkflowNameEdit` client component (a small `'use client'` island) rendered inside the otherwise-server TopBar. Pass the initial name as a prop.

---

## Sources

### Primary (HIGH confidence)
- `https://reactflow.dev/learn` — React Flow v12 quick start, current version 12.10.1
- `https://reactflow.dev/learn/advanced-use/state-management` — Zustand store pattern for React Flow
- `https://reactflow.dev/learn/advanced-use/performance` — Memoization requirements, nodeTypes pitfall
- `https://reactflow.dev/learn/troubleshooting/common-errors` — All major React Flow error patterns
- `https://reactflow.dev/api-reference/components/background` — BackgroundVariant.Dots configuration
- `https://reactflow.dev/api-reference/components/handle` — Handle props (Position.Left/Right, type source/target)
- `https://reactflow.dev/examples/interaction/drag-and-drop` — Pointer Events drag from sidebar pattern
- `https://reactflow.dev/learn/customization/theming` — colorMode prop, CSS variables, Tailwind integration
- `https://orm.drizzle.team/docs/insert` — onConflictDoUpdate upsert pattern
- `https://vercel.com/kb/guide/loading-static-file-nextjs-api-route` — fs.promises + process.cwd() in Route Handlers
- Zod v4 docs `https://zod.dev/api` — z.strictObject() for unknown key rejection

### Secondary (MEDIUM confidence)
- `https://xyflow.com/blog/react-flow-components` — React Flow UI / shadcn integration (BaseNode component)
- `https://reactflow.dev/ui/components/base-node` — BaseNode component via shadcn CLI
- Next.js `outputFileTracingIncludes` — verified via GitHub discussions and official Next.js docs
- `https://react.dev/reference/react/useOptimistic` — useOptimistic for inline workflow name editing

### Tertiary (LOW confidence)
- Plugin manifest schema design (no direct reference implementation in official docs — designed based on PLUG-01/02 requirements and comparable systems like AnythingLLM)

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — @xyflow/react v12 verified via official docs; Zustand recommended by React Flow docs; Zod v4 already in project
- Architecture: HIGH — Route Handler + fs.promises pattern verified via Vercel KB; Drizzle upsert verified via official docs; nodeTypes patterns verified via React Flow docs
- Pitfalls: HIGH — All pitfalls sourced directly from React Flow official troubleshooting docs and performance guides
- Plugin schema design: MEDIUM — No canonical reference; designed from first principles and comparable plugin systems

**Research date:** 2026-02-27
**Valid until:** 2026-03-27 (React Flow stable; Zod stable; 30-day horizon)
