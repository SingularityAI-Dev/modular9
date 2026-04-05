---
phase: quick-2
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
  - src/plugins/storyforge-renderer/plugin.json
  - src/lib/execution/connector-executor.ts
autonomous: true
requirements: [QUICK-2]

must_haves:
  truths:
    - "StoryForge Renderer appears in plugin registry as an integration connector"
    - "Executing the connector POSTs to /api/render and polls until complete or timeout"
    - "Output contains video_url, job_id, and status"
  artifacts:
    - path: "src/plugins/storyforge-renderer/plugin.json"
      provides: "Plugin manifest for StoryForge Renderer"
      contains: "storyforge-renderer"
    - path: "src/lib/execution/connector-executor.ts"
      provides: "executeStoryForgeRenderer function and dispatcher entry"
      exports: ["executeConnector"]
  key_links:
    - from: "src/lib/execution/connector-executor.ts"
      to: "STORYFORGE_RENDER_URL env var"
      via: "fetch POST then polling GET"
      pattern: "STORYFORGE_RENDER_URL"
---

<objective>
Add a StoryForge Renderer connector plugin that calls the StoryForge API to render video from script input. It submits a render job via POST, then polls for completion.

Purpose: Enable workflows to produce video output from AI-generated scripts.
Output: New plugin directory + connector executor function.
</objective>

<execution_context>
@/Users/rainierpotgieter/.claude/get-shit-done/workflows/execute-plan.md
@/Users/rainierpotgieter/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@src/lib/execution/connector-executor.ts (pattern reference — see executeGitHub, executeSendGrid for conventions)
@src/plugins/sendgrid/plugin.json (plugin.json pattern reference)
</context>

<tasks>

<task type="auto">
  <name>Task 1: Create StoryForge Renderer plugin manifest</name>
  <files>src/plugins/storyforge-renderer/plugin.json</files>
  <action>
Create `src/plugins/storyforge-renderer/plugin.json` following the existing connector pattern:

```json
{
  "id": "storyforge-renderer",
  "name": "StoryForge Renderer",
  "version": "1.0.0",
  "description": "Render video from script input via the StoryForge API",
  "icon": "video",
  "color": "#8B5CF6",
  "category": "integrations",
  "skills": ["connector"]
}
```
  </action>
  <verify>
    <automated>node -e "const j = require('./src/plugins/storyforge-renderer/plugin.json'); if(j.id !== 'storyforge-renderer' || !j.skills.includes('connector')) throw 'bad manifest'; console.log('OK')"</automated>
  </verify>
  <done>plugin.json exists at src/plugins/storyforge-renderer/ with id "storyforge-renderer", category "integrations", skills ["connector"]</done>
</task>

<task type="auto">
  <name>Task 2: Add StoryForge Renderer executor to connector-executor.ts</name>
  <files>src/lib/execution/connector-executor.ts</files>
  <action>
Three changes to `src/lib/execution/connector-executor.ts`:

1. **Add to CONNECTOR_PLUGIN_IDS array:** Insert `'storyforge-renderer'` at the end of the array (before the `] as const`).

2. **Add case to executeConnector switch:** Add `case 'storyforge-renderer': return executeStoryForgeRenderer(config, upstreamContent, signal)` — note: NO default timeout param since this connector has its own long-polling timeout (10 min).

3. **Add executeStoryForgeRenderer function** at the end of the file (before the closing). Implementation details:

