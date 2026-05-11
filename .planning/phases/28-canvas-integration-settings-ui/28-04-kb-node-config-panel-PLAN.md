---
phase: 28-canvas-integration-settings-ui
plan: 04
name: KB node config panel (selector + topK + threshold + queryOverride)
type: execute
wave: 2
depends_on: ["28-01"]
files_modified:
  - src/components/canvas/nodes/knowledge-base-node.tsx
  - src/components/canvas/nodes/knowledge-base-config-panel.tsx
  - src/components/canvas/nodes/knowledge-base-no-results-empty-state.tsx
  - src/lib/knowledge-base/constants.ts
autonomous: true
requirements: [KB-UI-02, KB-UI-03, KB-UI-07]
requirements_addressed: [KB-UI-02, KB-UI-03, KB-UI-07]
decisions_implemented: [D-04, D-05, D-11]
must_haves:
  truths:
    - "Selecting a KnowledgeBase node opens a config panel showing KB Select + topK Input + similarityThreshold Input + queryOverride Textarea"
    - "KB Select is populated by client-side fetch GET /api/knowledge-bases"
    - "Changing any field calls updateNodeData(nodeId, { kbConfig: { knowledgeBaseId, topK, similarityThreshold, contextPosition: 'before', queryOverride } })"
    - "contextPosition is hidden from the user and auto-set to 'before' (D-04)"
    - "Empty queryOverride is persisted as undefined or omitted so D-06 worker fallback to nodeInput triggers"
    - "Default values match constants: topK=5, similarityThreshold=0.7 (single source of truth in src/lib/knowledge-base/constants.ts)"
    - "Empty 'No matching content' state component exists and is exported for use by canvas output renderer"
  artifacts:
    - path: "src/lib/knowledge-base/constants.ts"
      provides: "DEFAULT_KB_TOP_K=5, DEFAULT_KB_SIMILARITY_THRESHOLD=0.7"
      contains: "DEFAULT_KB_TOP_K"
      min_lines: 5
    - path: "src/components/canvas/nodes/knowledge-base-config-panel.tsx"
      provides: "KnowledgeBaseConfigPanel React component"
      exports: ["KnowledgeBaseConfigPanel"]
      min_lines: 100
    - path: "src/components/canvas/nodes/knowledge-base-no-results-empty-state.tsx"
      provides: "KbNoResultsEmptyState component (4th empty state — D-11)"
      contains: "No matching content"
      min_lines: 15
  key_links:
    - from: "KnowledgeBaseNode (when selected=true)"
      to: "KnowledgeBaseConfigPanel"
      via: "NodeToolbar conditional render"
      pattern: "KnowledgeBaseConfigPanel"
    - from: "KnowledgeBaseConfigPanel"
      to: "GET /api/knowledge-bases"
      via: "useEffect + fetch"
      pattern: "fetch\\(['\"]\\/api\\/knowledge-bases['\"]"
    - from: "KnowledgeBaseConfigPanel"
      to: "useCanvasStore.updateNodeData"
      via: "Zustand selector"
      pattern: "updateNodeData"
---

<objective>
Add the configuration UI for the KB canvas node: a KB selector (Select populated from `GET /api/knowledge-bases`), `topK` numeric input (default 5), `similarityThreshold` numeric input (default 0.7), and an optional `queryOverride` text area. Selections persist as `kbConfig: KBRetrievalConfig` on the node via `updateNodeData`. `contextPosition` is hidden and auto-set to `"before"` per D-04. Also ship the 4th empty-state component ("No matching content") so the canvas output renderer can surface it when a KB node returns zero chunks.

Purpose: Complete the KB-UI-03 contract — node data persists `kbConfig` matching the shape the worker reads (extended in Plan 01 to honor `queryOverride`). Centralize KB defaults in one constants file (CLAUDE.md SSOT discipline applied to KB defaults — same pattern as `default-model.ts`).

