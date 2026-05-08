---
status: awaiting_human_verify
trigger: "stitch connector fails on execution in production; UI error log displays only 'stitch'"
created: 2026-04-24T00:00:00Z
updated: 2026-04-24T02:30:00Z
---

## Current Focus
<!-- OVERWRITE on each update - reflects NOW -->

hypothesis: CONFIRMED — Stitch's API is MCP-over-HTTP (stitch.googleapis.com/mcp), NOT a REST API at /v1/projects. Fix applied in commit 1e8f310.
test: Both executeStitch and testConnectorAuth rewritten to use POST stitch.googleapis.com/mcp with X-Goog-Api-Key header for Stitch API keys, Bearer for ya29.* OAuth tokens. MCP JSON-RPC 2.0 calls: generate_screen_from_text, get_screen_code, get_screen. testConnectorAuth probe: tools/list. TypeScript clean.
expecting: User's Stitch API key now passes Test Connection AND runtime execution succeeds.
next_action: User verifies in production

## Symptoms
<!-- Written during gathering, then IMMUTABLE -->

expected: Stitch connector node executes workflow using BYOK key (same key that passes Test Connection in Settings → API Keys)
actual: Workflow fails at Stitch node; UI error log shows only the literal string "stitch" — no status code, no message body, no stack
errors: UI displays the literal text "stitch" as the error message
reproduction: |
  1. In Settings → API Keys, add/select Stitch (Google) key and click Test Connection — passes
  2. Build a workflow with a Stitch connector node
  3. Run the workflow
  4. Stitch node fails; error log shows only "stitch"
started: currently reproducible in production (modular9.vercel.app)

## Eliminated
<!-- APPEND only - prevents re-investigating -->

- hypothesis: Error message "stitch" comes from throw new Error(pluginId) somewhere
  evidence: Searched entire codebase — no code throws pluginId as error message. Error comes from empty raw string.
  timestamp: 2026-04-24T01:30:00Z

- hypothesis: DNS failure on stitch.googleapis.com
  evidence: Domain resolves and returns HTTP responses (401 for /v1/projects, 404 for /v1/generate)
  timestamp: 2026-04-24T01:30:00Z

- hypothesis: connectorConfig.action is empty string
  evidence: Worker has guard: if (!cConfig || !cConfig.action) throw new Error(`Connector config missing for ${nodePluginId}`). This would produce a different message, not "stitch".
  timestamp: 2026-04-24T01:30:00Z

- hypothesis: /v1/projects is the correct REST endpoint and 401 is just an auth issue
  evidence: Stitch has NO public REST API at /v1/. The real API is MCP-over-HTTP at stitch.googleapis.com/mcp. The /v1/projects path is an AppCompanionAgentService internal path that is not part of the public API. Confirmed via official SDK (google-labs-code/stitch-sdk) which documents baseUrl as stitch.googleapis.com/mcp.
  timestamp: 2026-04-24T02:00:00Z

- hypothesis: Bearer token auth is correct and the key type is the problem
  evidence: The correct header for API key auth is X-Goog-Api-Key (not Authorization: Bearer, not ?key= param). Bearer is only correct for OAuth2 access tokens. The testConnectorAuth code was using Bearer for both cases which explains why API keys always 401.
  timestamp: 2026-04-24T02:00:00Z

## Evidence
<!-- APPEND only - facts discovered -->

- timestamp: 2026-04-24T01:00:00Z
  checked: stitch plugin.json
  found: plugin has id="stitch", name="Stitch", skills=["connector"] — only one plugin.json, no subdirectory structure
  implication: This is a legacy plugin. plugin.name is "Stitch" (capital S).

- timestamp: 2026-04-24T01:00:00Z
  checked: executeStitch function (connector-executor.ts ~2805)
  found: Always uses Authorization: Bearer ${apiKey}. Supported actions: generate, get_html, get_image. Default case returns "Unknown Stitch action: ${config.action}". No try/catch — if fetch throws, exception propagates.
  implication: If stitch.googleapis.com/v1/{action} doesn't exist, fetch throws TypeError. Error message would not be "stitch".

- timestamp: 2026-04-24T01:00:00Z
  checked: testConnectorAuth stitch case (connector-executor.ts ~2347)
  found: Tests https://stitch.googleapis.com/v1/projects with Bearer token, then ?key= fallback. Returns ok:true if EITHER request succeeds. Runtime uses only Bearer.
  implication: If user has an API key that works with ?key= style (e.g., AIza...), Test passes but runtime fails with 401/403.

- timestamp: 2026-04-24T01:00:00Z
  checked: connector error handling in inline-executor.ts
  found: Connector catch block uses errMsg = connErr?.message ?? "Connector execution failed" and publishes it raw via node:error. Does NOT call normalizeError. So whatever message is in connErr becomes the UI error.
  implication: For "stitch" to appear as the error, connErr.message must literally equal "stitch". This is only possible if something explicitly throws new Error("stitch") or { message: "stitch" }.

