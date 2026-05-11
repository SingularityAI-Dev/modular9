---
status: partial
phase: 28-canvas-integration-settings-ui
source: [28-VERIFICATION.md]
started: 2026-05-11
updated: 2026-05-11
---

## Current Test

[awaiting human testing]

## Tests

### 1. KB create flow
expected: Visit `/settings/knowledge-bases`, click Create, fill name, submit. Dialog POSTs to `/api/knowledge-bases`; on success dialog closes, `router.refresh()` fires, the new KB card appears in the 3-column grid.
result: [pending]

### 2. KB delete flow with cascade-count copy
expected: Click trash icon on a KB card. AlertDialog body reads exactly: `Delete "<KB name>"? This will permanently remove N documents and M chunks. This cannot be undone.` DELETE call to `/api/knowledge-bases/[id]?confirm=true`; KB card removed after `router.refresh()`.
result: [pending]

### 3. Canvas drag-drop renders KB node
expected: Open `/canvas`, drag Knowledge Base plugin from sidebar onto the canvas. Node renders with neutral-grey (`bg-muted`) badge, Database icon, "Pick a KB" body label, "topK 5 · threshold 0.7" sub-line, target port on top, source port on bottom.
result: resolved (pending re-verify on prod after deploy)

### 4. KB node config panel via NodeToolbar
expected: Click the KB node to select it. NodeToolbar config panel appears to the right. Pick a KB from the Select dropdown (populated from `GET /api/knowledge-bases`). Selection persists `kbConfig.knowledgeBaseId` via `updateNodeData`. Node body updates from "Pick a KB" to the selected KB's name.
result: resolved (pending re-verify on prod after deploy)

### 5. File upload drag-drop with live SSE badge
expected: Visit `/settings/knowledge-bases/[id]`, drag a file (PDF or TXT) onto the drop zone. FormData POSTs to `/api/knowledge-bases/[id]/documents`; document row appears with `queued` or `processing` badge; badge transitions to `indexed` live via SSE without page refresh. 4MB cap enforced client-side (try a >4MB file → friendly error).
result: [pending]

### 6. URL ingest
expected: Enter a URL in the Add URL tab, click ingest. POST to `/api/knowledge-bases/[id]/documents/url` with `JSON.stringify({ url })`; document row appears; badge transitions via SSE.
result: [pending]

### 7. SSE visibility-aware reconnect
expected: Start an ingest, watch the badge transition queued → processing → indexed in real time. Switch to a background tab during processing, switch back — events resume via `Last-Event-ID` and badge catches up to current state.
result: [pending]

### 8. Chunk drawer interaction
expected: After a document is `indexed`, click "Chunks" button. Drawer slides in from the right. Each chunk row shows 200-char preview, sourceRef, "Chunk N of M" position. Click row expands to full text. Esc / backdrop closes drawer. Non-indexed doc → drawer shows "No chunks indexed yet" empty state.
result: [pending]

### 9. KB inline rename
expected: On the detail page, click the KB name heading. `h1` becomes an input. Enter or blur commits → `PATCH /api/knowledge-bases/[id]` with `JSON.stringify({ name })` → `router.refresh()` → heading updates. Escape cancels.
result: [pending]

### 10. Composer example chip visible
expected: Open the Composer view. The new chip reads exactly: `Build me a Q&A workflow that answers from my uploaded PDF` (literal `&`, not `&amp;`).
result: [pending]

### 11. Auth redirect on both settings routes
expected: Visit `/settings/knowledge-bases` and `/settings/knowledge-bases/[id]` while signed out — both redirect to `/auth/signin`.
result: resolved (pending re-verify on prod after deploy)

### 12. D-06 queryOverride worker path (live execution)
expected: Build a workflow: Trigger → KB node (with `queryOverride` set) → Specialist. Run it. Worker logs show retrieval query = `queryOverride` value (not the upstream node input). Clear `queryOverride` and re-run; worker now uses upstream node input. Confirms D-06 patch is honored end-to-end.
result: [pending]

## Summary

total: 12
passed: 0
passed_pending_reverify: 3
issues: 0
pending: 9
skipped: 0
blocked: 0

## Gaps

- id: GAP-28-01
  status: resolved
  description: "KB plugin manifest missing `version` field → Zod safeParse fails at src/lib/plugins/registry.ts:152 → plugin silently skipped → Knowledge category filtered out of connectors panel"
  fix: "Added \"version\": \"1.0.0\" to src/plugins/knowledge-base/plugin.json"
  commits: ["011b83685b30e03d30243f4da3f3139b15546dd3"]
  blocks_uat: [3, 4]
- id: GAP-28-02
  status: resolved
  description: "All /settings/* redirects target /auth/signin (404 in prod); canonical login route is /login"
  fix: "Changed redirect target in 3 files to /login (includes pre-existing settings/page.tsx fix)"
  commits: ["75533a1504974b80e9e0fbb024b36afed03c24b0"]
  blocks_uat: [11]