Output:
- `src/lib/knowledge-base/constants.ts` — DEFAULT_KB_TOP_K + DEFAULT_KB_SIMILARITY_THRESHOLD
- `src/components/canvas/nodes/knowledge-base-config-panel.tsx` — config panel client component
- Edit `src/components/canvas/nodes/knowledge-base-node.tsx` to render the panel via React Flow's `NodeToolbar` when the node is selected
- `src/components/canvas/nodes/knowledge-base-no-results-empty-state.tsx` — D-11 fourth empty state

Implements D-04 (panel fields), D-05 (queryOverride semantics), D-11 (no-results slice).
Addresses KB-UI-02 (config panel fields), KB-UI-03 (kbConfig persistence), KB-UI-07 (no-results empty state slice).
</objective>

<execution_context>
@/Users/rainierpotgieter/.claude/get-shit-done/workflows/execute-plan.md
@/Users/rainierpotgieter/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/phases/28-canvas-integration-settings-ui/28-CONTEXT.md
@.planning/phases/27-rest-api-mcp-slash-command/27-CONTEXT.md
@src/lib/canvas/store.ts
@src/lib/knowledge-base/retriever.ts
@src/components/canvas/nodes/specialist-node.tsx

<interfaces>
After Plan 01 merges, src/lib/knowledge-base/retriever.ts exports:
```typescript
export interface KBRetrievalConfig {
  knowledgeBaseId: string
  topK: number
  similarityThreshold: number
  contextPosition: "before" | "after" | "replace"
  queryOverride?: string
}
```

After Plan 01 merges, src/components/canvas/nodes/knowledge-base-node.tsx exports:
```typescript
export interface KnowledgeBaseNodeData {
  pluginId: 'knowledge-base'
  pluginName: string
  pluginColor: string
  pluginIcon: string
  status: 'idle' | 'pending' | 'running' | 'complete' | 'error'
  kbConfig?: KBRetrievalConfig
  selectedKbName?: string
}
export const KnowledgeBaseNode: React.MemoExoticComponent<...>
export default KnowledgeBaseNode
```

Canvas store API (src/lib/canvas/store.ts:113-119):
```typescript
updateNodeData: (id: string, data: Partial<Record<string, unknown>>) => void
```

Phase 27 list endpoint:
GET /api/knowledge-bases → { bases: Array<{ id, name, documentCount, chunkCount, updatedAt }> }
Auth: same-origin from authed page sends NextAuth session cookie.

@xyflow/react NodeToolbar (already available in the React Flow version this project uses):
```typescript
import { NodeToolbar, Position } from '@xyflow/react'
// <NodeToolbar isVisible={selected} position={Position.Right}>...</NodeToolbar>
```

shadcn primitives (src/components/ui/):
  Select (already imported by specialist-node.tsx — same SelectGroup/SelectItem/SelectTrigger/SelectValue API)
  Input, Textarea, Label, Button
</interfaces>
</context>

<tasks>

