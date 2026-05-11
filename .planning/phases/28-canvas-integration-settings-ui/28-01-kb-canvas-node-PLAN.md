---
phase: 28-canvas-integration-settings-ui
plan: 01
name: KB canvas node + worker queryOverride patch
type: execute
wave: 1
depends_on: []
files_modified:
  - src/components/canvas/canvas-shell.tsx
  - src/components/canvas/nodes/knowledge-base-node.tsx
  - src/lib/knowledge-base/retriever.ts
  - src/workers/execution.worker.ts
autonomous: true
requirements: [KB-UI-01, KB-UI-02, KB-UI-03]
requirements_addressed: [KB-UI-01, KB-UI-02, KB-UI-03]
decisions_implemented: [D-01, D-02, D-03, D-06]
must_haves:
  truths:
    - "Dragging the knowledge-base plugin onto the canvas creates a node of type 'knowledgeBase' (not 'specialist')"
    - "The on-canvas badge for the KB node uses bg-muted (neutral grey), even though the plugin manifest color stays #06b6d4"
    - "Worker reads kbConfig.queryOverride when set; falls back to nodeInput when empty (additive, backwards-compatible)"
    - "Existing specialist drop behavior is unchanged"
  artifacts:
    - path: "src/components/canvas/nodes/knowledge-base-node.tsx"
      provides: "KnowledgeBaseNode React component + KnowledgeBaseNodeData type"
      exports: ["KnowledgeBaseNode", "KnowledgeBaseNodeData"]
      min_lines: 60
    - path: "src/components/canvas/canvas-shell.tsx"
      provides: "knowledgeBase entry in module-scope nodeTypes + handleDrop branch"
      contains: "knowledgeBase: KnowledgeBaseNode"
    - path: "src/lib/knowledge-base/retriever.ts"
      provides: "KBRetrievalConfig with queryOverride?: string"
      contains: "queryOverride?: string"
    - path: "src/workers/execution.worker.ts"
      provides: "queryOverride-aware retrieval query"
      contains: "kbConfig.queryOverride?.trim()"
  key_links:
    - from: "canvas-shell.tsx handleDrop"
      to: "addNode with type: 'knowledgeBase'"
      via: "if (plugin.id === 'knowledge-base') branch"
      pattern: "plugin\\.id === ['\"]knowledge-base['\"]"
    - from: "knowledge-base-node.tsx"
      to: "KBRetrievalConfig from src/lib/knowledge-base/retriever"
      via: "type import"
      pattern: "import type \\{ KBRetrievalConfig"
    - from: "execution.worker.ts KB branch"
      to: "retrieveKnowledgeContext(userId, query, kbConfig)"
      via: "query = kbConfig.queryOverride?.trim() || nodeInput || ''"
      pattern: "kbConfig\\.queryOverride\\?\\.trim\\(\\)"
---

<objective>
Ship the dedicated Knowledge Base canvas node component, register it in the React Flow nodeTypes map, branch handleDrop on `plugin.id === "knowledge-base"`, and land the single-line worker patch that reads `kbConfig.queryOverride` (D-06) so the queryOverride field added by Plan 04 has a worker that honors it.

Purpose: Decouple the KB node from specialist-node bloat (D-01), give it the neutral-grey on-canvas badge required by ROADMAP SC #2 (D-02), and extend the retriever contract additively (D-06) without disturbing existing kb_config users.

Output:
- New `src/components/canvas/nodes/knowledge-base-node.tsx` exporting `KnowledgeBaseNode` + `KnowledgeBaseNodeData`
- Edits to `src/components/canvas/canvas-shell.tsx` (nodeTypes registry + handleDrop branch)
- Additive edit to `src/lib/knowledge-base/retriever.ts` (KBRetrievalConfig.queryOverride)
- One-line edit to `src/workers/execution.worker.ts` KB branch (query computation)