- timestamp: 2026-04-24T01:00:00Z
  checked: execution card rendering (execution-card.tsx)
  found: Card header = nodeName, error body = error field. nodeName comes from node.data.pluginName ?? "Unknown". If pluginName="stitch", header shows "stitch".
  implication: User might be reporting the NODE NAME as the "error", not the actual error.message field. The actual error might be empty, hidden, or in a different display area.

- timestamp: 2026-04-24T01:00:00Z
  checked: stitch.googleapis.com — the alleged API endpoint
  found: stitch.googleapis.com IS a real domain (Google Stitch / AppCompanionAgentService). /v1/projects returns 401 with JSON body (real API). /v1/generate returns 404 with EMPTY body. /v1/export/html and /v1/export/image also return 404 empty. POST /v1/projects = CreateProject (real endpoint). GET /v1/projects/{id} = GetProject (real).
  implication: The generate/export endpoints were WRONG paths. Correct path for generate is POST /v1/projects. Export endpoints don't appear to exist yet. The empty body from the 404 was the proximate cause of the empty error message.

- timestamp: 2026-04-24T01:30:00Z
  checked: execution-card.tsx error rendering
  found: `{status === 'error' && error && ...}` — the && error check is falsy for empty string ""
  implication: Any connector that returns an empty raw string produces throw new Error("") which makes errMsg="" which makes the error UI block hidden. User sees only the card title (node name) on a failed card.

- timestamp: 2026-04-24T01:30:00Z
  checked: inline-executor.ts and execution.worker.ts connector catch blocks
  found: `const errMsg = connErr?.message ?? "Connector execution failed"` — ?? does not catch empty string, only null/undefined
  implication: empty error message passes through as "" to the UI publish.

- timestamp: 2026-04-24T02:00:00Z
  checked: Google Stitch official SDK (google-labs-code/stitch-sdk) and MCP server docs (stitch.withgoogle.com/docs/mcp/setup/)
  found: |
    1. The real Stitch API base URL is https://stitch.googleapis.com/mcp (MCP-over-HTTP), NOT /v1/
    2. API key auth uses header X-Goog-Api-Key: <key>, NOT Authorization: Bearer
    3. OAuth2 access token auth uses Authorization: Bearer <token>
    4. Available MCP tools: generate_screen_from_text, create_project, get_screen, get_screen_code
    5. The SDK's StitchToolClient is configured with { apiKey, baseUrl: "https://stitch.googleapis.com/mcp" }
    6. Stitch API Keys (from stitch.withgoogle.com Settings) are NOT AIza-prefixed Gemini keys — they are distinct keys from the Stitch platform
    7. The test-connection path was also wrong: GET https://stitch.googleapis.com/v1/projects with Bearer will always 401 for any Stitch API key
  implication: |
    The entire connector is hitting the wrong endpoint with the wrong auth shape.
    The 401 is because /v1/projects requires GCP OAuth token (internal service), not a Stitch API key.
    Stitch API keys work ONLY against the /mcp endpoint with X-Goog-Api-Key header.
    testConnectorAuth also needs to be rewritten to hit /mcp with X-Goog-Api-Key.

## Resolution
<!-- OVERWRITE as understanding evolves -->

root_cause: |
  The Stitch connector is built against a phantom REST API (/v1/projects) with wrong auth (Bearer).
  The real Stitch API is MCP-over-HTTP at stitch.googleapis.com/mcp.
  API key auth requires X-Goog-Api-Key header, not Authorization: Bearer.
  The 401 error message "Ensure you have a valid GCP OAuth token or API key with Stitch API enabled" is literally true:
  /v1/projects IS a GCP-internal endpoint that needs a GCP OAuth2 service account token — not a Stitch API key.
  So the user's Stitch API key is valid, but it's being sent to the wrong place.

fix: |
  Rewrote executeStitch and testConnectorAuth stitch case (connector-executor.ts):
  1. Base URL: https://stitch.googleapis.com/mcp (not /v1/)
  2. Auth: X-Goog-Api-Key header for Stitch API keys; Authorization: Bearer for ya29.* OAuth tokens
  3. MCP JSON-RPC 2.0 protocol: POST /mcp with { jsonrpc: "2.0", method: "tools/call", params: { name, arguments } }
  4. Actions: generate → generate_screen_from_text, get_html → get_screen_code, get_image → get_screen
  5. testConnectorAuth probe: tools/list (no side effects, confirms auth directly)
  Committed: 1e8f310

verification: TypeScript clean. Awaiting user production verify.
files_changed:
  - src/lib/execution/connector-executor.ts
  - src/components/canvas/execution-card.tsx
  - src/lib/execution/inline-executor.ts
  - src/workers/execution.worker.ts