<task type="auto" tdd="false">
  <id>28-04-T1</id>
  <name>Task 1: KB defaults constants file + no-results empty state component</name>
  <files>src/lib/knowledge-base/constants.ts, src/components/canvas/nodes/knowledge-base-no-results-empty-state.tsx</files>
  <read_first>
    - .planning/phases/28-canvas-integration-settings-ui/28-CONTEXT.md (D-04 defaults; D-11 specifics — no-results entry: icon SearchX, heading "No matching content", helper "Try a different query or lower the similarity threshold.")
    - src/lib/execution/default-model.ts (SSOT pattern reference — minimal export-only file)
    - ./CLAUDE.md (NEVER hardcode defaults — same discipline applied to KB defaults)
  </read_first>
  <action>
    Step 1 — Create `src/lib/knowledge-base/constants.ts`:
    ```typescript
    /**
     * Single source of truth for Knowledge Base default values.
     *
     * Mirror of the default-model.ts SSOT pattern (see ./CLAUDE.md): no hardcoded
     * defaults sprinkled across components / panels / worker. If a default needs
     * to change, change it HERE only.
     *
     * - DEFAULT_KB_TOP_K: number of chunks returned per retrieval call
     * - DEFAULT_KB_SIMILARITY_THRESHOLD: cosine similarity floor (0..1)
     */
    export const DEFAULT_KB_TOP_K = 5
    export const DEFAULT_KB_SIMILARITY_THRESHOLD = 0.7
    ```

    Step 2 — Create `src/components/canvas/nodes/knowledge-base-no-results-empty-state.tsx`:
    ```typescript
    'use client'
    import { SearchX } from 'lucide-react'

    /**
     * D-11 fourth empty state: shown when a KB node runs and the retriever
     * returns zero chunks. Surfaced by the canvas output renderer / live-preview
     * drawer when retrieval yields nothing.
     */
    export function KbNoResultsEmptyState() {
      return (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <SearchX className="h-8 w-8 text-muted-foreground mb-3" />
          <h3 className="text-sm font-medium text-foreground">No matching content</h3>
          <p className="text-xs text-muted-foreground mt-1 max-w-sm">
            Try a different query or lower the similarity threshold.
          </p>
        </div>
      )
    }
    ```

    Copy MUST be verbatim per D-11 specifics. Do NOT use `dangerouslySetInnerHTML`. Do NOT modify any other file.
  </action>
  <verify>
    <automated>test -f src/lib/knowledge-base/constants.ts &amp;&amp; test -f src/components/canvas/nodes/knowledge-base-no-results-empty-state.tsx &amp;&amp; grep -q "DEFAULT_KB_TOP_K = 5" src/lib/knowledge-base/constants.ts &amp;&amp; grep -q "DEFAULT_KB_SIMILARITY_THRESHOLD = 0.7" src/lib/knowledge-base/constants.ts &amp;&amp; grep -q "No matching content" src/components/canvas/nodes/knowledge-base-no-results-empty-state.tsx &amp;&amp; grep -q "Try a different query or lower the similarity threshold" src/components/canvas/nodes/knowledge-base-no-results-empty-state.tsx &amp;&amp; npx tsc --noEmit</automated>
  </verify>
  <acceptance_criteria>
    - `src/lib/knowledge-base/constants.ts` exists with `DEFAULT_KB_TOP_K = 5` and `DEFAULT_KB_SIMILARITY_THRESHOLD = 0.7`
    - `src/components/canvas/nodes/knowledge-base-no-results-empty-state.tsx` exists and contains verbatim D-11 copy
    - No `dangerouslySetInnerHTML` anywhere in either file
    - `npx tsc --noEmit` exits 0
  </acceptance_criteria>
  <done>Constants file is SSOT for KB defaults. No-results empty state component is exported and ready for canvas-output-renderer to consume in a future plan or as a follow-up.</done>
</task>

