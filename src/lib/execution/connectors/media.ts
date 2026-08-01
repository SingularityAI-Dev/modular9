/**
 * Content and media connectors: StoryForge renderer, Firecrawl, Stitch.
 *
 */

import type { ConnectorConfig, ConnectorResult } from "./types"
import { mergedSignal } from "./http"

export async function executeStoryForgeRenderer(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal
): Promise<ConnectorResult> {
  // Auth: config.auth.api_key — maps to STORYFORGE_API_KEY env var
  const apiKey = config.auth.api_key
  if (!apiKey) return { success: false, data: null, raw: 'StoryForge API key is required' }

  // Base URL from config.auth.render_url (canonical, matches testConnectorAuth)
  // Falls back to config.params.render_url for backward compatibility, then default
  const baseUrl = (config.auth.render_url || config.params.render_url || 'https://storyforge-vfm5.onrender.com').replace(/\/$/, '')

  const headers: Record<string, string> = {
    'X-API-Key': apiKey,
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
  const submitMerged = mergedSignal(signal, 60_000) // 60s timeout for submission
  let submitRes: Response
  let submitText: string
  try {
    submitRes = await fetch(`${baseUrl}/api/render`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: submitMerged.signal,
    })

    submitText = await submitRes.text()
  } finally {
    submitMerged.cleanup()
  }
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

    // Wait 30s before polling (first poll after 30s). The abort listener is
    // removed when the timer fires normally, so the loop no longer accumulates
    // one {once:true} listener on the run-level signal per iteration.
    await new Promise<void>((resolve, reject) => {
      const onAbort = () => { clearTimeout(timer); reject(signal?.reason ?? new Error('Aborted')) }
      const timer = setTimeout(() => {
        signal?.removeEventListener('abort', onAbort)
        resolve()
      }, pollInterval)
      if (signal) {
        signal.addEventListener('abort', onAbort, { once: true })
      }
    }).catch(() => {
      return // signal aborted during wait
    })

    // If aborted during sleep
    if (signal?.aborted) {
      return { success: false, data: { job_id: jobId, status: 'aborted' }, raw: 'Aborted by caller' }
    }

    const pollMerged = mergedSignal(signal, 30_000)
    let pollRes: Response
    let pollText: string
    try {
      pollRes = await fetch(`${baseUrl}/api/render/${jobId}`, {
        method: 'GET',
        headers: { 'X-API-Key': apiKey },
        signal: pollMerged.signal,
      })

      pollText = await pollRes.text()
    } finally {
      pollMerged.cleanup()
    }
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

// ---------------------------------------------------------------------------
// Firecrawl
// ---------------------------------------------------------------------------

export async function executeFirecrawl(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const apiKey = config.auth.api_key
  if (!apiKey) return { success: false, data: null, raw: 'Firecrawl API key is required' }

  const baseUrl = 'https://api.firecrawl.dev/v1'
  const headers: Record<string, string> = {
    'Authorization': `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  }
  const merged = mergedSignal(signal, timeout)
  const sig = merged.signal

  try {
  switch (config.action) {
    case 'scrape': {
      const url = config.params.url || upstream
      if (!url) return { success: false, data: null, raw: 'URL is required for scrape action' }
      const res = await fetch(`${baseUrl}/scrape`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ url, formats: ['markdown', 'html'] }),
        signal: sig,
      })
      const text = await res.text()
      let data: unknown = {}
      try { data = JSON.parse(text) } catch { /* keep empty */ }
      return { success: res.ok, data, raw: text }
    }
    case 'crawl': {
      const url = config.params.url || upstream
      if (!url) return { success: false, data: null, raw: 'URL is required for crawl action' }
      const res = await fetch(`${baseUrl}/crawl`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ url, limit: parseInt(config.params.limit || '10') }),
        signal: sig,
      })
      const text = await res.text()
      let data: unknown = {}
      try { data = JSON.parse(text) } catch { /* keep empty */ }
      return { success: res.ok, data, raw: text }
    }
    case 'extract': {
      const url = config.params.url || upstream
      if (!url) return { success: false, data: null, raw: 'URL is required for extract action' }
      const res = await fetch(`${baseUrl}/extract`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ urls: [url], prompt: config.params.prompt || upstream }),
        signal: sig,
      })
      const text = await res.text()
      let data: unknown = {}
      try { data = JSON.parse(text) } catch { /* keep empty */ }
      return { success: res.ok, data, raw: text }
    }
    default:
      return { success: false, data: null, raw: `Unknown Firecrawl action: ${config.action}` }
  }
  } finally {
    merged.cleanup()
  }
}

// ---------------------------------------------------------------------------
// Stitch
// ---------------------------------------------------------------------------

export async function executeStitch(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const apiKey = config.auth.api_key
  if (!apiKey) return { success: false, data: null, raw: 'Stitch API key is required' }

  // Stitch's public API is MCP-over-HTTP at /mcp.
  // API keys from stitch.withgoogle.com Settings use X-Goog-Api-Key header.
  // OAuth2 access tokens (ya29...) use Authorization: Bearer.
  const mcpUrl = 'https://stitch.googleapis.com/mcp'
  const isOAuthToken = apiKey.startsWith('ya29.')
  const authHeaders: Record<string, string> = isOAuthToken
    ? { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' }
    : { 'X-Goog-Api-Key': apiKey, 'Content-Type': 'application/json' }
  const merged = mergedSignal(signal, timeout)
  const sig = merged.signal

  /**
   * Call a Stitch MCP tool via JSON-RPC 2.0 over HTTP.
   * Ensures raw is never empty — synthesizes "status statusText" when the body is blank.
   */
  async function stitchToolCall(toolName: string, args: Record<string, unknown>): Promise<ConnectorResult> {
    const res = await fetch(mcpUrl, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name: toolName, arguments: args },
      }),
      signal: sig,
    })
    const text = await res.text()
    const raw = text.trim() || `${res.status} ${res.statusText || 'Unknown error'}`
    let data: unknown = {}
    try { data = JSON.parse(text) } catch { /* keep empty */ }
    return { success: res.ok, data, raw }
  }

  try {
    switch (config.action) {
      case 'generate':
        return await stitchToolCall('generate_screen_from_text', {
          prompt: upstream,
          style: config.params.style || 'modern',
        })
      case 'get_html': {
        const screenId = config.params.design_id
        if (!screenId) return { success: false, data: null, raw: 'design_id is required for get_html action' }
        return await stitchToolCall('get_screen_code', { screen_id: screenId })
      }
      case 'get_image': {
        const screenId = config.params.design_id
        if (!screenId) return { success: false, data: null, raw: 'design_id is required for get_image action' }
        return await stitchToolCall('get_screen', { screen_id: screenId, format: config.params.format || 'png' })
      }
      default:
        return { success: false, data: null, raw: `Unknown Stitch action: ${config.action}` }
    }
  } finally {
    merged.cleanup()
  }
}

// ---------------------------------------------------------------------------
// Claude Code
// ---------------------------------------------------------------------------

// execFile's `env` REPLACES the process environment for the child rather than
// merging, so this allow-list must carry everything the claude CLI genuinely
// needs (PATH resolution, proxy, locale, CA certs) while withholding every
// server secret (DB URL, ENCRYPTION_KEY, provider keys, OAuth, Stripe, Upstash)
// and NODE_OPTIONS (a module-injection vector into the child). Only defined keys
// are materialised; ANTHROPIC_/CLAUDE_ prefixed vars pass through so BYOK auth
// and CLI config still reach the child.