```typescript
async function executeStoryForgeRenderer(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal
): Promise<ConnectorResult> {
  // Auth: config.auth.api_key — maps to STORYFORGE_API_KEY env var
  const apiKey = config.auth.api_key
  if (!apiKey) return { success: false, data: null, raw: 'StoryForge API key is required' }

  // Base URL from config.params.render_url — maps to STORYFORGE_RENDER_URL env var
  // Falls back to a sensible default
  const baseUrl = (config.params.render_url || 'https://api.storyforge.ai').replace(/\/$/, '')

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  }

  // Only action is "render" for now
  // Build render payload from upstream content (script) and params
  const script = upstream || config.params.script || ''
  if (!script) return { success: false, data: null, raw: 'Script content is required (provide via upstream or params.script)' }

  const body: Record<string, unknown> = {
    script,
    title: config.params.title || 'Untitled',
  }
  if (config.params.voice) body.voice = config.params.voice
  if (config.params.resolution) body.resolution = config.params.resolution

  // Step 1: Submit render job
  const submitRes = await fetch(`${baseUrl}/api/render`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: mergedSignal(signal, 60_000), // 60s timeout for submission
  })

  const submitText = await submitRes.text()
  let submitData: Record<string, unknown> = {}
  try { submitData = JSON.parse(submitText) } catch { /* keep empty */ }

  if (!submitRes.ok) {
    return { success: false, data: submitData, raw: `Submit failed: ${submitRes.status} ${submitRes.statusText}: ${submitText.slice(0, 500)}` }
  }

  const jobId = (submitData.job_id || submitData.jobId || submitData.id) as string | undefined
  if (!jobId) {
    return { success: false, data: submitData, raw: 'No job_id returned from render submission' }
  }

  // Step 2: Poll for completion — every 30s, max 10 min
  const pollInterval = 30_000
  const maxWait = 10 * 60 * 1000 // 10 minutes
  const deadline = Date.now() + maxWait

  while (Date.now() < deadline) {
    // Check abort signal
    if (signal?.aborted) {
      return { success: false, data: { job_id: jobId, status: 'aborted' }, raw: 'Aborted by caller' }
    }

    // Wait 30s before polling (first poll after 30s)
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, pollInterval)
      if (signal) {
        signal.addEventListener('abort', () => { clearTimeout(timer); reject(new Error('Aborted')) }, { once: true })
      }
    }).catch(() => {
      return // signal aborted during wait
    })

    // If aborted during sleep
    if (signal?.aborted) {
      return { success: false, data: { job_id: jobId, status: 'aborted' }, raw: 'Aborted by caller' }
    }

    const pollRes = await fetch(`${baseUrl}/api/render/${jobId}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: mergedSignal(signal, 30_000),
    })

    const pollText = await pollRes.text()
    let pollData: Record<string, unknown> = {}
    try { pollData = JSON.parse(pollText) } catch { /* keep empty */ }

    if (!pollRes.ok) {
      return { success: false, data: pollData, raw: `Poll failed: ${pollRes.status}: ${pollText.slice(0, 500)}` }
    }

    const status = (pollData.status as string || '').toLowerCase()

    if (status === 'complete' || status === 'completed' || status === 'done') {
      return {
        success: true,
        data: {
          video_url: pollData.video_url || pollData.videoUrl || pollData.url || '',
          job_id: jobId,
          status: 'complete',
        },
        raw: pollText,
      }
    }

    if (status === 'failed' || status === 'error') {
      return {
        success: false,
        data: { job_id: jobId, status: 'failed', error: pollData.error || pollData.message || '' },
        raw: pollText,
      }
    }

    // Otherwise still processing — continue polling
  }

  // Timed out
  return {
    success: false,
    data: { job_id: jobId, status: 'timeout' },
    raw: `Render job ${jobId} did not complete within 10 minutes`,
  }
}
```

Key points:
- Use the existing `mergedSignal` helper for fetch timeouts.
- Use the existing `apiCall` helper is NOT suitable here because we need custom polling logic.
- Polling waits 30s between checks and respects AbortSignal during the sleep.
- Accept multiple variations of API response field names (job_id/jobId/id, video_url/videoUrl/url, complete/completed/done).
- The function accesses `mergedSignal` which is already defined in the file scope.
  </action>
  <verify>
    <automated>npx tsc --noEmit --pretty 2>&1 | head -30</automated>
  </verify>
  <done>
    - "storyforge-renderer" is in CONNECTOR_PLUGIN_IDS
    - Switch case routes to executeStoryForgeRenderer
    - Function submits POST /api/render then polls GET /api/render/:job_id every 30s with 10min timeout
    - Returns { video_url, job_id, status } on success
    - TypeScript compiles without errors
  </done>
</task>

</tasks>

<verification>
- `npx tsc --noEmit` passes (no type errors)
- plugin.json is valid JSON with correct id and connector skill
- `grep -c 'storyforge-renderer' src/lib/execution/connector-executor.ts` returns at least 3 (array entry, case, function)
</verification>

<success_criteria>
StoryForge Renderer plugin is registered as a connector, and executing it submits a render job then polls for completion, returning video_url/job_id/status. TypeScript compiles cleanly.
</success_criteria>

<output>
After completion, create `.planning/quick/2-build-a-storyforge-renderer-connector-no/2-SUMMARY.md`
</output>