<task type="auto" tdd="false">
  <id>28-04-T2</id>
  <name>Task 2: KnowledgeBaseConfigPanel client component (D-04, D-05)</name>
  <files>src/components/canvas/nodes/knowledge-base-config-panel.tsx</files>
  <read_first>
    - .planning/phases/28-canvas-integration-settings-ui/28-CONTEXT.md (D-04 fields; D-05 queryOverride semantics — verbatim used as retrieval query if non-empty, falls back to nodeInput; deferred §Templating in queryOverride — out of scope)
    - .planning/phases/27-rest-api-mcp-slash-command/27-CONTEXT.md D-01..D-08 (GET /api/knowledge-bases contract + auth)
    - src/components/canvas/nodes/specialist-node.tsx lines 1-200 (Select usage + useCanvasStore pattern + updateNodeData call site)
    - src/lib/canvas/store.ts lines 113-119 (updateNodeData signature)
    - src/lib/knowledge-base/retriever.ts (post-Plan-01 KBRetrievalConfig shape)
    - src/lib/knowledge-base/constants.ts (Task 1 output — import DEFAULT_KB_TOP_K + DEFAULT_KB_SIMILARITY_THRESHOLD)
    - src/components/ui/select.tsx + src/components/ui/input.tsx + src/components/ui/textarea.tsx + src/components/ui/label.tsx (confirm exports; if textarea.tsx absent, fall back to styled native textarea)
  </read_first>
  <action>
    Create `src/components/canvas/nodes/knowledge-base-config-panel.tsx`:

    ```typescript
    'use client'
    import { useEffect, useState, useCallback } from 'react'
    import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
    import { Input } from '@/components/ui/input'
    import { Textarea } from '@/components/ui/textarea'
    import { Label } from '@/components/ui/label'
    import { useCanvasStore } from '@/lib/canvas/store'
    import { DEFAULT_KB_TOP_K, DEFAULT_KB_SIMILARITY_THRESHOLD } from '@/lib/knowledge-base/constants'
    import type { KBRetrievalConfig } from '@/lib/knowledge-base/retriever'

    interface KbOption {
      id: string
      name: string
      documentCount: number
    }

    interface Props {
      nodeId: string
      kbConfig?: KBRetrievalConfig
    }

    export function KnowledgeBaseConfigPanel({ nodeId, kbConfig }: Props) {
      const updateNodeData = useCanvasStore((s) => s.updateNodeData)
      const [options, setOptions] = useState<KbOption[]>([])
      const [loading, setLoading] = useState(true)
      const [loadError, setLoadError] = useState<string | null>(null)

      useEffect(() => {
        let cancelled = false
        async function load() {
          try {
            const res = await fetch('/api/knowledge-bases', { credentials: 'same-origin' })
            if (!res.ok) throw new Error(`HTTP ${res.status}`)
            const body = (await res.json()) as { bases: KbOption[] }
            if (!cancelled) setOptions(body.bases ?? [])
          } catch (err) {
            if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Failed to load')
          } finally {
            if (!cancelled) setLoading(false)
          }
        }
        void load()
        return () => { cancelled = true }
      }, [])

      const writeConfig = useCallback(
        (patch: Partial<KBRetrievalConfig>) => {
          // D-04: contextPosition is hidden from UI and always "before"
          // D-05: queryOverride empty string -> undefined so worker falls back to nodeInput
          const merged: KBRetrievalConfig = {
            knowledgeBaseId: patch.knowledgeBaseId ?? kbConfig?.knowledgeBaseId ?? '',
            topK: patch.topK ?? kbConfig?.topK ?? DEFAULT_KB_TOP_K,
            similarityThreshold: patch.similarityThreshold ?? kbConfig?.similarityThreshold ?? DEFAULT_KB_SIMILARITY_THRESHOLD,
            contextPosition: 'before',
          }
          const rawOverride = patch.queryOverride !== undefined ? patch.queryOverride : kbConfig?.queryOverride
          if (rawOverride && rawOverride.trim().length > 0) {
            merged.queryOverride = rawOverride
          }
          // Cache the selected KB name for the on-canvas badge body
          const selectedKbName = options.find((o) => o.id === merged.knowledgeBaseId)?.name
          updateNodeData(nodeId, { kbConfig: merged, ...(selectedKbName ? { selectedKbName } : {}) })
        },
        [kbConfig, nodeId, options, updateNodeData],
      )

      const topK = kbConfig?.topK ?? DEFAULT_KB_TOP_K
      const threshold = kbConfig?.similarityThreshold ?? DEFAULT_KB_SIMILARITY_THRESHOLD
      const queryOverride = kbConfig?.queryOverride ?? ''
      const selectedId = kbConfig?.knowledgeBaseId ?? ''

      return (
        <div
          className="bg-popover border border-border rounded-md p-4 shadow-md w-80 space-y-4"
          data-testid="kb-config-panel"
        >
          <div className="space-y-1.5">
            <Label htmlFor={`kb-select-${nodeId}`}>Knowledge base</Label>
            {loading ? (
              <p className="text-xs text-muted-foreground">Loading…</p>
            ) : loadError ? (
              <p className="text-xs text-destructive">Failed to load: {loadError}</p>
            ) : options.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No knowledge bases yet. Create one in Settings → Knowledge Bases.
              </p>
            ) : (
              <Select
                value={selectedId || undefined}
                onValueChange={(value) => writeConfig({ knowledgeBaseId: value })}
              >
                <SelectTrigger id={`kb-select-${nodeId}`}>
                  <SelectValue placeholder="Pick a knowledge base" />
                </SelectTrigger>
                <SelectContent>
                  {options.map((opt) => (
                    <SelectItem key={opt.id} value={opt.id}>
                      {opt.name} ({opt.documentCount} docs)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor={`kb-topk-${nodeId}`}>topK</Label>
              <Input
                id={`kb-topk-${nodeId}`}
                type="number"
                min={1}
                max={50}
                step={1}
                value={topK}
                onChange={(e) => {
                  const n = parseInt(e.target.value, 10)
                  if (Number.isFinite(n) && n >= 1 && n <= 50) writeConfig({ topK: n })
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`kb-thresh-${nodeId}`}>Threshold</Label>
              <Input
                id={`kb-thresh-${nodeId}`}
                type="number"
                min={0}
                max={1}
                step={0.05}
                value={threshold}
                onChange={(e) => {
                  const n = parseFloat(e.target.value)
                  if (Number.isFinite(n) && n >= 0 && n <= 1) writeConfig({ similarityThreshold: n })
                }}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`kb-override-${nodeId}`}>Query override (optional)</Label>
            <Textarea
              id={`kb-override-${nodeId}`}
              rows={2}
              maxLength={500}
              placeholder="Used verbatim as the retrieval query. Leave empty to use the upstream node output."
              value={queryOverride}
              onChange={(e) => writeConfig({ queryOverride: e.target.value })}
            />
          </div>
        </div>
      )
    }
    ```

    Constraints:
    - MUST import `DEFAULT_KB_TOP_K` and `DEFAULT_KB_SIMILARITY_THRESHOLD` from `@/lib/knowledge-base/constants` — NO hardcoded `5` or `0.7` literals anywhere except inside the imported constants file
    - `contextPosition` is hardcoded to `'before'` per D-04 and never exposed
    - When `queryOverride` is empty after trim, omit the field from the persisted kbConfig (D-05) — checked by the `if (rawOverride && rawOverride.trim().length > 0)` guard
    - Number inputs clamp to safe ranges (topK 1..50, threshold 0..1)
    - `fetch('/api/knowledge-bases')` uses `credentials: 'same-origin'` to send the NextAuth session cookie
    - No `dangerouslySetInnerHTML`
    - If `src/components/ui/textarea.tsx` does NOT exist, READ the directory and substitute a styled native `<textarea>` element using the same class pattern as `Input`
  </action>
  <verify>
    <automated>test -f src/components/canvas/nodes/knowledge-base-config-panel.tsx &amp;&amp; grep -q "export function KnowledgeBaseConfigPanel" src/components/canvas/nodes/knowledge-base-config-panel.tsx &amp;&amp; grep -q "DEFAULT_KB_TOP_K" src/components/canvas/nodes/knowledge-base-config-panel.tsx &amp;&amp; grep -q "DEFAULT_KB_SIMILARITY_THRESHOLD" src/components/canvas/nodes/knowledge-base-config-panel.tsx &amp;&amp; grep -q "contextPosition: 'before'" src/components/canvas/nodes/knowledge-base-config-panel.tsx &amp;&amp; grep -q "/api/knowledge-bases" src/components/canvas/nodes/knowledge-base-config-panel.tsx &amp;&amp; grep -q "updateNodeData" src/components/canvas/nodes/knowledge-base-config-panel.tsx &amp;&amp; ! grep -E "(topK|threshold).*= 5[^0-9]" src/components/canvas/nodes/knowledge-base-config-panel.tsx &amp;&amp; ! grep "dangerouslySetInnerHTML" src/components/canvas/nodes/knowledge-base-config-panel.tsx &amp;&amp; npx tsc --noEmit &amp;&amp; npm run lint</automated>
  </verify>
  <acceptance_criteria>
    - File exists with `export function KnowledgeBaseConfigPanel`
    - Imports DEFAULT_KB_TOP_K + DEFAULT_KB_SIMILARITY_THRESHOLD (no hardcoded 5/0.7)
    - Contains `contextPosition: 'before'` (hidden field auto-set)
    - Calls `fetch('/api/knowledge-bases')` with `credentials: 'same-origin'`
    - Calls `updateNodeData(nodeId, ...)` to persist kbConfig
    - Renders Select + topK Input + threshold Input + queryOverride Textarea
    - No `dangerouslySetInnerHTML`
    - `npx tsc --noEmit` exits 0
    - `npm run lint` exits 0
  </acceptance_criteria>
  <done>Config panel component is feature-complete: loads KBs, persists kbConfig with hidden contextPosition='before', omits empty queryOverride so D-06 worker fallback engages.</done>