Implements D-01, D-02, D-03 (Claude's Discretion on body content), D-06.
Addresses requirements KB-UI-01, KB-UI-02 (visual surface), KB-UI-03 (data shape).
</objective>

<execution_context>
@/Users/rainierpotgieter/.claude/get-shit-done/workflows/execute-plan.md
@/Users/rainierpotgieter/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/PROJECT.md
@.planning/ROADMAP.md
@.planning/STATE.md
@.planning/phases/28-canvas-integration-settings-ui/28-CONTEXT.md
@.planning/phases/27-rest-api-mcp-slash-command/27-CONTEXT.md
@.planning/phases/25-embedding-ingestion-engine-alignment/25-CONTEXT.md
@src/components/canvas/canvas-shell.tsx
@src/components/canvas/nodes/specialist-node.tsx
@src/lib/knowledge-base/retriever.ts
@src/workers/execution.worker.ts
@src/plugins/knowledge-base/plugin.json

<interfaces>
<!-- Extracted from codebase — executor uses these directly. -->

From src/lib/knowledge-base/retriever.ts (current, to be extended):
```typescript
export interface KBRetrievalConfig {
  knowledgeBaseId: string
  topK: number
  similarityThreshold: number
  contextPosition: "before" | "after" | "replace"
  // NEW (this plan): queryOverride?: string
}
```

From src/components/canvas/nodes/specialist-node.tsx (data-shape reference):
```typescript
export interface SpecialistNodeData {
  pluginId: string | null
  pluginName: string | null
  pluginColor: string
  pluginIcon: string
  status: 'idle' | 'pending' | 'running' | 'complete' | 'error'
  kbConfig?: KBRetrievalConfig
  // ...other fields not relevant to KB node
}
```

From src/components/canvas/canvas-shell.tsx (current module-scope, lines 32-35):
```typescript
const nodeTypes = {
  specialist: SpecialistNode,
  trigger: TriggerNode
}
```

From src/workers/execution.worker.ts (current KB branch, line ~600):
```typescript
const result = await retrieveKnowledgeContext(userId, nodeInput ?? "", kbConfig)
```

From src/plugins/knowledge-base/plugin.json:
```json
{ "id": "knowledge-base", "name": "Knowledge Base", "color": "#06b6d4", "icon": "database" }
```

@xyflow/react Handle API (already used in trigger-node.tsx / specialist-node.tsx):
```typescript
import { Handle, Position, type NodeProps } from '@xyflow/react'
// <Handle type="target" position={Position.Top} id="input" />
// <Handle type="source" position={Position.Bottom} id="output" />
```
</interfaces>
</context>

<tasks>

<task type="auto" tdd="false">
  <id>28-01-T1</id>
  <name>Task 1: Extend KBRetrievalConfig + patch worker KB branch (D-06)</name>
  <files>src/lib/knowledge-base/retriever.ts, src/workers/execution.worker.ts</files>
  <read_first>
    - .planning/phases/28-canvas-integration-settings-ui/28-CONTEXT.md (D-06 contract — verbatim)
    - .planning/phases/25-embedding-ingestion-engine-alignment/25-CONTEXT.md (KBRetrievalConfig original contract)
    - src/lib/knowledge-base/retriever.ts (full file — confirm current interface shape)
    - src/workers/execution.worker.ts lines 580-625 (KB branch — confirm exact site, around line 600)
    - ./CLAUDE.md (surgical changes only — do NOT refactor surrounding code)
  </read_first>
  <action>
    Step 1 — Edit `src/lib/knowledge-base/retriever.ts` interface `KBRetrievalConfig` (currently lines 19-24). Add ONE field `queryOverride?: string` AFTER `contextPosition`. Place a single-line comment above it: `/** Phase 28 D-06: optional free-text override for retrieval query; falls back to nodeInput when empty/undefined. No templating. */`. Do NOT modify the body of `retrieveKnowledgeContext()` — the override is consumed by the worker, not the retriever.

    Result must contain literally:
    ```typescript
    queryOverride?: string
    ```
    and the contains-check `queryOverride?: string` must grep-match.

    Step 2 — Edit `src/workers/execution.worker.ts` at the existing KB branch (around lines 594-600, inside `if (nodePluginId === "knowledge-base") { ... }`). Locate the line:
    ```typescript
    const result = await retrieveKnowledgeContext(userId, nodeInput ?? "", kbConfig)
    ```
    Replace with TWO lines:
    ```typescript
    const query = kbConfig.queryOverride?.trim() || nodeInput || ''
    const result = await retrieveKnowledgeContext(userId, query, kbConfig)
    ```
    Add a single-line comment above the `query` line: `// D-06: queryOverride takes precedence; empty/undefined falls back to nodeInput (pre-Phase-28 behavior).`

    Step 3 — Do NOT touch any other code in execution.worker.ts. Do NOT modify retriever.ts beyond the interface field. Surgical only.
  </action>
  <verify>
    <automated>grep -nE "queryOverride\?: string" src/lib/knowledge-base/retriever.ts &amp;&amp; grep -nE "kbConfig\.queryOverride\?\.trim\(\)" src/workers/execution.worker.ts &amp;&amp; npx tsc --noEmit</automated>
  </verify>
  <acceptance_criteria>
    - `src/lib/knowledge-base/retriever.ts` contains `queryOverride?: string`
    - `src/workers/execution.worker.ts` contains `kbConfig.queryOverride?.trim()`
    - `src/workers/execution.worker.ts` contains `const result = await retrieveKnowledgeContext(userId, query, kbConfig)` (using `query`, not `nodeInput ?? ""`)
    - `npx tsc --noEmit` exits 0
    - No other lines in either file are modified (`git diff --stat` shows ≤ 5 changed lines per file)
  </acceptance_criteria>
  <done>KBRetrievalConfig extended with queryOverride?; worker computes query = kbConfig.queryOverride?.trim() || nodeInput || ''. Backwards compatible (undefined → identical pre-Phase-28 behavior).</done>
</task>

<task type="auto" tdd="false">
  <id>28-01-T2</id>
  <name>Task 2: Create KnowledgeBaseNode component (D-02, D-03)</name>
  <files>src/components/canvas/nodes/knowledge-base-node.tsx</files>
  <read_first>
    - .planning/phases/28-canvas-integration-settings-ui/28-CONTEXT.md (D-02 bg-muted, D-03 Claude's Discretion on body, specifics §KB node card body sketch)
    - src/components/canvas/nodes/specialist-node.tsx lines 1-80 (imports, NodeProps, Handle pattern, 'use client' directive, memo wrapper)
    - src/components/canvas/nodes/trigger-node.tsx (simpler reference for a non-specialist node component — same Handle + memo pattern)
    - src/app/globals.css lines 48-97 (OKLCH tokens — bg-muted maps here)
  </read_first>
  <action>
    Create new file `src/components/canvas/nodes/knowledge-base-node.tsx`. Must contain literally these constructs:

    1. First line: `'use client'`
    2. Imports:
       ```typescript
       import { memo } from 'react'
       import { Handle, Position, type NodeProps } from '@xyflow/react'
       import { Database } from 'lucide-react'
       import type { KBRetrievalConfig } from '@/lib/knowledge-base/retriever'
       ```
    3. Type export:
       ```typescript
       export interface KnowledgeBaseNodeData {
         pluginId: 'knowledge-base'
         pluginName: string
         pluginColor: string  // stays #06b6d4 from manifest; not used for on-canvas badge
         pluginIcon: string
         status: 'idle' | 'pending' | 'running' | 'complete' | 'error'
         kbConfig?: KBRetrievalConfig
         /** Optional cached display name for the selected KB, hydrated by config panel (Plan 04) */
         selectedKbName?: string
       }
       ```
    4. Component (default export AND named export):
       ```typescript
       function KnowledgeBaseNodeInner({ data, selected }: NodeProps<KnowledgeBaseNodeData>) {
         const topK = data.kbConfig?.topK ?? 5
         const threshold = data.kbConfig?.similarityThreshold ?? 0.7
         const kbLabel = data.selectedKbName ?? (data.kbConfig?.knowledgeBaseId ? 'Knowledge base' : 'Pick a KB')
         return (
           <div
             className={`rounded-lg bg-muted border ${selected ? 'border-foreground' : 'border-border'} px-3 py-2 min-w-[220px] text-foreground`}
             data-testid="knowledge-base-node"
           >
             <Handle type="target" position={Position.Top} id="input" />
             <div className="flex items-center gap-2 text-sm font-medium">
               <Database className="h-4 w-4" />
               <span>Knowledge Base</span>
             </div>
             <div className="mt-1 text-xs text-muted-foreground truncate">{kbLabel}</div>
             <div className="mt-0.5 text-[10px] text-muted-foreground">topK {topK} · threshold {threshold}</div>
             <Handle type="source" position={Position.Bottom} id="output" />
           </div>
         )
       }
       export const KnowledgeBaseNode = memo(KnowledgeBaseNodeInner)
       export default KnowledgeBaseNode
       ```

    Constraints:
    - MUST use `bg-muted` Tailwind class on the outer card div (D-02 verifiable).
    - MUST use `Database` lucide icon (matches plugin.json `icon: "database"`).
    - MUST use React `memo` (matches specialist/trigger-node pattern — prevents React Flow re-mounts).
    - MUST export both `KnowledgeBaseNode` (named) and `default`.
    - MUST NOT render `data.pluginColor` as a background — color stays in manifest for sidebar use only (D-02).
    - MUST NOT use `dangerouslySetInnerHTML` (threat model T-28-01).
    - MUST NOT import from any settings/page or app/ path — pure canvas component.
  </action>
  <verify>
    <automated>test -f src/components/canvas/nodes/knowledge-base-node.tsx &amp;&amp; grep -q "bg-muted" src/components/canvas/nodes/knowledge-base-node.tsx &amp;&amp; grep -q "export const KnowledgeBaseNode = memo" src/components/canvas/nodes/knowledge-base-node.tsx &amp;&amp; grep -q "Database" src/components/canvas/nodes/knowledge-base-node.tsx &amp;&amp; npx tsc --noEmit</automated>
  </verify>
  <acceptance_criteria>
    - File `src/components/canvas/nodes/knowledge-base-node.tsx` exists
    - File first line is `'use client'`
    - Contains `bg-muted` (D-02)
    - Contains `export const KnowledgeBaseNode = memo` (memo wrapper)
    - Contains `export default KnowledgeBaseNode`
    - Contains `Database` (lucide icon)
    - Contains `Handle type="target"` AND `Handle type="source"`
    - Contains `export interface KnowledgeBaseNodeData`
    - Does NOT contain `dangerouslySetInnerHTML`
    - `npx tsc --noEmit` exits 0
    - `npm run lint` exits 0
  </acceptance_criteria>
  <done>New KnowledgeBaseNode component renders with neutral-grey (bg-muted) badge, target+source ports, Database icon, and shows topK/threshold/selected-KB summary; ready to be registered in canvas-shell.</done>
</task>

<task type="auto" tdd="false">
  <id>28-01-T3</id>
  <name>Task 3: Register knowledgeBase in nodeTypes + branch handleDrop (D-01)</name>
  <files>src/components/canvas/canvas-shell.tsx</files>
  <read_first>
    - .planning/phases/28-canvas-integration-settings-ui/28-CONTEXT.md (D-01 verbatim — nodeTypes registry + handleDrop branch)
    - src/components/canvas/canvas-shell.tsx lines 1-230 (full top of file — confirm nodeTypes is module-scope, handleDrop is the drop handler)
    - src/components/canvas/nodes/knowledge-base-node.tsx (from Task 2 — symbol KnowledgeBaseNode + KnowledgeBaseNodeData)
    - ./CLAUDE.md (surgical changes only; nodeTypes MUST remain module-scope per the existing comment)
  </read_first>
  <action>
    Edit `src/components/canvas/canvas-shell.tsx`:

    Step 1 — Add import (alongside existing SpecialistNode / TriggerNode imports, around line 11-12):
    ```typescript
    import { KnowledgeBaseNode, type KnowledgeBaseNodeData } from './nodes/knowledge-base-node'
    ```

    Step 2 — Extend the module-scope `nodeTypes` const (currently lines 32-35) to:
    ```typescript
    const nodeTypes = {
      specialist: SpecialistNode,
      trigger: TriggerNode,
      knowledgeBase: KnowledgeBaseNode,
    }
    ```
    DO NOT move this inside the component (the existing comment on line 29-31 explains why — React Flow re-mount bug).

    Step 3 — In `handleDrop` (currently lines 182-230), AFTER the `try { plugin = JSON.parse(raw) ... }` block (around line 195) and BEFORE the `pos = screenToFlowPosition(...)` line, INSERT this branch:
    ```typescript
    // D-01: KB plugin gets its own node type (not specialist) — isolates UX from specialist-node bloat.
    if (plugin.id === 'knowledge-base') {
      const pos = screenToFlowPosition({ x: event.clientX, y: event.clientY })
      const snapped = { x: Math.round(pos.x / 16) * 16, y: Math.round(pos.y / 16) * 16 }
      const kbData: KnowledgeBaseNodeData = {
        pluginId: 'knowledge-base',
        pluginName: plugin.name,
        pluginColor: plugin.color,
        pluginIcon: plugin.icon,
        status: 'idle',
      }
      addNode({
        id: crypto.randomUUID(),
        type: 'knowledgeBase',
        position: snapped,
        data: kbData as unknown as Record<string, unknown>,
      })
      return
    }
    ```
    The `return` is critical — falls through to the existing specialist-node path only when plugin.id !== 'knowledge-base'. Existing specialist behavior must be byte-identical.

    Step 4 — Apply the same branch logic to `handleAddPlugin` (around line 232+) by symmetry: if the user clicks-to-add a knowledge-base plugin (rather than drag-drop), the same branch fires. Insert the analogous block at the top of `handleAddPlugin` BEFORE the existing `nodeData: SpecialistNodeData = {...}`. Use `window.innerWidth/2, window.innerHeight/2` for position (matches existing handleAddPlugin pattern).

    Step 5 — Do NOT modify any other code in canvas-shell.tsx. No imports rearranged, no unrelated formatting.
  </action>
  <verify>
    <automated>grep -q "knowledgeBase: KnowledgeBaseNode" src/components/canvas/canvas-shell.tsx &amp;&amp; grep -q "plugin.id === 'knowledge-base'" src/components/canvas/canvas-shell.tsx &amp;&amp; grep -q "type: 'knowledgeBase'" src/components/canvas/canvas-shell.tsx &amp;&amp; npx tsc --noEmit &amp;&amp; npm run lint</automated>
  </verify>
  <acceptance_criteria>
    - `src/components/canvas/canvas-shell.tsx` contains `knowledgeBase: KnowledgeBaseNode`
    - Contains `plugin.id === 'knowledge-base'` (in handleDrop AND handleAddPlugin)
    - Contains `type: 'knowledgeBase'`
    - Imports `KnowledgeBaseNode` and `KnowledgeBaseNodeData` from `./nodes/knowledge-base-node`
    - nodeTypes remains module-scope (NOT defined inside a component)
    - `npx tsc --noEmit` exits 0
    - `npm run lint` exits 0
    - Manual: drag the knowledge-base plugin onto the canvas — a node with neutral grey badge renders. (Smoke-test guidance for executor; not a blocking checkpoint.)
  </acceptance_criteria>
  <done>knowledgeBase node type is registered; dropping or clicking the knowledge-base plugin creates a KnowledgeBaseNode (not a SpecialistNode); specialist drop unchanged.</done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| client → canvas state | Plugin-drop events from sidebar (already-trusted client surface; no untrusted input) |
| client → worker | kbConfig persisted on node data is sent to worker via existing executions API |
| worker → retriever | New `queryOverride` string flows from node.data → worker → retriever → embedQuery |

## STRIDE Threat Register

| Threat ID | Category | Component | Disposition | Mitigation Plan |
|-----------|----------|-----------|-------------|-----------------|
| T-28-01 | Tampering (XSS) | KnowledgeBaseNode rendering `selectedKbName` | mitigate | React JSX auto-escapes the string; component MUST NOT use `dangerouslySetInnerHTML` (asserted by grep in acceptance_criteria) |
| T-28-02 | Information Disclosure | `KBRetrievalConfig.queryOverride` user-supplied query string | accept | Same trust level as the existing `nodeInput` (already flows through embedQuery); no new exposure surface |
| T-28-03 | Tampering | Worker reads kbConfig from arbitrary node.data | mitigate | Worker already validates `kbConfig.knowledgeBaseId` exists; new line uses optional chaining + `trim() \|\| nodeInput \|\| ''` — undefined queryOverride is identical to pre-Phase-28 behavior |
| T-28-04 | Repudiation | Canvas-shell handleDrop branch | accept | Audit log already covers node creation events; new branch reuses existing addNode |
| T-28-05 | Denial of Service | Very long queryOverride string sent to embedQuery | accept | Phase 25 embed-side truncation (1400 chars) already enforces budget; Phase 27 D-30 Instance 2 documented |
</threat_model>

<verification>
- `git diff --stat src/lib/knowledge-base/retriever.ts` shows ≤ 3 added lines (interface field + comment)
- `git diff --stat src/workers/execution.worker.ts` shows ≤ 4 added/changed lines (two-line query computation + comment)
- `npx tsc --noEmit` exits 0
- `npm run lint` exits 0
- Manual smoke (Claude executor): `pnpm dev`, open /canvas, drag the Knowledge Base plugin onto the surface — verify (a) a neutral-grey node renders (NOT the existing specialist-shaped one), (b) the node has target+source ports, (c) the node shows "Pick a KB" body text.
</verification>

<success_criteria>
- All 3 acceptance criteria blocks pass automated greps + tsc + lint
- D-01, D-02, D-03 (Claude's Discretion implementation), D-06 are fully implemented in this plan
- KB-UI-01 (dedicated KB node component) and KB-UI-02 (visual surface using bg-muted) are satisfied by this plan alone
- KB-UI-03 (node data persists kbConfig) is partially satisfied — the type shape lives here; the config panel that writes to it ships in Plan 04
- No regression to specialist or trigger node drag-drop behavior
</success_criteria>

<output>
After completion, create `.planning/phases/28-canvas-integration-settings-ui/28-01-SUMMARY.md` per the standard summary template. SUMMARY must explicitly note: "Worker patch D-06 shipped as part of this plan — single-line additive change at execution.worker.ts:~600. Backwards-compatible: undefined queryOverride → identical pre-Phase-28 behavior."
</output>

## Plan Ships
- **Decisions:** D-01, D-02, D-03, D-06 (worker patch flagged in SUMMARY per CONTEXT instruction)
- **Requirements:** KB-UI-01, KB-UI-02 (full), KB-UI-03 (data shape — config panel lands in Plan 04)