</task>

<task type="auto" tdd="false">
  <id>28-04-T3</id>
  <name>Task 3: Wire panel into KnowledgeBaseNode via NodeToolbar on selected</name>
  <files>src/components/canvas/nodes/knowledge-base-node.tsx</files>
  <read_first>
    - .planning/phases/28-canvas-integration-settings-ui/28-CONTEXT.md (D-03 Claude's Discretion on placement; D-04 panel fields)
    - src/components/canvas/nodes/knowledge-base-node.tsx (current file from Plan 01 — confirm component shape + props)
    - @xyflow/react docs for NodeToolbar (already used elsewhere or confirmable via specialist-node.tsx grep)
  </read_first>
  <action>
    Edit `src/components/canvas/nodes/knowledge-base-node.tsx` (created in Plan 01). Add imports and render the config panel when the node is selected:

    Step 1 — Update imports at top of file:
    ```typescript
    import { memo } from 'react'
    import { Handle, Position, NodeToolbar, type NodeProps } from '@xyflow/react'
    import { Database } from 'lucide-react'
    import type { KBRetrievalConfig } from '@/lib/knowledge-base/retriever'
    import { DEFAULT_KB_TOP_K, DEFAULT_KB_SIMILARITY_THRESHOLD } from '@/lib/knowledge-base/constants'
    import { KnowledgeBaseConfigPanel } from './knowledge-base-config-panel'
    ```

    Step 2 — Inside `KnowledgeBaseNodeInner`, add `id` to the destructured props and render `NodeToolbar` inside the card div:
    ```typescript
    function KnowledgeBaseNodeInner({ id, data, selected }: NodeProps<KnowledgeBaseNodeData>) {
      // SSOT per CLAUDE.md — defaults imported from src/lib/knowledge-base/constants.ts (Task 1 of this plan).
      // NEVER hardcode 5 / 0.7 here; if the defaults change, change them ONCE in constants.ts.
      const topK = data.kbConfig?.topK ?? DEFAULT_KB_TOP_K
      const threshold = data.kbConfig?.similarityThreshold ?? DEFAULT_KB_SIMILARITY_THRESHOLD
      const kbLabel = data.selectedKbName ?? (data.kbConfig?.knowledgeBaseId ? 'Knowledge base' : 'Pick a KB')
      return (
        <div
          className={`rounded-lg bg-muted border ${selected ? 'border-foreground' : 'border-border'} px-3 py-2 min-w-[220px] text-foreground`}
          data-testid="knowledge-base-node"
        >
          <NodeToolbar isVisible={selected} position={Position.Right}>
            <KnowledgeBaseConfigPanel nodeId={id} kbConfig={data.kbConfig} />
          </NodeToolbar>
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
    ```

    Constraints:
    - `NodeToolbar` is conditional via `isVisible={selected}` — panel only renders when node is selected
    - `position={Position.Right}` places panel to the right of the node
    - Pass `id` (from NodeProps) and `data.kbConfig` (typed KBRetrievalConfig | undefined) to the panel
    - Do NOT change the badge styling (`bg-muted`) or the body text format established in Plan 01
    - Do NOT modify the exported `KnowledgeBaseNodeData` interface — the panel reads `data.kbConfig` which already exists
  </action>
  <verify>
    <automated>grep -q "NodeToolbar" src/components/canvas/nodes/knowledge-base-node.tsx &amp;&amp; grep -q "KnowledgeBaseConfigPanel" src/components/canvas/nodes/knowledge-base-node.tsx &amp;&amp; grep -q "isVisible={selected}" src/components/canvas/nodes/knowledge-base-node.tsx &amp;&amp; grep -q "bg-muted" src/components/canvas/nodes/knowledge-base-node.tsx &amp;&amp; grep -q "DEFAULT_KB_TOP_K" src/components/canvas/nodes/knowledge-base-node.tsx &amp;&amp; grep -q "DEFAULT_KB_SIMILARITY_THRESHOLD" src/components/canvas/nodes/knowledge-base-node.tsx &amp;&amp; ! grep -E "data\.kbConfig\?\.topK \?\? (5|0\.7)" src/components/canvas/nodes/knowledge-base-node.tsx &amp;&amp; npx tsc --noEmit &amp;&amp; npm run lint</automated>
  </verify>
  <acceptance_criteria>
    - `knowledge-base-node.tsx` imports `NodeToolbar` from `@xyflow/react`
    - Imports `KnowledgeBaseConfigPanel`
    - Renders `<NodeToolbar isVisible={selected} position={Position.Right}>` with `<KnowledgeBaseConfigPanel nodeId={id} kbConfig={data.kbConfig} />` inside
    - Still renders `bg-muted` outer card (D-02 preserved)
    - Imports `DEFAULT_KB_TOP_K` and `DEFAULT_KB_SIMILARITY_THRESHOLD` from `@/lib/knowledge-base/constants` (SSOT per CLAUDE.md — NO hardcoded 5/0.7 fallbacks in this file)
    - `grep -E "data\.kbConfig\?\.topK \?\? (5|0\.7)" src/components/canvas/nodes/knowledge-base-node.tsx` exits 1 (no hardcoded literal fallbacks)
    - `grep -q "DEFAULT_KB_TOP_K" src/components/canvas/nodes/knowledge-base-node.tsx` exits 0
    - `npx tsc --noEmit` exits 0
    - `npm run lint` exits 0
    - Smoke (executor): drop a KB plugin → click node → config panel appears to the right; pick a KB, change topK, see node body update; deselect, panel disappears.
  </acceptance_criteria>
  <done>Selecting the KB node reveals the config panel. Changes to KB selector / topK / threshold / queryOverride persist to node.data.kbConfig. Deselecting hides the panel. D-04 + D-05 + D-06 (Plan 01) + D-11 (no-results slice) are fully landed.</done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| browser → /api/knowledge-bases GET | Session cookie attached via `credentials: 'same-origin'`; Phase 27 D-07 enforces auth |
| client config panel → canvas store | `kbConfig` written to in-memory Zustand state; later persisted by workflow save flow |
| canvas → worker | `kbConfig.queryOverride` flows through node.data → execution → retriever → embedQuery |

## STRIDE Threat Register

| Threat ID | Category | Component | Disposition | Mitigation Plan |
|-----------|----------|-----------|-------------|-----------------|
| T-28-04-01 | Tampering (XSS) | KB option name rendered in Select items | mitigate | React JSX auto-escapes `opt.name` (and the `({opt.documentCount} docs)` literal is server-controlled int); no dangerouslySetInnerHTML (acceptance_criteria asserts) |
| T-28-04-02 | Tampering (XSS) | `queryOverride` Textarea value | mitigate | Value stored only in node.data + sent to retriever as embedding query — never rendered as HTML on canvas |
| T-28-04-03 | Information Disclosure | GET /api/knowledge-bases returns all of user's KBs | accept | Phase 27 D-07 scopes to session.user.id; server-side ownership is the ground truth |
| T-28-04-04 | Tampering | Client could persist a kbConfig with arbitrary knowledgeBaseId | mitigate | Worker calls `retrieveKnowledgeContext(userId, query, kbConfig)` which queries `WHERE knowledge_base_id = ${config.knowledgeBaseId}` AND (per existing IDOR pattern in Phase 25) the user owns the rows — server enforces ownership |
| T-28-04-05 | Denial of Service | Very long queryOverride or out-of-range topK | mitigate | UI clamps topK 1..50, threshold 0..1, queryOverride maxLength=500; embed-side truncation (1400 chars) already enforces server budget per Phase 27 D-30 Instance 2 |
| T-28-04-06 | CSRF | GET is safe; future POST/PATCH from this panel | accept | No mutations from this panel; Select+inputs only call updateNodeData (client-only) |
</threat_model>

<verification>
- `npx tsc --noEmit` exits 0
- `npm run lint` exits 0
- All 3 files contain `'use client'` (the two new tsx files; constants.ts is plain TS no directive needed)
- Manual smoke (executor in `pnpm dev`):
  1. Visit /canvas, drop the Knowledge Base plugin → KB node appears with neutral grey badge
  2. Click the node → config panel appears to the right (NodeToolbar)
  3. With zero KBs created, panel shows "No knowledge bases yet. Create one in Settings → Knowledge Bases."
  4. Create one in /settings/knowledge-bases (Plan 02), come back, panel now shows the KB in the Select
  5. Pick KB → node body updates from "Pick a KB" to the KB name
  6. Change topK to 10 → node body shows "topK 10"
  7. Change threshold to 0.85 → node body shows "threshold 0.85"
  8. Type into queryOverride → no immediate visible change on node body (queryOverride only affects worker behavior at execution time)
  9. Clear queryOverride → field empty, persisted kbConfig omits queryOverride property
  10. Deselect → toolbar disappears, node body persists last values
- Manual integration smoke (combined with Plan 01 D-06 patch):
  - Connect a Trigger → KB node with queryOverride="cats" → Specialist node; run; worker logs show retrieval query = "cats" (D-06 path)
  - Clear queryOverride; run again; worker logs show retrieval query = trigger output (fallback path)
</verification>

<success_criteria>
- KB-UI-02: config panel exposes KB selector + topK + threshold + queryOverride — full
- KB-UI-03: kbConfig persists on node.data matching worker contract — full
- KB-UI-07: no-results empty state component exists (4th of 4 empty states across the phase) — full
- D-04, D-05, D-11 (no-results slice) — full
- KB defaults live in single constants file (CLAUDE.md SSOT discipline)
</success_criteria>

<output>
After completion, create `.planning/phases/28-canvas-integration-settings-ui/28-04-SUMMARY.md`. SUMMARY must note: (a) constants file is the new SSOT for KB defaults; (b) `contextPosition` is hardcoded to `'before'` and never exposed in UI per D-04; (c) empty `queryOverride` is OMITTED from persisted kbConfig (not stored as empty string) so D-06 worker fallback to nodeInput engages.
</output>

## Plan Ships
- **Decisions:** D-04, D-05, D-11 (no-results slice — completing the 4-empty-state set across plans 02, 04, 05)
- **Requirements:** KB-UI-02 (full), KB-UI-03 (full), KB-UI-07 (no-results slice)
