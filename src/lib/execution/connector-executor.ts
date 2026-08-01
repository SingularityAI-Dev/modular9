/**
 * Connector Executor — direct API calls for native integration nodes.
 *
 * Each connector bypasses the LLM entirely and calls the target service's
 * REST API using credentials stored in node.data.connectorConfig.
 *
 * Upstream node output is injected as the body/content/description field
 * automatically so LLM-generated content flows into the action.
 */

import { execSync } from 'child_process'
import path from 'node:path'
import { getErrorMessage } from '@/lib/error-message'

// Resolve the absolute path to the claude CLI at module load time.
// Strategy 1: CLAUDE_CLI_PATH env var (explicit override — useful for IDE launches).
// Strategy 2: zsh login shell (sources ~/.zprofile, works even when the parent process
//   was launched with a stripped PATH from an IDE/non-login shell).
// Strategy 3: plain `which claude` (inherits process.env.PATH).
// Strategy 4: null — prod/CI without the CLI; execFile falls back to the bare 'claude'
//   string, giving an ENOENT that the classifier surfaces as a friendly "not found" message.
let CLAUDE_CLI_PATH: string | null = process.env.CLAUDE_CLI_PATH?.trim() || null
if (!CLAUDE_CLI_PATH) {
  try {
    const resolved = execSync('/bin/zsh -l -c "which claude"', { encoding: 'utf8' }).trim()
    CLAUDE_CLI_PATH = resolved || null
  } catch {
    try {
      const resolved = execSync('which claude', { shell: '/bin/sh', encoding: 'utf8' }).trim()
      CLAUDE_CLI_PATH = resolved || null
    } catch {
      CLAUDE_CLI_PATH = null
    }
  }
}
console.log(`[claude-code] CLAUDE_CLI_PATH: ${CLAUDE_CLI_PATH ?? '(unresolved)'}`)

export const CONNECTOR_PLUGIN_IDS = [
  'github',
  'slack',
  'notion',
  'hubspot',
  'zendesk',
  'google-drive',
  'gmail',
  'outlook',
  'mailchimp',
  'sendgrid',
  'mailerlite',
  'klaviyo',
  'webhook',
  'twitter',
  'linkedin-connector',
  'instagram',
  'youtube-connector',
  'facebook-pages',
  'supabase',
  'storyforge-renderer',
  'firecrawl',
  'stitch',
  'claude-code',
  'browserbase',
  'vercel-connector',
  'whatsapp',
  'telegram',
  'discord',
  'clickup',
  'noyz-machine',
  'neon',
  'upstash',
  'elevenlabs',
  'trigger-dev',
  'render',
  'openclaw',
  'notebooklm',
  'vertex-ai',
  'google-search-console',
  'google-pagespeed',
  'google-indexing',
  'google-knowledge-graph',
  'google-safe-browsing',
  'google-site-verification',
  'ahrefs-connector',
  'semrush-connector',
] as const

export type ConnectorPluginId = (typeof CONNECTOR_PLUGIN_IDS)[number]

export interface ConnectorConfig {
  action: string
  auth: Record<string, string>
  params: Record<string, string>
}

export interface ConnectorResult {
  success: boolean
  data: unknown
  raw: string
}

// ---------------------------------------------------------------------------
// Main dispatcher
// ---------------------------------------------------------------------------

export async function executeConnector(
  pluginId: string,
  config: ConnectorConfig,
  upstreamContent: string,
  signal?: AbortSignal
): Promise<ConnectorResult> {
  const timeout = 30_000

  switch (pluginId) {
    case 'github':
      return executeGitHub(config, upstreamContent, signal, timeout)
    case 'slack':
      return executeSlack(config, upstreamContent, signal, timeout)
    case 'notion':
      return executeNotion(config, upstreamContent, signal, timeout)
    case 'hubspot':
      return executeHubSpot(config, upstreamContent, signal, timeout)
    case 'zendesk':
      return executeZendesk(config, upstreamContent, signal, timeout)
    case 'google-drive':
      return executeGoogleDrive(config, upstreamContent, signal, timeout)
    case 'gmail':
      return executeGmail(config, upstreamContent, signal, timeout)
    case 'outlook':
      return executeOutlook(config, upstreamContent, signal, timeout)
    case 'mailchimp':
      return executeMailchimp(config, upstreamContent, signal, timeout)
    case 'sendgrid':
      return executeSendGrid(config, upstreamContent, signal, timeout)
    case 'mailerlite':
      return executeMailerlite(config, upstreamContent, signal, timeout)
    case 'klaviyo':
      return executeKlaviyo(config, upstreamContent, signal, timeout)
    case 'webhook':
      return executeWebhook(config, upstreamContent, signal, timeout)
    case 'twitter':
      return executeTwitter(config, upstreamContent, signal, timeout)
    case 'linkedin-connector':
      return executeLinkedIn(config, upstreamContent, signal, timeout)
    case 'instagram':
      return executeInstagram(config, upstreamContent, signal, timeout)
    case 'youtube-connector':
      return executeYouTube(config, upstreamContent, signal, timeout)
    case 'facebook-pages':
      return executeFacebookPages(config, upstreamContent, signal, timeout)
    case 'supabase':
      return executeSupabase(config, upstreamContent, signal, timeout)
    case 'storyforge-renderer':
      return executeStoryForgeRenderer(config, upstreamContent, signal)
    case 'firecrawl':
      return executeFirecrawl(config, upstreamContent, signal, timeout)
    case 'stitch':
      return executeStitch(config, upstreamContent, signal, timeout)
    case 'claude-code':
      return executeClaudeCode(config, upstreamContent, signal, timeout)
    case 'browserbase':
      return executeBrowserbase(config, upstreamContent, signal, timeout)
    case 'vercel-connector':
      return executeVercelConnector(config, upstreamContent, signal, timeout)
    case 'whatsapp':
      return executeWhatsApp(config, upstreamContent, signal, timeout)
    case 'telegram':
      return executeTelegram(config, upstreamContent, signal, timeout)
    case 'discord':
      return executeDiscord(config, upstreamContent, signal, timeout)
    case 'clickup':
      return executeClickUp(config, upstreamContent, signal, timeout)
    case 'noyz-machine':
      return executeNoyzMachine(config, upstreamContent, signal, timeout)
    case 'neon':
      return executeNeon(config, upstreamContent, signal, timeout)
    case 'upstash':
      return executeUpstash(config, upstreamContent, signal, timeout)
    case 'elevenlabs':
      return executeElevenLabs(config, upstreamContent, signal, timeout)
    case 'trigger-dev':
      return executeTriggerDev(config, upstreamContent, signal, timeout)
    case 'render':
      return executeRender(config, upstreamContent, signal, timeout)
    case 'openclaw':
      return executeOpenClaw(config, upstreamContent, signal, timeout)
    case 'notebooklm':
      return executeNotebookLM(config, upstreamContent, signal, timeout)
    case 'vertex-ai':
      return executeVertexAI(config, upstreamContent, signal, timeout)
    case 'google-search-console':
      return executeGoogleSearchConsole(config, upstreamContent, signal, timeout)
    case 'google-pagespeed':
      return executeGooglePageSpeed(config, upstreamContent, signal, timeout)
    case 'google-indexing':
      return executeGoogleIndexing(config, upstreamContent, signal, timeout)
    case 'google-knowledge-graph':
      return executeGoogleKnowledgeGraph(config, upstreamContent, signal, timeout)
    case 'google-safe-browsing':
      return executeGoogleSafeBrowsing(config, upstreamContent, signal, timeout)
    case 'google-site-verification':
      return executeGoogleSiteVerification(config, upstreamContent, signal, timeout)
    case 'ahrefs-connector':
      return executeAhrefs(config, upstreamContent, signal, timeout)
    case 'semrush-connector':
      return executeSEMrush(config, upstreamContent, signal, timeout)
    default:
      return { success: false, data: null, raw: `Unknown connector: ${pluginId}` }
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export interface MergedSignal {
  signal: AbortSignal
  /**
   * Detaches the outer-signal listener and clears the timeout timer. MUST be
   * called when the guarded call settles: the outer signal is the long-lived
   * run-level controller, so an uncollected {once:true} listener per call is a
   * leak (the StoryForge poll loop used to accumulate one per 30s iteration).
   */
  cleanup: () => void
}

/**
 * Combines the caller's run-level AbortSignal with a per-call timeout.
 *
 * The outer signal's abort REASON is propagated onto the merged signal so a
 * user cancel surfaces as "Execution cancelled by user" (not a bare
 * AbortError that the error normalizer would misclassify as a timeout).
 * The timeout branch aborts with a distinguishable TimeoutError reason.
 *
 * Exported for unit tests (reason propagation + listener cleanup).
 */
export function mergedSignal(signal?: AbortSignal, timeoutMs?: number): MergedSignal {
  const controller = new AbortController()
  const ms = timeoutMs ?? 30_000
  const timer = setTimeout(() => {
    controller.abort(new DOMException(`Connector call timed out after ${ms}ms`, 'TimeoutError'))
  }, ms)

  if (!signal) {
    return { signal: controller.signal, cleanup: () => clearTimeout(timer) }
  }

  if (signal.aborted) {
    clearTimeout(timer)
    controller.abort(signal.reason)
    return { signal: controller.signal, cleanup: () => {} }
  }

  const onAbort = () => {
    clearTimeout(timer)
    controller.abort(signal.reason)
  }
  signal.addEventListener('abort', onAbort, { once: true })
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer)
      signal.removeEventListener('abort', onAbort)
    },
  }
}

async function apiCall(
  url: string,
  opts: RequestInit,
  signal?: AbortSignal,
  timeoutMs?: number
): Promise<ConnectorResult> {
  const merged = mergedSignal(signal, timeoutMs)
  try {
    const res = await fetch(url, { ...opts, signal: merged.signal })
    const text = await res.text()
    let data: unknown = text
    try { data = JSON.parse(text) } catch { /* keep as string */ }

    if (!res.ok) {
      return { success: false, data, raw: `${res.status} ${res.statusText}: ${text.slice(0, 500)}` }
    }
    return { success: true, data, raw: text }
  } finally {
    merged.cleanup()
  }
}

// ---------------------------------------------------------------------------
// GitHub
// ---------------------------------------------------------------------------

// Read-action caps: connector output flows verbatim into the downstream
// node's prompt, so bound it well below model context limits.
const GITHUB_MAX_FILE_CHARS = 65_536 // ~16k tokens per file
const GITHUB_MAX_TOTAL_CHARS = 262_144 // ~64k tokens per get_contents call
const GITHUB_MAX_TREE_ENTRIES = 2_000

/** Encode a repo path segment-by-segment so slashes survive but spaces etc. don't break the URL. */
function encodeRepoPath(path: string): string {
  return path.split('/').map(encodeURIComponent).join('/')
}

async function executeGitHub(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const token = config.auth.token
  if (!token) return { success: false, data: null, raw: 'GitHub token is required' }

  const repo = config.params.repo // owner/repo
  if (!repo) return { success: false, data: null, raw: 'Repository (owner/repo) is required' }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'X-GitHub-Api-Version': '2022-11-28',
  }

  const base = `https://api.github.com/repos/${repo}`

  switch (config.action) {
    case 'create_issue':
      return apiCall(`${base}/issues`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          title: config.params.title || 'New Issue',
          body: upstream || config.params.body || '',
          labels: config.params.labels ? config.params.labels.split(',').map((l) => l.trim()) : [],
        }),
      }, signal, timeout)

    case 'add_pr_comment':
      return apiCall(`${base}/issues/${config.params.pr_number}/comments`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ body: upstream || config.params.body || '' }),
      }, signal, timeout)

    case 'comment_issue':
      // Same endpoint family as add_pr_comment — GitHub treats PRs as issues
      return apiCall(`${base}/issues/${config.params.issue_number}/comments`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ body: upstream || config.params.body || '' }),
      }, signal, timeout)

    case 'create_pr':
      return apiCall(`${base}/pulls`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          title: config.params.title || 'New PR',
          body: upstream || config.params.body || '',
          head: config.params.head || '',
          base: config.params.base || 'main',
        }),
      }, signal, timeout)

    case 'get_pr_diff':
      return apiCall(`${base}/pulls/${config.params.pr_number}`, {
        method: 'GET',
        headers: { ...headers, Accept: 'application/vnd.github.diff' },
      }, signal, timeout)

    case 'get_contents': {
      // Read real source so downstream specialists analyze actual code, not
      // generated guesses. Comma-separated paths supported ("tree + selected
      // files" pattern); a directory path yields an entry listing. Output is
      // plain text so the worker passes it verbatim as the next node's input.
      const refQuery = config.params.ref ? `?ref=${encodeURIComponent(config.params.ref)}` : ''
      const paths = (config.params.path || '')
        .split(',')
        .map((p) => p.trim().replace(/^\/+/, ''))
        .filter(Boolean)
      if (paths.length === 0) paths.push('') // blank path = repo root listing

      const sections: string[] = []
      let total = 0
      for (const path of paths) {
        const res = await apiCall(`${base}/contents/${encodeRepoPath(path)}${refQuery}`, {
          method: 'GET',
          headers,
        }, signal, timeout)
        if (!res.success) {
          return { success: false, data: null, raw: `get_contents failed for "${path || '/'}": ${res.raw}` }
        }

        const entry = res.data
        if (Array.isArray(entry)) {
          // Directory: list entries so the model can pick files to read next
          const listing = entry
            .map((e) => {
              const it = e as { type?: string; path?: string; size?: number }
              return `${it.type === 'dir' ? 'dir ' : 'file'}  ${it.path ?? ''}${it.type === 'file' && it.size != null ? ` (${it.size} bytes)` : ''}`
            })
            .join('\n')
          sections.push(`=== ${path || '/'} (directory) ===\n${listing}`)
        } else if (entry && typeof entry === 'object' && typeof (entry as { content?: unknown }).content === 'string') {
          let text = Buffer.from((entry as { content: string }).content, 'base64').toString('utf8')
          if (text.length > GITHUB_MAX_FILE_CHARS) {
            text = `${text.slice(0, GITHUB_MAX_FILE_CHARS)}\n... [truncated: file exceeds ${GITHUB_MAX_FILE_CHARS} chars]`
          }
          sections.push(`=== ${path} ===\n${text}`)
        } else {
          // Submodule / symlink / >1MB file (API omits content)
          sections.push(`=== ${path} ===\n[content unavailable: not a readable file, or larger than the GitHub contents API 1MB limit]`)
        }

        total += sections[sections.length - 1]!.length
        if (total > GITHUB_MAX_TOTAL_CHARS) {
          sections.push(`... [truncated: total content exceeds ${GITHUB_MAX_TOTAL_CHARS} chars; remaining paths skipped]`)
          break
        }
      }

      const out = sections.join('\n\n')
      return { success: true, data: out, raw: out }
    }

    case 'get_tree': {
      // Recursive file listing for repo structure — pair with get_contents
      // to ground analysis workflows in the actual repo layout.
      const treeRef = config.params.ref || 'HEAD'
      const res = await apiCall(`${base}/git/trees/${encodeURIComponent(treeRef)}?recursive=1`, {
        method: 'GET',
        headers,
      }, signal, timeout)
      if (!res.success) return res

      const tree = (res.data as { tree?: { path?: string; type?: string }[] })?.tree ?? []
      const blobs = tree.filter((e) => e.type === 'blob' && e.path)
      const capped = blobs.slice(0, GITHUB_MAX_TREE_ENTRIES)
      let out = `Repository file tree for ${repo} @ ${treeRef} (${blobs.length} files):\n`
      out += capped.map((e) => e.path).join('\n')
      if (blobs.length > GITHUB_MAX_TREE_ENTRIES) {
        out += `\n... [truncated: ${blobs.length - GITHUB_MAX_TREE_ENTRIES} more files]`
      }
      return { success: true, data: out, raw: out }
    }

    default:
      return { success: false, data: null, raw: `Unknown GitHub action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Slack
// ---------------------------------------------------------------------------

async function executeSlack(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const token = config.auth.token
  if (!token) return { success: false, data: null, raw: 'Slack Bot Token is required' }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  }

  switch (config.action) {
    case 'send_message':
      return apiCall('https://slack.com/api/chat.postMessage', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          channel: config.params.channel || '',
          text: upstream || config.params.text || '',
          ...(config.params.thread_ts ? { thread_ts: config.params.thread_ts } : {}),
        }),
      }, signal, timeout)

    case 'send_blocks': {
      let blocks: unknown[] = []
      try { blocks = JSON.parse(config.params.blocks || '[]') } catch { /* ignore */ }
      return apiCall('https://slack.com/api/chat.postMessage', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          channel: config.params.channel || '',
          text: upstream || 'Workflow output',
          blocks,
        }),
      }, signal, timeout)
    }

    default:
      return { success: false, data: null, raw: `Unknown Slack action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Notion
// ---------------------------------------------------------------------------

async function executeNotion(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const token = config.auth.token
  if (!token) return { success: false, data: null, raw: 'Notion Integration Token is required' }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    'Notion-Version': '2022-06-28',
  }

  const content = upstream || config.params.content || ''

  // Convert plain text to Notion blocks
  const paragraphBlocks = content.split('\n').filter(Boolean).map((line) => ({
    object: 'block' as const,
    type: 'paragraph' as const,
    paragraph: {
      rich_text: [{ type: 'text' as const, text: { content: line } }],
    },
  }))

  switch (config.action) {
    case 'create_page':
      return apiCall('https://api.notion.com/v1/pages', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          parent: { page_id: config.params.parent_page_id || '' },
          properties: {
            title: {
              title: [{ text: { content: config.params.title || 'Untitled' } }],
            },
          },
          children: paragraphBlocks,
        }),
      }, signal, timeout)

    case 'append_to_page':
      return apiCall(`https://api.notion.com/v1/blocks/${config.params.page_id}/children`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ children: paragraphBlocks }),
      }, signal, timeout)

    case 'create_database_entry': {
      let properties: Record<string, unknown> = {}
      try { properties = JSON.parse(config.params.properties || '{}') } catch { /* ignore */ }
      return apiCall('https://api.notion.com/v1/pages', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          parent: { database_id: config.params.database_id || '' },
          properties,
        }),
      }, signal, timeout)
    }

    default:
      return { success: false, data: null, raw: `Unknown Notion action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// HubSpot
// ---------------------------------------------------------------------------

async function executeHubSpot(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const token = config.auth.token
  if (!token) return { success: false, data: null, raw: 'HubSpot Private App Token is required' }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  }

  switch (config.action) {
    case 'create_contact':
      return apiCall('https://api.hubapi.com/crm/v3/objects/contacts', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          properties: {
            email: config.params.email || '',
            firstname: config.params.firstname || '',
            lastname: config.params.lastname || '',
            company: config.params.company || '',
          },
        }),
      }, signal, timeout)

    case 'create_deal':
      return apiCall('https://api.hubapi.com/crm/v3/objects/deals', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          properties: {
            dealname: config.params.dealname || upstream || '',
            dealstage: config.params.stage || '',
            amount: config.params.amount || '',
          },
        }),
      }, signal, timeout)

    case 'add_note':
      return apiCall('https://api.hubapi.com/crm/v3/objects/notes', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          properties: {
            hs_note_body: upstream || config.params.body || '',
            hs_timestamp: new Date().toISOString(),
          },
          associations: config.params.contact_id ? [{
            to: { id: config.params.contact_id },
            types: [{ associationCategory: 'HUBSPOT_DEFINED', associationTypeId: 202 }],
          }] : [],
        }),
      }, signal, timeout)

    default:
      return { success: false, data: null, raw: `Unknown HubSpot action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Zendesk
// ---------------------------------------------------------------------------

async function executeZendesk(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const { token, email, subdomain } = config.auth
  if (!token || !email || !subdomain) {
    return { success: false, data: null, raw: 'Zendesk requires API token, email, and subdomain' }
  }

  const base = `https://${subdomain}.zendesk.com/api/v2`
  const authHeader = 'Basic ' + btoa(`${email}/token:${token}`)
  const headers: Record<string, string> = {
    Authorization: authHeader,
    'Content-Type': 'application/json',
  }

  switch (config.action) {
    case 'create_ticket':
      return apiCall(`${base}/tickets.json`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          ticket: {
            subject: config.params.subject || 'New Ticket',
            description: upstream || config.params.description || '',
            priority: config.params.priority || 'normal',
            ...(config.params.requester_email ? {
              requester: { email: config.params.requester_email },
            } : {}),
          },
        }),
      }, signal, timeout)

    case 'update_ticket':
      return apiCall(`${base}/tickets/${config.params.ticket_id}.json`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          ticket: {
            status: config.params.status || undefined,
            comment: config.params.comment ? { body: config.params.comment } : undefined,
          },
        }),
      }, signal, timeout)

    case 'add_comment':
      return apiCall(`${base}/tickets/${config.params.ticket_id}.json`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          ticket: {
            comment: { body: upstream || config.params.body || '' },
          },
        }),
      }, signal, timeout)

    default:
      return { success: false, data: null, raw: `Unknown Zendesk action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Google Drive
// ---------------------------------------------------------------------------

async function executeGoogleDrive(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const serviceAccountJson = config.auth.service_account_json
  if (!serviceAccountJson) {
    return { success: false, data: null, raw: 'Google Service Account JSON key is required' }
  }

  // Parse service account and get access token via JWT
  let sa: { client_email: string; private_key: string; token_uri: string }
  try {
    sa = JSON.parse(serviceAccountJson)
  } catch {
    return { success: false, data: null, raw: 'Invalid Service Account JSON' }
  }

  const accessToken = await getGoogleAccessToken(sa, signal)
  if (!accessToken) {
    return { success: false, data: null, raw: 'Failed to obtain Google access token' }
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  }

  const content = upstream || config.params.content || ''

  switch (config.action) {
    case 'create_doc': {
      // Step 1: Create empty doc
      const createRes = await apiCall('https://docs.googleapis.com/v1/documents', {
        method: 'POST',
        headers,
        body: JSON.stringify({ title: config.params.title || 'Untitled Document' }),
      }, signal, timeout)

      if (!createRes.success) return createRes
      const docId = (createRes.data as { documentId?: string })?.documentId
      if (!docId) return { success: false, data: createRes.data, raw: 'No document ID returned' }

      // Step 2: Insert content
      if (content) {
        await apiCall(`https://docs.googleapis.com/v1/documents/${docId}:batchUpdate`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            requests: [{
              insertText: { location: { index: 1 }, text: content },
            }],
          }),
        }, signal, timeout)
      }

      return { success: true, data: { documentId: docId, title: config.params.title }, raw: JSON.stringify({ documentId: docId }) }
    }

    case 'upload_file': {
      const mimeType = config.params.mime_type || 'text/plain'
      const metadata: Record<string, unknown> = {
        name: config.params.filename || 'untitled',
        mimeType,
      }
      if (config.params.folder_id) {
        metadata.parents = [config.params.folder_id]
      }

      // Multipart upload
      const boundary = '---modular9-upload-boundary'
      const body = [
        `--${boundary}`,
        'Content-Type: application/json; charset=UTF-8',
        '',
        JSON.stringify(metadata),
        `--${boundary}`,
        `Content-Type: ${mimeType}`,
        '',
        content,
        `--${boundary}--`,
      ].join('\r\n')

      return apiCall('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body,
      }, signal, timeout)
    }

    case 'append_to_doc':
      return apiCall(`https://docs.googleapis.com/v1/documents/${config.params.doc_id}:batchUpdate`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          requests: [{
            insertText: { endOfSegmentLocation: {}, text: '\n' + content },
          }],
        }),
      }, signal, timeout)

    default:
      return { success: false, data: null, raw: `Unknown Google Drive action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Google JWT auth (minimal, no external deps)
// ---------------------------------------------------------------------------

async function getGoogleAccessToken(
  sa: { client_email: string; private_key: string; token_uri: string },
  signal?: AbortSignal
): Promise<string | null> {
  try {
    const now = Math.floor(Date.now() / 1000)
    const header = btoa(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
    const claim = btoa(JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/documents',
      aud: sa.token_uri || 'https://oauth2.googleapis.com/token',
      exp: now + 3600,
      iat: now,
    }))

    // Import the private key and sign
    const pemContent = sa.private_key
      .replace(/-----BEGIN PRIVATE KEY-----/, '')
      .replace(/-----END PRIVATE KEY-----/, '')
      .replace(/\n/g, '')

    const binaryKey = Uint8Array.from(atob(pemContent), (c) => c.charCodeAt(0))

    const key = await crypto.subtle.importKey(
      'pkcs8',
      binaryKey,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['sign']
    )

    const signatureInput = new TextEncoder().encode(`${header}.${claim}`)
    const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, signatureInput)
    const sig = btoa(String.fromCharCode(...new Uint8Array(signature)))
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

    const jwt = `${header}.${claim}.${sig}`

    const merged = mergedSignal(signal, 10_000)
    try {
      const tokenRes = await fetch(sa.token_uri || 'https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${jwt}`,
        signal: merged.signal,
      })

      const tokenData = await tokenRes.json()
      return tokenData.access_token || null
    } finally {
      merged.cleanup()
    }
  } catch (err) {
    console.error('[connector-executor] Google auth failed:', err)
    return null
  }
}

// ---------------------------------------------------------------------------
// Gmail
// TODO: Replace with OAuth flow in Phase 2
// ---------------------------------------------------------------------------

async function executeGmail(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const accessToken = config.auth.token
  if (!accessToken) return { success: false, data: null, raw: 'Gmail access token is required' }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  }

  switch (config.action) {
    case 'send_email': {
      const to = config.params.to
      const subject = config.params.subject || 'Modular9 Workflow Output'
      const body = upstream || config.params.body || ''

      const rawMessage = [
        `To: ${to}`,
        `Subject: ${subject}`,
        'Content-Type: text/plain; charset=utf-8',
        '',
        body,
      ].join('\r\n')

      const encoded = btoa(unescape(encodeURIComponent(rawMessage)))
        .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

      return apiCall('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST',
        headers,
        body: JSON.stringify({ raw: encoded }),
      }, signal, timeout)
    }

    case 'create_draft': {
      const to = config.params.to
      const subject = config.params.subject || 'Modular9 Draft'
      const body = upstream || config.params.body || ''

      const rawMessage = [
        `To: ${to}`,
        `Subject: ${subject}`,
        'Content-Type: text/plain; charset=utf-8',
        '',
        body,
      ].join('\r\n')

      const encoded = btoa(unescape(encodeURIComponent(rawMessage)))
        .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

      return apiCall('https://gmail.googleapis.com/gmail/v1/users/me/drafts', {
        method: 'POST',
        headers,
        body: JSON.stringify({ message: { raw: encoded } }),
      }, signal, timeout)
    }

    case 'list_threads': {
      const query = config.params.query || ''
      const maxResults = config.params.maxResults || '10'
      const qs = new URLSearchParams({ maxResults, ...(query ? { q: query } : {}) })
      return apiCall(`https://gmail.googleapis.com/gmail/v1/users/me/threads?${qs}`, {
        method: 'GET',
        headers,
      }, signal, timeout)
    }

    case 'get_thread':
      if (!config.params.threadId) return { success: false, data: null, raw: 'Thread ID is required' }
      return apiCall(`https://gmail.googleapis.com/gmail/v1/users/me/threads/${config.params.threadId}`, {
        method: 'GET',
        headers,
      }, signal, timeout)

    default:
      return { success: false, data: null, raw: `Unknown Gmail action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Outlook (Microsoft Graph API)
// TODO: Replace with OAuth flow in Phase 2
// ---------------------------------------------------------------------------

async function executeOutlook(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const accessToken = config.auth.token
  if (!accessToken) return { success: false, data: null, raw: 'Outlook access token is required' }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  }

  const base = 'https://graph.microsoft.com/v1.0/me'

  switch (config.action) {
    case 'send_email':
      return apiCall(`${base}/sendMail`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: {
            subject: config.params.subject || 'Modular9 Workflow Output',
            body: { contentType: 'Text', content: upstream || config.params.body || '' },
            toRecipients: [{ emailAddress: { address: config.params.to || '' } }],
          },
        }),
      }, signal, timeout)

    case 'create_draft':
      return apiCall(`${base}/messages`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          subject: config.params.subject || 'Modular9 Draft',
          body: { contentType: 'Text', content: upstream || config.params.body || '' },
          toRecipients: [{ emailAddress: { address: config.params.to || '' } }],
        }),
      }, signal, timeout)

    case 'list_messages': {
      const qs = new URLSearchParams({
        $top: config.params.top || '10',
        ...(config.params.filter ? { $filter: config.params.filter } : {}),
      })
      return apiCall(`${base}/messages?${qs}`, {
        method: 'GET',
        headers,
      }, signal, timeout)
    }

    case 'get_message':
      if (!config.params.messageId) return { success: false, data: null, raw: 'Message ID is required' }
      return apiCall(`${base}/messages/${config.params.messageId}`, {
        method: 'GET',
        headers,
      }, signal, timeout)

    default:
      return { success: false, data: null, raw: `Unknown Outlook action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Mailchimp
// ---------------------------------------------------------------------------

async function executeMailchimp(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const apiKey = config.auth.api_key
  if (!apiKey) return { success: false, data: null, raw: 'Mailchimp API key is required' }

  // Extract server prefix from API key (e.g., "abc123-us1" → "us1")
  const serverPrefix = config.auth.server_prefix || apiKey.split('-').pop() || 'us1'
  const base = `https://${serverPrefix}.api.mailchimp.com/3.0`

  const headers: Record<string, string> = {
    Authorization: `Basic ${btoa(`apikey:${apiKey}`)}`,
    'Content-Type': 'application/json',
  }

  switch (config.action) {
    case 'add_subscriber': {
      const listId = config.params.listId
      if (!listId) return { success: false, data: null, raw: 'List ID is required' }

      const memberData: Record<string, unknown> = {
        email_address: config.params.email || '',
        status: 'subscribed',
      }
      if (config.params.firstName || config.params.lastName) {
        memberData.merge_fields = {
          ...(config.params.firstName ? { FNAME: config.params.firstName } : {}),
          ...(config.params.lastName ? { LNAME: config.params.lastName } : {}),
        }
      }
      if (config.params.tags) {
        memberData.tags = config.params.tags.split(',').map((t) => t.trim())
      }

      return apiCall(`${base}/lists/${listId}/members`, {
        method: 'POST',
        headers,
        body: JSON.stringify(memberData),
      }, signal, timeout)
    }

    case 'send_campaign': {
      const campaignId = config.params.campaignId
      if (!campaignId) return { success: false, data: null, raw: 'Campaign ID is required' }
      return apiCall(`${base}/campaigns/${campaignId}/actions/send`, {
        method: 'POST',
        headers,
      }, signal, timeout)
    }

    case 'create_campaign': {
      const listId = config.params.listId
      if (!listId) return { success: false, data: null, raw: 'List ID is required' }

      // Step 1: Create campaign
      const createRes = await apiCall(`${base}/campaigns`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          type: 'regular',
          recipients: { list_id: listId },
          settings: {
            subject_line: config.params.subject || 'Modular9 Campaign',
            from_name: config.params.fromName || 'Modular9',
            reply_to: config.params.fromEmail || '',
          },
        }),
      }, signal, timeout)

      if (!createRes.success) return createRes
      const campaignId = (createRes.data as { id?: string })?.id
      if (!campaignId) return { success: false, data: createRes.data, raw: 'No campaign ID returned' }

      // Step 2: Set content
      const content = upstream || config.params.content || ''
      await apiCall(`${base}/campaigns/${campaignId}/content`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ html: content }),
      }, signal, timeout)

      return { success: true, data: { campaignId }, raw: JSON.stringify({ campaignId }) }
    }

    case 'get_list_stats': {
      const listId = config.params.listId
      if (!listId) return { success: false, data: null, raw: 'List ID is required' }
      return apiCall(`${base}/lists/${listId}`, {
        method: 'GET',
        headers,
      }, signal, timeout)
    }

    default:
      return { success: false, data: null, raw: `Unknown Mailchimp action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// SendGrid
// ---------------------------------------------------------------------------

async function executeSendGrid(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const apiKey = config.auth.api_key
  if (!apiKey) return { success: false, data: null, raw: 'SendGrid API key is required' }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  }

  switch (config.action) {
    case 'send_email': {
      const isHtml = config.params.isHtml === 'true'
      const body = upstream || config.params.body || ''

      return apiCall('https://api.sendgrid.com/v3/mail/send', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          personalizations: [{ to: [{ email: config.params.to || '' }] }],
          from: { email: config.params.from || '' },
          subject: config.params.subject || 'Modular9 Workflow Output',
          content: [{ type: isHtml ? 'text/html' : 'text/plain', value: body }],
        }),
      }, signal, timeout)
    }

    case 'send_template': {
      let dynamicData: Record<string, unknown> = {}
      try { dynamicData = JSON.parse(config.params.dynamicData || '{}') } catch { /* ignore */ }

      return apiCall('https://api.sendgrid.com/v3/mail/send', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          personalizations: [{
            to: [{ email: config.params.to || '' }],
            dynamic_template_data: { ...dynamicData, content: upstream || '' },
          }],
          from: { email: config.params.from || '' },
          template_id: config.params.templateId || '',
        }),
      }, signal, timeout)
    }

    case 'get_stats': {
      const qs = new URLSearchParams({
        start_date: config.params.startDate || new Date().toISOString().split('T')[0]!,
        ...(config.params.endDate ? { end_date: config.params.endDate } : {}),
      })
      return apiCall(`https://api.sendgrid.com/v3/stats?${qs}`, {
        method: 'GET',
        headers,
      }, signal, timeout)
    }

    default:
      return { success: false, data: null, raw: `Unknown SendGrid action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Mailerlite
// ---------------------------------------------------------------------------

async function executeMailerlite(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const apiKey = config.auth.api_key
  if (!apiKey) return { success: false, data: null, raw: 'Mailerlite API key is required' }

  const base = 'https://connect.mailerlite.com/api'
  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  }

  switch (config.action) {
    case 'add_subscriber': {
      const subData: Record<string, unknown> = {
        email: config.params.email || '',
      }
      if (config.params.fields) {
        try { subData.fields = JSON.parse(config.params.fields) } catch { /* ignore */ }
      }
      if (config.params.groups) {
        subData.groups = config.params.groups.split(',').map((g) => g.trim())
      }

      return apiCall(`${base}/subscribers`, {
        method: 'POST',
        headers,
        body: JSON.stringify(subData),
      }, signal, timeout)
    }

    case 'create_campaign': {
      const content = upstream || config.params.content || ''
      const groupIds = config.params.groupIds
        ? config.params.groupIds.split(',').map((g) => g.trim())
        : []

      return apiCall(`${base}/campaigns`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name: config.params.name || 'Modular9 Campaign',
          type: 'regular',
          emails: [{
            subject: config.params.subject || 'Modular9 Campaign',
            content,
          }],
          groups: groupIds,
        }),
      }, signal, timeout)
    }

    case 'get_subscribers': {
      const qs = new URLSearchParams({
        limit: config.params.limit || '25',
        ...(config.params.filter ? { 'filter[status]': config.params.filter } : {}),
      })
      return apiCall(`${base}/subscribers?${qs}`, {
        method: 'GET',
        headers,
      }, signal, timeout)
    }

    default:
      return { success: false, data: null, raw: `Unknown Mailerlite action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Klaviyo
// ---------------------------------------------------------------------------

async function executeKlaviyo(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const apiKey = config.auth.api_key
  if (!apiKey) return { success: false, data: null, raw: 'Klaviyo API key is required' }

  const headers: Record<string, string> = {
    Authorization: `Klaviyo-API-Key ${apiKey}`,
    'Content-Type': 'application/json',
    revision: '2024-02-15',
  }

  switch (config.action) {
    case 'add_profile': {
      let properties: Record<string, unknown> = {}
      if (config.params.properties) {
        try { properties = JSON.parse(config.params.properties) } catch { /* ignore */ }
      }

      return apiCall('https://a.klaviyo.com/api/profiles/', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          data: {
            type: 'profile',
            attributes: {
              email: config.params.email || '',
              properties,
            },
          },
        }),
      }, signal, timeout)
    }

    case 'trigger_flow': {
      if (!config.params.flowId) return { success: false, data: null, raw: 'Flow ID is required' }
      let properties: Record<string, unknown> = {}
      if (config.params.properties) {
        try { properties = JSON.parse(config.params.properties) } catch { /* ignore */ }
      }

      return apiCall('https://a.klaviyo.com/api/events/', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          data: {
            type: 'event',
            attributes: {
              metric: { data: { type: 'metric', attributes: { name: config.params.flowId } } },
              profile: { data: { type: 'profile', attributes: { email: config.params.email || '' } } },
              properties: { ...properties, content: upstream || '' },
            },
          },
        }),
      }, signal, timeout)
    }

    case 'create_campaign': {
      const content = upstream || config.params.content || ''

      return apiCall('https://a.klaviyo.com/api/campaigns/', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          data: {
            type: 'campaign',
            attributes: {
              name: config.params.name || 'Modular9 Campaign',
              audiences: { included: [config.params.listId || ''] },
              send_strategy: { method: 'immediate' },
              campaign_messages: {
                data: [{
                  type: 'campaign-message',
                  attributes: {
                    channel: 'email',
                    label: 'Email',
                    content: { subject: config.params.subject || 'Modular9 Campaign', body: content },
                  },
                }],
              },
            },
          },
        }),
      }, signal, timeout)
    }

    case 'get_metrics': {
      if (!config.params.metricId) return { success: false, data: null, raw: 'Metric ID is required' }
      const qs = new URLSearchParams({
        ...(config.params.startDate ? { 'filter': `greater-or-equal(datetime,${config.params.startDate})` } : {}),
      })
      return apiCall(`https://a.klaviyo.com/api/metrics/${config.params.metricId}?${qs}`, {
        method: 'GET',
        headers,
      }, signal, timeout)
    }

    default:
      return { success: false, data: null, raw: `Unknown Klaviyo action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Social API error handler
// ---------------------------------------------------------------------------

/**
 * Wraps social API calls with human-readable error messages for common
 * HTTP status codes. Social APIs rate-limit aggressively, so 429/401/403
 * get specific messaging.
 */
async function socialApiCall(
  url: string,
  opts: RequestInit,
  platform: string,
  signal?: AbortSignal,
  timeoutMs?: number
): Promise<ConnectorResult> {
  const merged = mergedSignal(signal, timeoutMs)
  try {
    const res = await fetch(url, { ...opts, signal: merged.signal })
    const text = await res.text()
    let data: unknown = text
    try { data = JSON.parse(text) } catch { /* keep as string */ }

    if (res.ok) return { success: true, data, raw: text }

    // Human-readable error messages for social API status codes
    switch (res.status) {
      case 429: {
        const retryAfter = res.headers.get('retry-after') || 'unknown'
        return { success: false, data, raw: `Rate limit hit. Retry after ${retryAfter} seconds.` }
      }
      case 401:
        return { success: false, data, raw: 'Access token expired or invalid.' }
      case 403:
        return { success: false, data, raw: 'Insufficient permissions for this action.' }
      default:
        return { success: false, data, raw: `${platform} API error (${res.status}): ${text.slice(0, 500)}` }
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    if (message.includes('abort') || message.includes('timeout')) {
      return { success: false, data: null, raw: `${platform} API request timed out.` }
    }
    return { success: false, data: null, raw: `${platform} connection failed: ${message}` }
  } finally {
    merged.cleanup()
  }
}

// ---------------------------------------------------------------------------
// Twitter / X (API v2)
// TODO: OAuth flow Phase 3 —
// redirect to provider, store token via BYOK system
// ---------------------------------------------------------------------------

async function executeTwitter(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const bearerToken = config.auth.bearer_token || config.auth.access_token
  if (!bearerToken) return { success: false, data: null, raw: 'Twitter Bearer Token is required' }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${bearerToken}`,
    'Content-Type': 'application/json',
  }

  switch (config.action) {
    case 'post_tweet': {
      const text = (config.params.text || upstream || '').slice(0, 280)
      return socialApiCall('https://api.twitter.com/2/tweets', {
        method: 'POST',
        headers,
        body: JSON.stringify({ text }),
      }, 'Twitter', signal, timeout)
    }

    case 'create_thread': {
      // Post tweets sequentially, each replying to the previous
      let tweets: string[] = []
      try { tweets = JSON.parse(config.params.tweets || '[]') } catch { /* ignore */ }
      if (tweets.length === 0 && upstream) {
        // Split upstream into 280-char chunks as fallback
        const content = upstream
        tweets = []
        for (let i = 0; i < content.length; i += 280) {
          tweets.push(content.slice(i, i + 280))
        }
      }
      if (tweets.length === 0) return { success: false, data: null, raw: 'No tweets provided for thread' }

      const tweetIds: string[] = []
      let replyTo: string | null = null

      for (const tweetText of tweets) {
        const body: Record<string, unknown> = { text: tweetText.slice(0, 280) }
        if (replyTo) {
          body.reply = { in_reply_to_tweet_id: replyTo }
        }

        const res = await socialApiCall('https://api.twitter.com/2/tweets', {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
        }, 'Twitter', signal, timeout)

        if (!res.success) return res

        const tweetData = res.data as { data?: { id?: string } }
        const tweetId = tweetData?.data?.id
        if (tweetId) {
          tweetIds.push(tweetId)
          replyTo = tweetId
        }
      }

      return { success: true, data: { tweetIds }, raw: JSON.stringify({ tweetIds }) }
    }

    case 'schedule_tweet': {
      // Twitter API v2 does not support scheduling natively via basic tier.
      // We post with scheduled_at if available (premium), otherwise return instructions.
      const text = (config.params.text || upstream || '').slice(0, 280)
      const scheduledFor = config.params.scheduledFor || config.params.scheduled_for
      if (!scheduledFor) return { success: false, data: null, raw: 'scheduledFor timestamp is required (ISO 8601)' }

      return socialApiCall('https://api.twitter.com/2/tweets', {
        method: 'POST',
        headers,
        body: JSON.stringify({ text, scheduled_at: scheduledFor }),
      }, 'Twitter', signal, timeout)
    }

    case 'get_analytics': {
      const tweetId = config.params.tweetId || config.params.tweet_id
      if (!tweetId) return { success: false, data: null, raw: 'Tweet ID is required' }

      const fields = 'public_metrics,organic_metrics,non_public_metrics'
      return socialApiCall(`https://api.twitter.com/2/tweets/${tweetId}?tweet.fields=${fields}`, {
        method: 'GET',
        headers,
      }, 'Twitter', signal, timeout)
    }

    default:
      return { success: false, data: null, raw: `Unknown Twitter action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// LinkedIn (API v2)
// TODO: OAuth flow Phase 3 —
// redirect to provider, store token via BYOK system
// ---------------------------------------------------------------------------

async function executeLinkedIn(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const accessToken = config.auth.access_token
  if (!accessToken) return { success: false, data: null, raw: 'LinkedIn access token is required' }

  const organizationId = config.auth.organization_id || config.params.organization_id

  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
    'X-Restli-Protocol-Version': '2.0.0',
    'LinkedIn-Version': '202401',
  }

  // Resolve the author URN — person or organization
  async function getAuthorUrn(): Promise<string | null> {
    if (organizationId) return `urn:li:organization:${organizationId}`

    // Get person URN via /me endpoint
    const meRes = await socialApiCall('https://api.linkedin.com/v2/userinfo', {
      method: 'GET',
      headers,
    }, 'LinkedIn', signal, timeout)

    if (!meRes.success) return null
    const me = meRes.data as { sub?: string }
    return me?.sub ? `urn:li:person:${me.sub}` : null
  }

  switch (config.action) {
    case 'post_update':
    case 'create_post': {
      const authorUrn = await getAuthorUrn()
      if (!authorUrn) return { success: false, data: null, raw: 'Could not resolve LinkedIn author identity' }

      const visibility = config.params.visibility || 'PUBLIC'
      const text = upstream || config.params.text || ''

      return socialApiCall('https://api.linkedin.com/v2/ugcPosts', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          author: authorUrn,
          lifecycleState: 'PUBLISHED',
          specificContent: {
            'com.linkedin.ugc.ShareContent': {
              shareCommentary: { text },
              shareMediaCategory: 'NONE',
            },
          },
          visibility: { 'com.linkedin.ugc.MemberNetworkVisibility': visibility },
        }),
      }, 'LinkedIn', signal, timeout)
    }

    case 'post_article':
    case 'share_article': {
      const authorUrn = await getAuthorUrn()
      if (!authorUrn) return { success: false, data: null, raw: 'Could not resolve LinkedIn author identity' }

      const text = upstream || config.params.text || ''
      const url = config.params.url || ''
      const title = config.params.title || ''

      const media = url ? [{
        status: 'READY' as const,
        originalUrl: url,
        title: { text: title },
        description: { text: text.slice(0, 200) },
      }] : []

      return socialApiCall('https://api.linkedin.com/v2/ugcPosts', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          author: authorUrn,
          lifecycleState: 'PUBLISHED',
          specificContent: {
            'com.linkedin.ugc.ShareContent': {
              shareCommentary: { text },
              shareMediaCategory: url ? 'ARTICLE' : 'NONE',
              media,
            },
          },
          visibility: { 'com.linkedin.ugc.MemberNetworkVisibility': 'PUBLIC' },
        }),
      }, 'LinkedIn', signal, timeout)
    }

    case 'schedule_post': {
      // LinkedIn API does not natively support scheduled posts.
      // Return the content formatted for later posting.
      const text = upstream || config.params.text || ''
      const scheduledFor = config.params.scheduledFor || config.params.scheduled_for
      if (!scheduledFor) return { success: false, data: null, raw: 'scheduledFor timestamp is required (ISO 8601)' }

      return {
        success: true,
        data: { scheduled: true, scheduledFor, text, note: 'LinkedIn API does not support native scheduling. Use a cron trigger to post at the scheduled time.' },
        raw: JSON.stringify({ scheduled: true, scheduledFor }),
      }
    }

    case 'get_analytics': {
      const postId = config.params.postId || config.params.post_id
      if (!postId) return { success: false, data: null, raw: 'Post ID (URN) is required' }

      const urn = postId.startsWith('urn:') ? postId : `urn:li:share:${postId}`
      return socialApiCall(`https://api.linkedin.com/v2/socialActions/${encodeURIComponent(urn)}`, {
        method: 'GET',
        headers,
      }, 'LinkedIn', signal, timeout)
    }

    default:
      return { success: false, data: null, raw: `Unknown LinkedIn action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Instagram (Graph API — requires Facebook Business)
// TODO: OAuth flow Phase 3 —
// redirect to provider, store token via BYOK system
// ---------------------------------------------------------------------------

// Images must be publicly accessible URLs.
// Local file upload not supported by Instagram Graph API.

async function executeInstagram(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const accessToken = config.auth.access_token
  const igAccountId = config.auth.ig_user_id || config.params.instagram_account_id
  if (!accessToken) return { success: false, data: null, raw: 'Instagram access token is required' }
  if (!igAccountId) return { success: false, data: null, raw: 'Instagram Account ID is required' }

  const base = `https://graph.facebook.com/v19.0/${igAccountId}`

  switch (config.action) {
    case 'create_post':
    case 'create_media': {
      const imageUrl = config.params.image_url || config.params.imageUrl
      if (!imageUrl) return { success: false, data: null, raw: 'Image URL is required (must be publicly accessible)' }

      const caption = upstream || config.params.caption || ''

      // Step 1: Create media container
      const containerRes = await socialApiCall(
        `${base}/media?image_url=${encodeURIComponent(imageUrl)}&caption=${encodeURIComponent(caption)}&access_token=${accessToken}`,
        { method: 'POST' },
        'Instagram', signal, timeout
      )
      if (!containerRes.success) return containerRes

      const containerId = (containerRes.data as { id?: string })?.id
      if (!containerId) return { success: false, data: containerRes.data, raw: 'No media container ID returned' }

      // Step 2: Publish the container
      return socialApiCall(
        `${base}/media_publish?creation_id=${containerId}&access_token=${accessToken}`,
        { method: 'POST' },
        'Instagram', signal, timeout
      )
    }

    case 'create_carousel': {
      let imageUrls: string[] = []
      try { imageUrls = JSON.parse(config.params.image_urls || config.params.imageUrls || '[]') } catch { /* ignore */ }
      if (imageUrls.length < 2) return { success: false, data: null, raw: 'Carousel requires at least 2 image URLs' }
      if (imageUrls.length > 10) return { success: false, data: null, raw: 'Carousel supports maximum 10 images' }

      const caption = upstream || config.params.caption || ''

      // Step 1: Create individual media containers for each image
      const childIds: string[] = []
      for (const imgUrl of imageUrls) {
        const childRes = await socialApiCall(
          `${base}/media?image_url=${encodeURIComponent(imgUrl)}&is_carousel_item=true&access_token=${accessToken}`,
          { method: 'POST' },
          'Instagram', signal, timeout
        )
        if (!childRes.success) return childRes
        const childId = (childRes.data as { id?: string })?.id
        if (childId) childIds.push(childId)
      }

      // Step 2: Create carousel container
      const childrenParam = childIds.join(',')
      const carouselRes = await socialApiCall(
        `${base}/media?media_type=CAROUSEL&children=${childrenParam}&caption=${encodeURIComponent(caption)}&access_token=${accessToken}`,
        { method: 'POST' },
        'Instagram', signal, timeout
      )
      if (!carouselRes.success) return carouselRes

      const carouselId = (carouselRes.data as { id?: string })?.id
      if (!carouselId) return { success: false, data: carouselRes.data, raw: 'No carousel container ID returned' }

      // Step 3: Publish
      return socialApiCall(
        `${base}/media_publish?creation_id=${carouselId}&access_token=${accessToken}`,
        { method: 'POST' },
        'Instagram', signal, timeout
      )
    }

    case 'schedule_post': {
      const imageUrl = config.params.image_url || config.params.imageUrl
      if (!imageUrl) return { success: false, data: null, raw: 'Image URL is required for scheduled post' }

      const caption = upstream || config.params.caption || ''
      const scheduledFor = config.params.scheduledFor || config.params.scheduled_for
      if (!scheduledFor) return { success: false, data: null, raw: 'scheduledFor timestamp is required (Unix epoch)' }

      // Instagram Graph API supports scheduled publishing via published=false + scheduled_publish_time
      const publishTime = isNaN(Number(scheduledFor))
        ? Math.floor(new Date(scheduledFor).getTime() / 1000)
        : Number(scheduledFor)

      const containerRes = await socialApiCall(
        `${base}/media?image_url=${encodeURIComponent(imageUrl)}&caption=${encodeURIComponent(caption)}&published=false&scheduled_publish_time=${publishTime}&access_token=${accessToken}`,
        { method: 'POST' },
        'Instagram', signal, timeout
      )
      if (!containerRes.success) return containerRes

      const containerId = (containerRes.data as { id?: string })?.id
      if (!containerId) return { success: false, data: containerRes.data, raw: 'No scheduled container ID returned' }

      return socialApiCall(
        `${base}/media_publish?creation_id=${containerId}&access_token=${accessToken}`,
        { method: 'POST' },
        'Instagram', signal, timeout
      )
    }

    case 'get_insights': {
      const mediaId = config.params.mediaId || config.params.media_id
      if (!mediaId) return { success: false, data: null, raw: 'Media ID is required' }

      const metrics = 'impressions,reach,engagement,saved'
      return socialApiCall(
        `https://graph.facebook.com/v19.0/${mediaId}/insights?metric=${metrics}&access_token=${accessToken}`,
        { method: 'GET' },
        'Instagram', signal, timeout
      )
    }

    default:
      return { success: false, data: null, raw: `Unknown Instagram action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// YouTube (Data API v3)
// TODO: OAuth flow Phase 3 —
// redirect to provider, store token via BYOK system
// ---------------------------------------------------------------------------

async function executeYouTube(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const accessToken = config.auth.access_token
  if (!accessToken) return { success: false, data: null, raw: 'YouTube OAuth access token is required' }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  }

  switch (config.action) {
    case 'upload_video': {
      // Full resumable upload in Phase 3
      // For now, initiate a resumable upload session and return the upload URL
      const title = config.params.title || 'Modular9 Upload'
      const description = upstream || config.params.description || ''
      const tags = config.params.tags ? config.params.tags.split(',').map((t) => t.trim()) : []
      const categoryId = config.params.categoryId || config.params.category_id || '22' // People & Blogs
      const privacyStatus = config.params.privacyStatus || config.params.privacy_status || 'private'

      const metadata = {
        snippet: {
          title,
          description,
          tags,
          categoryId,
        },
        status: {
          privacyStatus,
          selfDeclaredMadeForKids: false,
        },
      }

      // Initiate resumable upload
      const merged = mergedSignal(signal, timeout)
      let initRes: Response
      try {
        initRes = await fetch(
          'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
          {
            method: 'POST',
            headers: {
              ...headers,
              'X-Upload-Content-Type': 'video/*',
            },
            body: JSON.stringify(metadata),
            signal: merged.signal,
          }
        )

        if (!initRes.ok) {
          const errText = await initRes.text()
          switch (initRes.status) {
            case 429:
              return { success: false, data: null, raw: 'Rate limit hit. Retry after a few minutes.' }
            case 401:
              return { success: false, data: null, raw: 'Access token expired or invalid.' }
            case 403:
              return { success: false, data: null, raw: 'Insufficient permissions for this action.' }
            default:
              return { success: false, data: null, raw: `YouTube API error (${initRes.status}): ${errText.slice(0, 500)}` }
          }
        }
      } finally {
        merged.cleanup()
      }

      const uploadUrl = initRes.headers.get('location')
      return {
        success: true,
        data: {
          uploadUrl,
          status: 'upload_session_created',
          note: 'Resumable upload session initiated. Send video data to the uploadUrl via PUT. Full resumable upload in Phase 3.',
        },
        raw: JSON.stringify({ uploadUrl, status: 'upload_session_created' }),
      }
    }

    case 'update_metadata': {
      const videoId = config.params.videoId || config.params.video_id
      if (!videoId) return { success: false, data: null, raw: 'Video ID is required' }

      const snippet: Record<string, unknown> = { }
      if (config.params.title) snippet.title = config.params.title
      if (config.params.description || upstream) snippet.description = upstream || config.params.description
      if (config.params.tags) snippet.tags = config.params.tags.split(',').map((t) => t.trim())

      // YouTube requires categoryId in snippet updates
      if (!snippet.categoryId) snippet.categoryId = config.params.categoryId || '22'

      return socialApiCall(
        'https://www.googleapis.com/youtube/v3/videos?part=snippet',
        {
          method: 'PUT',
          headers,
          body: JSON.stringify({ id: videoId, snippet }),
        },
        'YouTube', signal, timeout
      )
    }

    case 'get_analytics': {
      const videoId = config.params.videoId || config.params.video_id
      if (!videoId) return { success: false, data: null, raw: 'Video ID is required' }

      // Use YouTube Data API for basic stats (analytics API requires separate scope)
      const qs = new URLSearchParams({
        part: 'statistics,snippet',
        id: videoId,
      })
      return socialApiCall(
        `https://www.googleapis.com/youtube/v3/videos?${qs}`,
        { method: 'GET', headers },
        'YouTube', signal, timeout
      )
    }

    case 'add_to_playlist': {
      const videoId = config.params.videoId || config.params.video_id
      const playlistId = config.params.playlistId || config.params.playlist_id
      if (!videoId) return { success: false, data: null, raw: 'Video ID is required' }
      if (!playlistId) return { success: false, data: null, raw: 'Playlist ID is required' }

      return socialApiCall(
        'https://www.googleapis.com/youtube/v3/playlistItems?part=snippet',
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            snippet: {
              playlistId,
              resourceId: { kind: 'youtube#video', videoId },
            },
          }),
        },
        'YouTube', signal, timeout
      )
    }

    default:
      return { success: false, data: null, raw: `Unknown YouTube action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Facebook Pages (Graph API)
// TODO: OAuth flow Phase 3 —
// redirect to provider, store token via BYOK system
// ---------------------------------------------------------------------------

async function executeFacebookPages(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const accessToken = config.auth.page_access_token || config.auth.access_token
  const pageId = config.auth.page_id || config.params.page_id
  if (!accessToken) return { success: false, data: null, raw: 'Facebook Page Access Token is required' }
  if (!pageId) return { success: false, data: null, raw: 'Facebook Page ID is required' }

  const base = `https://graph.facebook.com/v19.0/${pageId}`

  switch (config.action) {
    case 'post_to_page':
    case 'create_post': {
      const message = upstream || config.params.message || ''
      const link = config.params.link || ''

      const body: Record<string, string> = { message, access_token: accessToken }
      if (link) body.link = link

      return socialApiCall(`${base}/feed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }, 'Facebook', signal, timeout)
    }

    case 'schedule_post': {
      const message = upstream || config.params.message || ''
      const scheduledFor = config.params.scheduledFor || config.params.scheduled_for
      if (!scheduledFor) return { success: false, data: null, raw: 'scheduledFor timestamp is required (Unix epoch)' }

      const publishTime = isNaN(Number(scheduledFor))
        ? Math.floor(new Date(scheduledFor).getTime() / 1000)
        : Number(scheduledFor)

      return socialApiCall(`${base}/feed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message,
          published: false,
          scheduled_publish_time: publishTime,
          access_token: accessToken,
        }),
      }, 'Facebook', signal, timeout)
    }

    case 'share_link': {
      const link = config.params.link || config.params.url || ''
      const message = upstream || config.params.message || ''
      if (!link) return { success: false, data: null, raw: 'Link URL is required' }

      return socialApiCall(`${base}/feed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, link, access_token: accessToken }),
      }, 'Facebook', signal, timeout)
    }

    case 'get_page_insights': {
      const metric = config.params.metric || 'page_impressions,page_engaged_users'
      const period = config.params.period || 'day'

      return socialApiCall(
        `${base}/insights?metric=${encodeURIComponent(metric)}&period=${period}&access_token=${accessToken}`,
        { method: 'GET' },
        'Facebook', signal, timeout
      )
    }

    default:
      return { success: false, data: null, raw: `Unknown Facebook Pages action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Webhook — universal HTTP connector
// ---------------------------------------------------------------------------

async function executeWebhook(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const url = config.auth.url || config.params.url
  if (!url) return { success: false, data: null, raw: 'Webhook URL is required' }

  const method = (config.params.method || config.action || 'post').toUpperCase() as 'POST' | 'PUT' | 'PATCH'
  const validMethods = ['POST', 'PUT', 'PATCH']
  if (!validMethods.includes(method)) {
    return { success: false, data: null, raw: `Invalid HTTP method: ${method}. Use POST, PUT, or PATCH.` }
  }

  // Parse custom headers
  let customHeaders: Record<string, string> = {}
  if (config.params.headers) {
    try { customHeaders = JSON.parse(config.params.headers) } catch { /* ignore */ }
  }

  const contentType = config.params.content_type || 'application/json'

  // Build body: use bodyTemplate with {{output}} interpolation, or raw upstream
  let body: string
  const bodyTemplate = config.params.bodyTemplate
  if (bodyTemplate) {
    body = bodyTemplate.replace(/\{\{output\}\}/g, upstream || '')
  } else {
    // Default: wrap upstream in JSON
    body = JSON.stringify({
      content: upstream || '',
      timestamp: new Date().toISOString(),
    })
  }

  // Signing: if secret is configured, add HMAC signature header
  const secret = config.auth.secret
  let signatureHeaders: Record<string, string> = {}
  if (secret) {
    const encoder = new TextEncoder()
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    )
    const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(body))
    const hex = Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, '0')).join('')
    signatureHeaders = { 'X-Modular9-Signature': `sha256=${hex}` }
  }

  return apiCall(url, {
    method,
    headers: {
      'Content-Type': contentType,
      ...customHeaders,
      ...signatureHeaders,
    },
    body,
  }, signal, timeout)
}

// ---------------------------------------------------------------------------
// Supabase — query, insert, rpc, storage
// ---------------------------------------------------------------------------

async function executeSupabase(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const supabaseUrl = config.auth.supabase_url || config.auth.url
  const apiKey = config.auth.service_key || config.auth.anon_key || config.auth.api_key
  if (!supabaseUrl) return { success: false, data: null, raw: 'Supabase URL is required' }
  if (!apiKey) return { success: false, data: null, raw: 'Supabase API key is required' }

  const base = supabaseUrl.replace(/\/$/, '')
  const headers: Record<string, string> = {
    apikey: apiKey,
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
    Prefer: 'return=representation',
  }

  const controller = new AbortController()
  const combinedSignal = signal
    ? AbortSignal.any([signal, controller.signal])
    : controller.signal
  const timer = timeout ? setTimeout(() => controller.abort(), timeout) : null

  try {
    switch (config.action) {
      case 'select':
      case 'query': {
        const table = config.params.table
        if (!table) return { success: false, data: null, raw: 'Table name is required' }
        const filter = config.params.filter || ''
        const url = `${base}/rest/v1/${table}${filter ? `?${filter}` : ''}`
        const res = await fetch(url, { method: 'GET', headers, signal: combinedSignal })
        const data = await res.json()
        if (!res.ok) return { success: false, data, raw: JSON.stringify(data) }
        return { success: true, data, raw: JSON.stringify(data, null, 2) }
      }

      case 'insert': {
        const table = config.params.table
        if (!table) return { success: false, data: null, raw: 'Table name is required' }
        let body: string
        try {
          body = upstream ? upstream : JSON.stringify(config.params.data || {})
        } catch {
          body = upstream
        }
        const res = await fetch(`${base}/rest/v1/${table}`, {
          method: 'POST',
          headers,
          body,
          signal: combinedSignal,
        })
        const data = await res.json()
        if (!res.ok) return { success: false, data, raw: JSON.stringify(data) }
        return { success: true, data, raw: JSON.stringify(data, null, 2) }
      }

      case 'rpc': {
        const fn = config.params.function || config.params.fn
        if (!fn) return { success: false, data: null, raw: 'Function name is required' }
        let body: string
        try {
          body = upstream ? upstream : JSON.stringify(config.params.args || {})
        } catch {
          body = upstream
        }
        const res = await fetch(`${base}/rest/v1/rpc/${fn}`, {
          method: 'POST',
          headers,
          body,
          signal: combinedSignal,
        })
        const data = await res.json()
        if (!res.ok) return { success: false, data, raw: JSON.stringify(data) }
        return { success: true, data, raw: JSON.stringify(data, null, 2) }
      }

      case 'invoke':
      case 'edge_function': {
        const fn = config.params.function || config.params.fn
        if (!fn) return { success: false, data: null, raw: 'Edge function name is required' }
        const res = await fetch(`${base}/functions/v1/${fn}`, {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: upstream || JSON.stringify(config.params.body || {}),
          signal: combinedSignal,
        })
        const text = await res.text()
        let data: unknown
        try { data = JSON.parse(text) } catch { data = text }
        if (!res.ok) return { success: false, data, raw: text }
        return { success: true, data, raw: typeof data === 'string' ? data : JSON.stringify(data, null, 2) }
      }

      default:
        return { success: false, data: null, raw: `Unknown Supabase action: ${config.action}` }
    }
  } finally {
    if (timer) clearTimeout(timer)
  }
}

// ---------------------------------------------------------------------------
// Test connection — lightweight auth verification
// ---------------------------------------------------------------------------

export async function testConnectorAuth(
  pluginId: string,
  auth: Record<string, string>
): Promise<{ ok: boolean; message: string }> {
  try {
    switch (pluginId) {
      case 'github': {
        const res = await fetch('https://api.github.com/user', {
          headers: { Authorization: `Bearer ${auth.token}`, Accept: 'application/vnd.github+json' },
          signal: AbortSignal.timeout(10_000),
        })
        if (res.ok) {
          const user = await res.json()
          return { ok: true, message: `Connected as ${user.login}` }
        }
        return { ok: false, message: `${res.status} ${res.statusText}` }
      }

      case 'slack': {
        const res = await fetch('https://slack.com/api/auth.test', {
          method: 'POST',
          headers: { Authorization: `Bearer ${auth.token}`, 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(10_000),
        })
        const data = await res.json()
        return data.ok
          ? { ok: true, message: `Connected as ${data.user} in ${data.team}` }
          : { ok: false, message: data.error || 'Auth failed' }
      }

      case 'notion': {
        const res = await fetch('https://api.notion.com/v1/users/me', {
          headers: {
            Authorization: `Bearer ${auth.token}`,
            'Notion-Version': '2022-06-28',
          },
          signal: AbortSignal.timeout(10_000),
        })
        if (res.ok) {
          const user = await res.json()
          return { ok: true, message: `Connected as ${user.name || user.id}` }
        }
        return { ok: false, message: `${res.status} ${res.statusText}` }
      }

      case 'hubspot': {
        const res = await fetch('https://api.hubapi.com/crm/v3/objects/contacts?limit=1', {
          headers: { Authorization: `Bearer ${auth.token}` },
          signal: AbortSignal.timeout(10_000),
        })
        return res.ok
          ? { ok: true, message: 'Connected to HubSpot' }
          : { ok: false, message: `${res.status} ${res.statusText}` }
      }

      case 'zendesk': {
        const { token, email, subdomain } = auth
        if (!subdomain) return { ok: false, message: 'Subdomain required' }
        const res = await fetch(`https://${subdomain}.zendesk.com/api/v2/users/me.json`, {
          headers: { Authorization: 'Basic ' + btoa(`${email}/token:${token}`) },
          signal: AbortSignal.timeout(10_000),
        })
        if (res.ok) {
          const data = await res.json()
          return { ok: true, message: `Connected as ${data.user?.name || data.user?.email}` }
        }
        return { ok: false, message: `${res.status} ${res.statusText}` }
      }

      case 'google-drive': {
        const sa = JSON.parse(auth.service_account_json || '{}')
        const token = await getGoogleAccessToken(sa)
        if (token) {
          return { ok: true, message: 'Service account authenticated' }
        }
        return { ok: false, message: 'Failed to authenticate service account' }
      }

      // TODO: Replace with OAuth flow in Phase 2
      case 'gmail': {
        const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/profile', {
          headers: { Authorization: `Bearer ${auth.token}` },
          signal: AbortSignal.timeout(10_000),
        })
        if (res.ok) {
          const profile = await res.json()
          return { ok: true, message: `Connected as ${profile.emailAddress}` }
        }
        return { ok: false, message: `${res.status} ${res.statusText}` }
      }

      // TODO: Replace with OAuth flow in Phase 2
      case 'outlook': {
        const res = await fetch('https://graph.microsoft.com/v1.0/me', {
          headers: { Authorization: `Bearer ${auth.token}` },
          signal: AbortSignal.timeout(10_000),
        })
        if (res.ok) {
          const user = await res.json()
          return { ok: true, message: `Connected as ${user.displayName || user.mail}` }
        }
        return { ok: false, message: `${res.status} ${res.statusText}` }
      }

      case 'mailchimp': {
        const serverPrefix = auth.server_prefix || auth.api_key?.split('-').pop() || 'us1'
        const res = await fetch(`https://${serverPrefix}.api.mailchimp.com/3.0/`, {
          headers: { Authorization: `Basic ${btoa(`apikey:${auth.api_key}`)}` },
          signal: AbortSignal.timeout(10_000),
        })
        if (res.ok) {
          const data = await res.json()
          return { ok: true, message: `Connected to ${data.account_name || 'Mailchimp'}` }
        }
        return { ok: false, message: `${res.status} ${res.statusText}` }
      }

      case 'sendgrid': {
        const res = await fetch('https://api.sendgrid.com/v3/user/profile', {
          headers: { Authorization: `Bearer ${auth.api_key}` },
          signal: AbortSignal.timeout(10_000),
        })
        return res.ok
          ? { ok: true, message: 'Connected to SendGrid' }
          : { ok: false, message: `${res.status} ${res.statusText}` }
      }

      case 'mailerlite': {
        const res = await fetch('https://connect.mailerlite.com/api/subscribers?limit=1', {
          headers: { Authorization: `Bearer ${auth.api_key}` },
          signal: AbortSignal.timeout(10_000),
        })
        return res.ok
          ? { ok: true, message: 'Connected to Mailerlite' }
          : { ok: false, message: `${res.status} ${res.statusText}` }
      }

      case 'klaviyo': {
        const res = await fetch('https://a.klaviyo.com/api/accounts/', {
          headers: {
            Authorization: `Klaviyo-API-Key ${auth.api_key}`,
            revision: '2024-02-15',
          },
          signal: AbortSignal.timeout(10_000),
        })
        return res.ok
          ? { ok: true, message: 'Connected to Klaviyo' }
          : { ok: false, message: `${res.status} ${res.statusText}` }
      }

      case 'webhook': {
        // Test webhook by sending a HEAD or OPTIONS request
        const url = auth.url
        if (!url) return { ok: false, message: 'Webhook URL is required' }
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ modular9_test: true, timestamp: new Date().toISOString() }),
          signal: AbortSignal.timeout(10_000),
        })
        return res.ok
          ? { ok: true, message: `Webhook reachable (${res.status})` }
          : { ok: false, message: `${res.status} ${res.statusText}` }
      }

      // TODO: OAuth flow Phase 3 — redirect to provider, store token via BYOK system
      case 'twitter': {
        const bearer = auth.bearer_token || auth.access_token
        if (!bearer) return { ok: false, message: 'Bearer Token is required' }
        const res = await fetch('https://api.twitter.com/2/users/me', {
          headers: { Authorization: `Bearer ${bearer}` },
          signal: AbortSignal.timeout(10_000),
        })
        if (res.ok) {
          const data = await res.json() as { data?: { username?: string } }
          return { ok: true, message: `Connected as @${data?.data?.username || 'unknown'}` }
        }
        return { ok: false, message: `${res.status} ${res.statusText}` }
      }

      // TODO: OAuth flow Phase 3 — redirect to provider, store token via BYOK system
      case 'linkedin-connector': {
        if (!auth.access_token) return { ok: false, message: 'Access Token is required' }
        const res = await fetch('https://api.linkedin.com/v2/userinfo', {
          headers: { Authorization: `Bearer ${auth.access_token}` },
          signal: AbortSignal.timeout(10_000),
        })
        if (res.ok) {
          const data = await res.json() as { name?: string; email?: string }
          return { ok: true, message: `Connected as ${data?.name || data?.email || 'LinkedIn user'}` }
        }
        return { ok: false, message: `${res.status} ${res.statusText}` }
      }

      // TODO: OAuth flow Phase 3 — redirect to provider, store token via BYOK system
      case 'instagram': {
        if (!auth.access_token) return { ok: false, message: 'Access Token is required' }
        const igId = auth.ig_user_id
        if (!igId) return { ok: false, message: 'Instagram Account ID is required' }
        const res = await fetch(
          `https://graph.facebook.com/v19.0/${igId}?fields=username&access_token=${auth.access_token}`,
          { signal: AbortSignal.timeout(10_000) }
        )
        if (res.ok) {
          const data = await res.json() as { username?: string }
          return { ok: true, message: `Connected as @${data?.username || igId}` }
        }
        return { ok: false, message: `${res.status} ${res.statusText}` }
      }

      // TODO: OAuth flow Phase 3 — redirect to provider, store token via BYOK system
      case 'youtube-connector': {
        if (!auth.access_token) return { ok: false, message: 'OAuth Access Token is required' }
        const res = await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', {
          headers: { Authorization: `Bearer ${auth.access_token}` },
          signal: AbortSignal.timeout(10_000),
        })
        if (res.ok) {
          const data = await res.json() as { items?: Array<{ snippet?: { title?: string } }> }
          const title = data?.items?.[0]?.snippet?.title
          return { ok: true, message: `Connected to ${title || 'YouTube channel'}` }
        }
        return { ok: false, message: `${res.status} ${res.statusText}` }
      }

      // TODO: OAuth flow Phase 3 — redirect to provider, store token via BYOK system
      case 'facebook-pages': {
        const token = auth.page_access_token || auth.access_token
        const pageId = auth.page_id
        if (!token) return { ok: false, message: 'Page Access Token is required' }
        if (!pageId) return { ok: false, message: 'Page ID is required' }
        const res = await fetch(
          `https://graph.facebook.com/v19.0/${pageId}?fields=name&access_token=${token}`,
          { signal: AbortSignal.timeout(10_000) }
        )
        if (res.ok) {
          const data = await res.json() as { name?: string }
          return { ok: true, message: `Connected to ${data?.name || 'Facebook Page'}` }
        }
        return { ok: false, message: `${res.status} ${res.statusText}` }
      }

      case 'supabase': {
        const url = auth.supabase_url || auth.url
        const key = auth.service_key || auth.anon_key || auth.api_key
        if (!url) return { ok: false, message: 'Supabase URL is required' }
        if (!key) return { ok: false, message: 'Supabase API key is required' }
        const res = await fetch(`${url.replace(/\/$/, '')}/rest/v1/`, {
          headers: { apikey: key, Authorization: `Bearer ${key}` },
          signal: AbortSignal.timeout(10_000),
        })
        if (res.ok || res.status === 200) {
          return { ok: true, message: 'Connected to Supabase' }
        }
        return { ok: false, message: `${res.status} ${res.statusText}` }
      }

      case 'storyforge-renderer': {
        const baseUrl = (auth.render_url || 'https://storyforge-vfm5.onrender.com').replace(/\/$/, '')
        const apiKey = auth.api_key
        if (!apiKey) return { ok: false, message: 'API Key is required' }
        const res = await fetch(`${baseUrl.replace(/\/$/, '')}/api/render`, {
          method: 'OPTIONS',
          headers: { 'X-API-Key': apiKey },
          signal: AbortSignal.timeout(10_000),
        })
        if (res.ok || res.status === 204 || res.status === 405) {
          return { ok: true, message: 'Connected to StoryForge' }
        }
        return { ok: false, message: `${res.status} ${res.statusText}` }
      }

      case 'stitch': {
        const apiKey = auth.api_key
        if (!apiKey) return { ok: false, message: 'API Key or OAuth token is required' }
        // Stitch's public API is MCP-over-HTTP at /mcp, not a REST API at /v1/.
        // API keys from stitch.withgoogle.com Settings use X-Goog-Api-Key header.
        // OAuth2 access tokens (ya29...) use Authorization: Bearer.
        const mcpUrl = 'https://stitch.googleapis.com/mcp'
        const isOAuthToken = apiKey.startsWith('ya29.')
        const authHeaders: Record<string, string> = isOAuthToken
          ? { Authorization: `Bearer ${apiKey}` }
          : { 'X-Goog-Api-Key': apiKey }
        // Use tools/list as the auth probe — it returns the available tool names and confirms credentials.
        const res = await fetch(mcpUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
          signal: AbortSignal.timeout(10_000),
        })
        if (res.ok) {
          return { ok: true, message: 'Connected to Google Stitch' }
        }
        const errBody = await res.text().catch(() => '')
        return { ok: false, message: `${res.status} ${res.statusText}${errBody ? ` — ${errBody}` : ' — Ensure you have a valid Stitch API key from stitch.withgoogle.com/settings'}` }
      }

      case 'claude-code': {
        try {
          const { execFile } = await import('child_process')
          const { promisify } = await import('util')
          const execFileAsync = promisify(execFile)
          const claudeBin = CLAUDE_CLI_PATH ?? 'claude'
          const { stdout } = await execFileAsync(claudeBin, ['--version'], {
            timeout: 10_000,
            env: buildClaudeEnv(),
          })
          const version = stdout.trim()
          return { ok: true, message: `Claude Code CLI v${version} detected` }
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err)
          const isSpawnEnoent =
            CLAUDE_CLI_PATH === null &&
            (err as NodeJS.ErrnoException).code === 'ENOENT' &&
            ((err as NodeJS.ErrnoException).syscall?.startsWith('spawn') ?? false)
          if (isSpawnEnoent) {
            return { ok: false, message: 'Claude CLI not found. Install with: npm install -g @anthropic-ai/claude-code' }
          }
          return { ok: false, message: `Claude CLI error: ${msg}` }
        }
      }

      case 'whatsapp': {
        const sessionId = auth.session_id
        if (!sessionId) return { ok: false, message: 'Session ID is required — reopen the connector dialog to auto-generate one' }
        
        try {
          const { getSessionStatus } = await import('../whatsapp/session-manager')
          const status = getSessionStatus(sessionId)
          const numberType = auth.number_type || 'dedicated'
          const label = numberType === 'personal' ? 'personal' : 'dedicated'
          
          if (status.status === 'connected') {
            return { ok: true, message: `Connected to WhatsApp (${label} number) via Baileys` }
          } else if (status.status === 'qr' || status.status === 'connecting') {
            return { ok: false, message: 'Session exists but not fully connected. Scan the QR code first.' }
          } else {
            return { ok: false, message: 'No active session. Open settings and scan the QR code to link your device.' }
          }
        } catch (err: unknown) {
          return { ok: false, message: `Failed to check session: ${err instanceof Error ? err.message : String(err)}` }
        }
      }

      case 'telegram': {
        const token = auth.bot_token
        if (!token) return { ok: false, message: 'Bot Token is required' }
        const res = await fetch(`https://api.telegram.org/bot${token}/getMe`, {
          signal: AbortSignal.timeout(10_000),
        })
        if (res.ok) {
          const data = await res.json() as { result?: { username?: string } }
          return { ok: true, message: `Connected as @${data?.result?.username || 'bot'}` }
        }
        return { ok: false, message: `${res.status} ${res.statusText}` }
      }

      case 'discord': {
        const token = auth.bot_token
        if (token) {
          const res = await fetch('https://discord.com/api/v10/users/@me', {
            headers: { Authorization: `Bot ${token}` },
            signal: AbortSignal.timeout(10_000),
          })
          if (res.ok) {
            const data = await res.json() as { username?: string }
            return { ok: true, message: `Connected as ${data?.username || 'Discord Bot'}` }
          }
          return { ok: false, message: `${res.status} ${res.statusText}` }
        }
        const webhookUrl = auth.webhook_url
        if (webhookUrl) {
          const res = await fetch(webhookUrl, {
            method: 'GET',
            signal: AbortSignal.timeout(10_000),
          })
          if (res.ok) {
            const data = await res.json() as { name?: string }
            return { ok: true, message: `Webhook: ${data?.name || 'Connected'}` }
          }
          return { ok: false, message: `${res.status} ${res.statusText}` }
        }
        return { ok: false, message: 'Bot Token or Webhook URL is required' }
      }

      case 'clickup': {
        const token = auth.token
        if (!token) return { ok: false, message: 'API Token is required' }
        const res = await fetch('https://api.clickup.com/api/v2/user', {
          headers: { Authorization: token },
          signal: AbortSignal.timeout(10_000),
        })
        if (res.ok) {
          const data = await res.json() as { user?: { username?: string } }
          return { ok: true, message: `Connected as ${data?.user?.username || 'ClickUp user'}` }
        }
        return { ok: false, message: `${res.status} ${res.statusText}` }
      }

      case 'noyz-machine': {
        const apiKey = auth.api_key
        if (!apiKey) return { ok: false, message: 'API Key is required' }
        const baseUrl = (auth.base_url || 'https://api.noyzmachine.com').replace(/\/$/, '')
        const res = await fetch(`${baseUrl}/v1/me`, {
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(10_000),
        })
        if (res.ok) return { ok: true, message: 'Connected to Noyz Machine' }
        return { ok: false, message: `${res.status} ${res.statusText}` }
      }

      case 'neon': {
        const apiKey = auth.api_key
        if (!apiKey) return { ok: false, message: 'API Key is required' }
        const res = await fetch('https://console.neon.tech/api/v2/projects', {
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(10_000),
        })
        if (res.ok) {
          const data = await res.json() as { projects?: Array<{ name?: string }> }
          const count = data?.projects?.length ?? 0
          return { ok: true, message: `Connected to Neon (${count} project${count !== 1 ? 's' : ''})` }
        }
        return { ok: false, message: `${res.status} ${res.statusText}` }
      }

      case 'upstash': {
        const restUrl = auth.redis_url
        const restToken = auth.redis_token
        if (!restUrl || !restToken) return { ok: false, message: 'Redis REST URL and Token are required' }
        const res = await fetch(`${restUrl.replace(/\/$/, '')}/ping`, {
          headers: { Authorization: `Bearer ${restToken}` },
          signal: AbortSignal.timeout(10_000),
        })
        if (res.ok) return { ok: true, message: 'Connected to Upstash Redis' }
        return { ok: false, message: `${res.status} ${res.statusText}` }
      }

      case 'elevenlabs': {
        const apiKey = auth.api_key
        if (!apiKey) return { ok: false, message: 'API Key is required' }
        const res = await fetch('https://api.elevenlabs.io/v1/user', {
          headers: { 'xi-api-key': apiKey },
          signal: AbortSignal.timeout(10_000),
        })
        if (res.ok) {
          const data = await res.json() as { subscription?: { tier?: string } }
          return { ok: true, message: `Connected to ElevenLabs (${data?.subscription?.tier || 'active'})` }
        }
        return { ok: false, message: `${res.status} ${res.statusText}` }
      }

      case 'trigger-dev': {
        const apiKey = auth.secret_key
        if (!apiKey) return { ok: false, message: 'Secret Key is required' }
        const baseUrl = (auth.api_url || 'https://api.trigger.dev').replace(/\/$/, '')
        const res = await fetch(`${baseUrl}/api/v1/projects`, {
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(10_000),
        })
        if (res.ok) return { ok: true, message: 'Connected to Trigger.dev' }
        return { ok: false, message: `${res.status} ${res.statusText}` }
      }

      case 'render': {
        const apiKey = auth.api_key
        if (!apiKey) return { ok: false, message: 'API Key is required' }
        const res = await fetch('https://api.render.com/v1/services?limit=1', {
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(10_000),
        })
        if (res.ok) return { ok: true, message: 'Connected to Render' }
        return { ok: false, message: `${res.status} ${res.statusText}` }
      }

      case 'openclaw': {
        const apiKey = auth.api_key
        if (!apiKey) return { ok: false, message: 'API Key is required' }
        const baseUrl = (auth.base_url || 'https://api.openclaw.io').replace(/\/$/, '')
        const res = await fetch(`${baseUrl}/v1/me`, {
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(10_000),
        })
        if (res.ok) return { ok: true, message: 'Connected to OpenClaw' }
        return { ok: false, message: `${res.status} ${res.statusText}` }
      }

      case 'notebooklm': {
        // NotebookLM uses browser-cookie auth via the notebooklm-py CLI
        // We verify by checking if the CLI is installed and authenticated
        try {
          const { exec } = await import('child_process')
          const { promisify } = await import('util')
          const execAsync = promisify(exec)
          const { stdout } = await execAsync('notebooklm auth check --test', { timeout: 15_000 })
          const output = stdout.trim()
          if (output.includes('authenticated') || output.includes('valid') || output.includes('ok')) {
            return { ok: true, message: 'Connected to NotebookLM (authenticated via browser cookies)' }
          }
          return { ok: false, message: `Auth check returned: ${output.slice(0, 200)}` }
        } catch (cliErr) {
          const cliErrMsg = getErrorMessage(cliErr)
          if (cliErrMsg.includes('not found') || cliErrMsg.includes('ENOENT')) {
            return { ok: false, message: 'notebooklm CLI not found. Install with: pip install "notebooklm-py[browser]" && notebooklm login' }
          }
          return { ok: false, message: `CLI error: ${cliErrMsg.slice(0, 200) || 'Unknown error'}` }
        }
      }

      case 'vertex-ai': {
        const apiKey = auth.api_key
        if (!apiKey) return { ok: false, message: 'Gemini API Key is required' }
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`, {
          signal: AbortSignal.timeout(10_000),
        })
        if (res.ok) {
          const data = await res.json() as { models?: { name: string }[] }
          const count = data?.models?.length ?? 0
          return { ok: true, message: `Connected to Gemini API (${count} models available)` }
        }
        return { ok: false, message: `${res.status} ${res.statusText} — check your API key` }
      }

      default:
        return { ok: false, message: `Unknown connector: ${pluginId}` }
    }
  } catch (err) {
    return { ok: false, message: getErrorMessage(err) || 'Connection test failed' }
  }
}

// ---------------------------------------------------------------------------
// StoryForge Renderer
// ---------------------------------------------------------------------------

async function executeStoryForgeRenderer(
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

async function executeFirecrawl(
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

async function executeStitch(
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
const CLAUDE_ENV_ALLOWLIST = [
  'PATH', 'HOME', 'SHELL', 'LANG', 'LC_ALL', 'LC_CTYPE', 'TERM', 'TMPDIR', 'TZ',
  'USER', 'LOGNAME', 'HTTPS_PROXY', 'HTTP_PROXY', 'NO_PROXY', 'NODE_EXTRA_CA_CERTS',
  'XDG_CONFIG_HOME', 'XDG_CACHE_HOME', 'XDG_DATA_HOME',
] as const

function buildClaudeEnv(): NodeJS.ProcessEnv {
  // Empty-object cast: this repo's ProcessEnv augmentation makes NODE_ENV a
  // required key, but the child env is deliberately built from the allow-list
  // only, so NODE_ENV is intentionally not carried over.
  const env = {} as NodeJS.ProcessEnv
  for (const key of CLAUDE_ENV_ALLOWLIST) {
    const value = process.env[key]
    if (value !== undefined) env[key] = value
  }
  for (const [key, value] of Object.entries(process.env)) {
    if (value === undefined) continue
    if (/^(ANTHROPIC_|CLAUDE_)/.test(key)) env[key] = value
  }
  return env
}

async function executeClaudeCode(
  config: ConnectorConfig,
  upstream: string,
  _signal?: AbortSignal,
  _timeout?: number
): Promise<ConnectorResult> {
  const { execFile } = await import('child_process')
  const { promisify } = await import('util')
  const execFileAsync = promisify(execFile)

  // Build the prompt based on the action
  let prompt = upstream || ''
  switch (config.action) {
    case 'generate_code': {
      const language = config.params.language || 'typescript'
      prompt = `Generate ${language} code for the following:\n\n${upstream}`
      break
    }
    case 'review_code': {
      prompt = `Review the following code. Identify bugs, security issues, performance problems, and suggest improvements:\n\n${upstream}`
      break
    }
    case 'prompt':
    default:
      // Use upstream directly as the prompt
      break
  }

  if (!prompt.trim()) {
    return { success: false, data: null, raw: 'No prompt provided. Connect an upstream node or provide input.' }
  }

  // Build CLI args
  const args: string[] = [
    '-p', prompt,
    '--output-format', 'json',
  ]

  // Optional model
  if (config.auth.model) {
    args.push('--model', config.auth.model)
  }

  // Optional effort
  if (config.auth.effort) {
    args.push('--effort', config.auth.effort)
  }

  // Optional permission mode, allow-listed. 'default' skips the flag (as today);
  // 'plan'/'acceptEdits' forward; 'bypassPermissions' or anything unrecognised is
  // rejected loudly rather than silently dropped.
  const permissionMode = config.auth.permission_mode
  if (permissionMode && permissionMode !== 'default') {
    if (permissionMode !== 'plan' && permissionMode !== 'acceptEdits') {
      return { success: false, data: null, raw: `permission_mode '${permissionMode}' is not allowed` }
    }
    args.push('--permission-mode', permissionMode)
  }

  // Optional budget cap
  if (config.auth.max_budget) {
    args.push('--max-budget-usd', config.auth.max_budget)
  }

  // Optional working directory, constrained to CLAUDE_CODE_WORKSPACE_ROOT.
  // Unset root drops the flag entirely (secure default). A set root forwards only
  // an absolute path with no '..' segment that resolves inside the root; any escape
  // is rejected. The root is normalized by stripping trailing separators so a
  // configured "/workspace/" still matches "/workspace/project".
  if (config.params.add_dir) {
    const addDir = config.params.add_dir
    const addDirRoot = process.env.CLAUDE_CODE_WORKSPACE_ROOT?.replace(/[\\/]+$/, '')
    if (addDirRoot) {
      const hasParentSegment = addDir.split(path.sep).includes('..')
      const resolved = path.resolve(addDir)
      const withinRoot = resolved === addDirRoot || resolved.startsWith(addDirRoot + path.sep)
      if (path.isAbsolute(addDir) && !hasParentSegment && withinRoot) {
        args.push('--add-dir', addDir)
      } else {
        return { success: false, data: null, raw: 'add_dir outside allowed workspace root' }
      }
    }
  }

  const claudeBin = CLAUDE_CLI_PATH ?? 'claude'

  // The dispatcher passes _timeout already in MILLISECONDS (30_000). The old
  // `(_timeout || 120) * 1000` multiplied ms by 1000 again (8h20m). Default 120s.
  const timeoutMs = _timeout || 120_000

  try {
    const { stdout, stderr } = await execFileAsync(claudeBin, args, {
      timeout: timeoutMs,
      maxBuffer: 10 * 1024 * 1024, // 10MB
      env: buildClaudeEnv(),
      // Honor the run-level abort: a user cancel kills the child process
      // instead of letting it run to completion unobserved.
      signal: _signal,
    })

    const output = stdout || stderr || ''

    // Try to parse JSON output
    let data: unknown = null
    try {
      data = JSON.parse(output)
    } catch {
      data = { text: output }
    }

    // Extract the result text from the JSON response
    let resultText = output
    if (data && typeof data === 'object' && 'result' in (data as Record<string, unknown>)) {
      resultText = String((data as Record<string, unknown>).result)
    }

    return { success: true, data, raw: resultText }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err)

    // Run-level abort: surface the abort REASON (e.g. "Execution cancelled by
    // user") so the error normalizer classifies cancellation, not timeout.
    if (_signal?.aborted) {
      const reason = _signal.reason
      const reasonMsg = reason instanceof Error ? reason.message : String(reason ?? 'Aborted by caller')
      return { success: false, data: null, raw: reasonMsg }
    }

    // Only report "CLI not found" when spawn itself failed because the binary
    // doesn't exist — not for ENOENT errors from --add-dir or other paths.
    const isSpawnEnoent =
      CLAUDE_CLI_PATH === null &&
      (err as NodeJS.ErrnoException).code === 'ENOENT' &&
      ((err as NodeJS.ErrnoException).syscall?.startsWith('spawn') ?? false)
    if (isSpawnEnoent) {
      return { success: false, data: null, raw: 'Claude CLI not found. Install with: npm install -g @anthropic-ai/claude-code' }
    }

    if (message.includes('timed out') || message.includes('TIMEOUT') || (err as NodeJS.ErrnoException)?.code === 'ETIMEDOUT') {
      return { success: false, data: null, raw: `Claude CLI timed out after ${Math.round(timeoutMs / 1000)}s` }
    }

    // Include stderr if available
    const stderr = (err as { stderr?: string })?.stderr
    const fullMessage = stderr ? `${message}\n\nstderr: ${stderr}` : message

    return { success: false, data: null, raw: fullMessage }
  }
}

// ---------------------------------------------------------------------------
// Browserbase
// ---------------------------------------------------------------------------

async function executeBrowserbase(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const apiKey = config.auth.api_key
  if (!apiKey) return { success: false, data: null, raw: 'Browserbase API key is required' }
  const projectId = config.auth.project_id
  if (!projectId) return { success: false, data: null, raw: 'Browserbase project_id is required' }

  const baseUrl = 'https://www.browserbase.com/v1'
  const headers: Record<string, string> = {
    'X-BB-API-Key': apiKey,
    'Content-Type': 'application/json',
  }
  const merged = mergedSignal(signal, timeout)
  const sig = merged.signal

  try {
  switch (config.action) {
    case 'screenshot': {
      const url = config.params.url || upstream
      if (!url) return { success: false, data: null, raw: 'URL is required for screenshot action' }
      // Create session
      const sessionRes = await fetch(`${baseUrl}/sessions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ projectId, url }),
        signal: sig,
      })
      const sessionText = await sessionRes.text()
      let sessionData: Record<string, unknown> = {}
      try { sessionData = JSON.parse(sessionText) } catch { /* keep empty */ }
      if (!sessionRes.ok) return { success: false, data: sessionData, raw: `Session creation failed: ${sessionText.slice(0, 500)}` }

      const sessionId = (sessionData.id || sessionData.sessionId) as string | undefined
      if (!sessionId) return { success: false, data: sessionData, raw: 'No session ID returned from Browserbase' }

      // Get screenshots (own merged signal: fresh per-call timeout window)
      const shotMerged = mergedSignal(signal, timeout)
      try {
        const screenshotRes = await fetch(`${baseUrl}/sessions/${sessionId}/screenshots`, {
          method: 'GET',
          headers: { 'X-BB-API-Key': apiKey },
          signal: shotMerged.signal,
        })
        const screenshotText = await screenshotRes.text()
        let screenshotData: unknown = {}
        try { screenshotData = JSON.parse(screenshotText) } catch { /* keep empty */ }
        return { success: screenshotRes.ok, data: screenshotData, raw: screenshotText }
      } finally {
        shotMerged.cleanup()
      }
    }
    case 'trace': {
      const url = config.params.url || upstream
      if (!url) return { success: false, data: null, raw: 'URL is required for trace action' }
      // Create session with trace enabled
      const sessionRes = await fetch(`${baseUrl}/sessions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ projectId, url, trace: true }),
        signal: sig,
      })
      const sessionText = await sessionRes.text()
      let sessionData: Record<string, unknown> = {}
      try { sessionData = JSON.parse(sessionText) } catch { /* keep empty */ }
      if (!sessionRes.ok) return { success: false, data: sessionData, raw: `Session creation failed: ${sessionText.slice(0, 500)}` }

      const sessionId = (sessionData.id || sessionData.sessionId) as string | undefined
      if (!sessionId) return { success: false, data: sessionData, raw: 'No session ID returned from Browserbase' }

      // Get traces (own merged signal: fresh per-call timeout window)
      const traceMerged = mergedSignal(signal, timeout)
      try {
        const traceRes = await fetch(`${baseUrl}/sessions/${sessionId}/traces`, {
          method: 'GET',
          headers: { 'X-BB-API-Key': apiKey },
          signal: traceMerged.signal,
        })
        const traceText = await traceRes.text()
        let traceData: unknown = {}
        try { traceData = JSON.parse(traceText) } catch { /* keep empty */ }
        return { success: traceRes.ok, data: traceData, raw: traceText }
      } finally {
        traceMerged.cleanup()
      }
    }
    default:
      return { success: false, data: null, raw: `Unknown Browserbase action: ${config.action}` }
  }
  } finally {
    merged.cleanup()
  }
}

// ---------------------------------------------------------------------------
// Vercel Connector
// ---------------------------------------------------------------------------

async function executeVercelConnector(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const token = config.auth.token
  if (!token) return { success: false, data: null, raw: 'Vercel API token is required' }

  const baseUrl = 'https://api.vercel.com'
  const headers: Record<string, string> = {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json',
  }
  const merged = mergedSignal(signal, timeout)
  const sig = merged.signal

  try {
  switch (config.action) {
    case 'deploy': {
      const res = await fetch(`${baseUrl}/v13/deployments`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name: config.params.project || 'deployment',
          target: config.params.target || 'preview',
          gitSource: {
            type: 'github',
            repo: config.params.repo,
            ref: config.params.ref || 'main',
          },
        }),
        signal: sig,
      })
      const text = await res.text()
      let data: unknown = {}
      try { data = JSON.parse(text) } catch { /* keep empty */ }
      return { success: res.ok, data, raw: text }
    }
    case 'get_deployment': {
      const deploymentId = config.params.deployment_id
      if (!deploymentId) return { success: false, data: null, raw: 'deployment_id is required for get_deployment action' }
      const res = await fetch(`${baseUrl}/v13/deployments/${deploymentId}`, {
        method: 'GET',
        headers,
        signal: sig,
      })
      const text = await res.text()
      let data: unknown = {}
      try { data = JSON.parse(text) } catch { /* keep empty */ }
      return { success: res.ok, data, raw: text }
    }
    case 'get_logs': {
      const deploymentId = config.params.deployment_id
      if (!deploymentId) return { success: false, data: null, raw: 'deployment_id is required for get_logs action' }
      const res = await fetch(`${baseUrl}/v2/deployments/${deploymentId}/events`, {
        method: 'GET',
        headers,
        signal: sig,
      })
      const text = await res.text()
      let data: unknown = {}
      try { data = JSON.parse(text) } catch { /* keep empty */ }
      return { success: res.ok, data, raw: text }
    }
    default:
      return { success: false, data: null, raw: `Unknown Vercel action: ${config.action}` }
  }
  } finally {
    merged.cleanup()
  }
}

// ---------------------------------------------------------------------------
// WhatsApp (Baileys QR — personal account linking)
// ---------------------------------------------------------------------------

async function executeWhatsApp(
  config: ConnectorConfig,
  upstream: string,
  _signal?: AbortSignal,
  _timeout?: number
): Promise<ConnectorResult> {
  const sessionId = config.auth.session_id
  if (!sessionId) return { success: false, data: null, raw: 'Session ID is required — reopen the connector dialog to auto-generate one' }

  try {
    const { sendMessage, sendMedia } = await import('../whatsapp/session-manager')

    switch (config.action) {
      case 'send_message': {
        const to = config.params.to
        if (!to) return { success: false, data: null, raw: 'Recipient phone number is required' }
        const text = upstream || config.params.text || ''
        const result = await sendMessage(sessionId, to, text)
        return { success: result.success, data: result.data || null, raw: result.message }
      }
      case 'send_media': {
        const to = config.params.to
        const mediaUrl = config.params.media_url
        if (!to) return { success: false, data: null, raw: 'Recipient phone number is required' }
        if (!mediaUrl) return { success: false, data: null, raw: 'Media URL is required' }
        const caption = upstream || config.params.caption || ''
        const result = await sendMedia(sessionId, to, mediaUrl, caption)
        return { success: result.success, data: result.data || null, raw: result.message }
      }
      default:
        return { success: false, data: null, raw: `Unknown WhatsApp action: ${config.action}` }
    }
  } catch (err: unknown) {
    return { success: false, data: null, raw: `WhatsApp error: ${err instanceof Error ? err.message : String(err)}` }
  }
}

// ---------------------------------------------------------------------------
// Telegram (Bot API)
// ---------------------------------------------------------------------------

async function executeTelegram(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const botToken = config.auth.bot_token
  if (!botToken) return { success: false, data: null, raw: 'Telegram Bot Token is required' }

  const base = `https://api.telegram.org/bot${botToken}`

  switch (config.action) {
    case 'send_message': {
      const chatId = config.params.chat_id
      if (!chatId) return { success: false, data: null, raw: 'Chat ID is required' }
      return apiCall(`${base}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: upstream || config.params.text || '',
          parse_mode: config.params.parse_mode || 'HTML',
        }),
      }, signal, timeout)
    }

    case 'send_photo': {
      const chatId = config.params.chat_id
      if (!chatId) return { success: false, data: null, raw: 'Chat ID is required' }
      const photoUrl = config.params.photo_url
      if (!photoUrl) return { success: false, data: null, raw: 'Photo URL is required' }
      return apiCall(`${base}/sendPhoto`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          photo: photoUrl,
          caption: upstream || config.params.caption || '',
        }),
      }, signal, timeout)
    }

    case 'send_document': {
      const chatId = config.params.chat_id
      if (!chatId) return { success: false, data: null, raw: 'Chat ID is required' }
      const documentUrl = config.params.document_url
      if (!documentUrl) return { success: false, data: null, raw: 'Document URL is required' }
      return apiCall(`${base}/sendDocument`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          document: documentUrl,
          caption: upstream || config.params.caption || '',
        }),
      }, signal, timeout)
    }

    default:
      return { success: false, data: null, raw: `Unknown Telegram action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Discord
// ---------------------------------------------------------------------------

async function executeDiscord(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const botToken = config.auth.bot_token
  const webhookUrl = config.auth.webhook_url

  switch (config.action) {
    case 'send_message': {
      if (!botToken) return { success: false, data: null, raw: 'Discord Bot Token is required for send_message' }
      const channelId = config.params.channel_id
      if (!channelId) return { success: false, data: null, raw: 'Channel ID is required' }
      return apiCall(`https://discord.com/api/v10/channels/${channelId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bot ${botToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          content: upstream || config.params.content || '',
        }),
      }, signal, timeout)
    }

    case 'send_webhook': {
      const url = webhookUrl || config.params.webhook_url
      if (!url) return { success: false, data: null, raw: 'Webhook URL is required' }
      return apiCall(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: upstream || config.params.content || '',
          username: config.params.username || 'Modular9',
          avatar_url: config.params.avatar_url || '',
        }),
      }, signal, timeout)
    }

    case 'send_embed': {
      if (!botToken) return { success: false, data: null, raw: 'Discord Bot Token is required for send_embed' }
      const channelId = config.params.channel_id
      if (!channelId) return { success: false, data: null, raw: 'Channel ID is required' }

      let embeds: unknown[] = []
      if (config.params.embeds) {
        try { embeds = JSON.parse(config.params.embeds) } catch { /* ignore */ }
      } else {
        embeds = [{
          title: config.params.title || 'Workflow Output',
          description: upstream || config.params.description || '',
          color: parseInt((config.params.color || '5865F2').replace('#', ''), 16),
        }]
      }

      return apiCall(`https://discord.com/api/v10/channels/${channelId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bot ${botToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ embeds }),
      }, signal, timeout)
    }

    default:
      return { success: false, data: null, raw: `Unknown Discord action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// ClickUp (API v2)
// ---------------------------------------------------------------------------

async function executeClickUp(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const token = config.auth.token
  if (!token) return { success: false, data: null, raw: 'ClickUp API token is required' }

  const headers: Record<string, string> = {
    Authorization: token,
    'Content-Type': 'application/json',
  }

  switch (config.action) {
    case 'create_task': {
      const listId = config.params.list_id
      if (!listId) return { success: false, data: null, raw: 'List ID is required' }
      return apiCall(`https://api.clickup.com/api/v2/list/${listId}/task`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name: config.params.name || 'New Task',
          description: upstream || config.params.description || '',
          status: config.params.status || undefined,
          priority: config.params.priority ? parseInt(config.params.priority) : undefined,
          assignees: config.params.assignees ? config.params.assignees.split(',').map((a) => parseInt(a.trim())) : [],
          tags: config.params.tags ? config.params.tags.split(',').map((t) => t.trim()) : [],
        }),
      }, signal, timeout)
    }

    case 'update_task': {
      const taskId = config.params.task_id
      if (!taskId) return { success: false, data: null, raw: 'Task ID is required' }
      const body: Record<string, unknown> = {}
      if (config.params.name) body.name = config.params.name
      if (config.params.status) body.status = config.params.status
      if (upstream || config.params.description) body.description = upstream || config.params.description
      if (config.params.priority) body.priority = parseInt(config.params.priority)
      return apiCall(`https://api.clickup.com/api/v2/task/${taskId}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(body),
      }, signal, timeout)
    }

    case 'add_comment': {
      const taskId = config.params.task_id
      if (!taskId) return { success: false, data: null, raw: 'Task ID is required' }
      return apiCall(`https://api.clickup.com/api/v2/task/${taskId}/comment`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          comment_text: upstream || config.params.comment || '',
        }),
      }, signal, timeout)
    }

    case 'get_tasks': {
      const listId = config.params.list_id
      if (!listId) return { success: false, data: null, raw: 'List ID is required' }
      return apiCall(`https://api.clickup.com/api/v2/list/${listId}/task`, {
        method: 'GET',
        headers,
      }, signal, timeout)
    }

    default:
      return { success: false, data: null, raw: `Unknown ClickUp action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Noyz Machine
// ---------------------------------------------------------------------------

async function executeNoyzMachine(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const apiKey = config.auth.api_key
  if (!apiKey) return { success: false, data: null, raw: 'Noyz Machine API key is required' }

  const baseUrl = (config.auth.base_url || 'https://api.noyzmachine.com').replace(/\/$/, '')
  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  }

  switch (config.action) {
    case 'create_post': {
      return apiCall(`${baseUrl}/v1/posts`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          content: upstream || config.params.content || '',
          title: config.params.title || '',
          tags: config.params.tags ? config.params.tags.split(',').map((t) => t.trim()) : [],
          ...(config.params.workspace_id ? { workspace_id: config.params.workspace_id } : {}),
        }),
      }, signal, timeout)
    }

    case 'update_post': {
      const postId = config.params.post_id
      if (!postId) return { success: false, data: null, raw: 'Post ID is required' }
      return apiCall(`${baseUrl}/v1/posts/${postId}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          content: upstream || config.params.content || '',
          ...(config.params.title ? { title: config.params.title } : {}),
        }),
      }, signal, timeout)
    }

    case 'get_feed': {
      const limit = config.params.limit || '20'
      return apiCall(`${baseUrl}/v1/feed?limit=${limit}`, {
        method: 'GET',
        headers,
      }, signal, timeout)
    }

    default:
      return { success: false, data: null, raw: `Unknown Noyz Machine action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Neon (Serverless Postgres)
// ---------------------------------------------------------------------------

async function executeNeon(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const apiKey = config.auth.api_key
  if (!apiKey) return { success: false, data: null, raw: 'Neon API key is required' }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  }

  switch (config.action) {
    case 'sql_query': {
      const connectionString = config.auth.connection_string
      if (!connectionString) return { success: false, data: null, raw: 'Connection string is required for SQL queries' }
      // Use Neon's serverless driver HTTP endpoint
      // Extract host from connection string
      const hostMatch = connectionString.match(/@([^/]+)/)
      const host = hostMatch ? hostMatch[1] : ''
      if (!host) return { success: false, data: null, raw: 'Could not parse host from connection string' }

      // Config wins over upstream: upstream is LLM output and can be steered by
      // prompt-injected content; it may only run as SQL with explicit opt-in.
      const allowUpstreamCommand = config.params.allow_upstream_command === 'true'
      const sql = config.params.query || (allowUpstreamCommand ? upstream : '') || ''
      if (!sql) {
        return {
          success: false,
          data: null,
          raw: 'SQL query is required: set the query param, or set allow_upstream_command to "true" to execute upstream output',
        }
      }

      return apiCall(`https://${host}/sql`, {
        method: 'POST',
        headers: {
          'Neon-Connection-String': connectionString,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query: sql, params: [] }),
      }, signal, timeout)
    }

    case 'list_projects': {
      return apiCall('https://console.neon.tech/api/v2/projects', {
        method: 'GET',
        headers,
      }, signal, timeout)
    }

    case 'get_branches': {
      const projectId = config.params.project_id
      if (!projectId) return { success: false, data: null, raw: 'Project ID is required' }
      return apiCall(`https://console.neon.tech/api/v2/projects/${projectId}/branches`, {
        method: 'GET',
        headers,
      }, signal, timeout)
    }

    default:
      return { success: false, data: null, raw: `Unknown Neon action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Upstash (Redis REST + QStash)
// ---------------------------------------------------------------------------

async function executeUpstash(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  switch (config.action) {
    case 'redis_command': {
      const restUrl = config.auth.redis_url
      const restToken = config.auth.redis_token
      if (!restUrl) return { success: false, data: null, raw: 'Redis REST URL is required' }
      if (!restToken) return { success: false, data: null, raw: 'Redis REST Token is required' }

      // Config wins over upstream: upstream is LLM output and can be steered by
      // prompt-injected content; it may only run as a command with explicit opt-in.
      const allowUpstreamCommand = config.params.allow_upstream_command === 'true'
      const command = config.params.command || (allowUpstreamCommand ? upstream : '') || ''
      if (!command) {
        return {
          success: false,
          data: null,
          raw: 'Redis command is required: set the command param, or set allow_upstream_command to "true" to execute upstream output',
        }
      }

      // Split command into parts
      const parts = command.split(/\s+/)
      return apiCall(`${restUrl.replace(/\/$/, '')}/${parts.map(encodeURIComponent).join('/')}`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${restToken}` },
      }, signal, timeout)
    }

    case 'qstash_publish': {
      const qstashToken = config.auth.qstash_token
      if (!qstashToken) return { success: false, data: null, raw: 'QStash Token is required' }
      const destination = config.params.destination
      if (!destination) return { success: false, data: null, raw: 'Destination URL is required' }

      return apiCall('https://qstash.upstash.io/v2/publish/' + encodeURIComponent(destination), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${qstashToken}`,
          'Content-Type': 'application/json',
        },
        body: upstream || config.params.body || '{}',
      }, signal, timeout)
    }

    case 'qstash_schedule': {
      const qstashToken = config.auth.qstash_token
      if (!qstashToken) return { success: false, data: null, raw: 'QStash Token is required' }
      const destination = config.params.destination
      if (!destination) return { success: false, data: null, raw: 'Destination URL is required' }
      const cron = config.params.cron
      if (!cron) return { success: false, data: null, raw: 'Cron schedule is required' }

      return apiCall('https://qstash.upstash.io/v2/schedules', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${qstashToken}`,
          'Content-Type': 'application/json',
          'Upstash-Cron': cron,
          'Upstash-Forward-Content-Type': 'application/json',
        },
        body: JSON.stringify({
          destination,
          body: upstream || config.params.body || '{}',
        }),
      }, signal, timeout)
    }

    default:
      return { success: false, data: null, raw: `Unknown Upstash action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// ElevenLabs
// ---------------------------------------------------------------------------

async function executeElevenLabs(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const apiKey = config.auth.api_key
  if (!apiKey) return { success: false, data: null, raw: 'ElevenLabs API key is required' }

  const headers: Record<string, string> = {
    'xi-api-key': apiKey,
    'Content-Type': 'application/json',
  }

  switch (config.action) {
    case 'text_to_speech': {
      const voiceId = config.params.voice_id || '21m00Tcm4TlvDq8ikWAM' // Rachel default
      const text = upstream || config.params.text || ''
      if (!text) return { success: false, data: null, raw: 'Text content is required' }

      const ttsMerged = mergedSignal(signal, timeout || 60_000)
      let res: Response
      try {
        res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
          method: 'POST',
          headers: { ...headers, Accept: 'application/json' },
          body: JSON.stringify({
            text,
            model_id: config.params.model_id || 'eleven_multilingual_v2',
            voice_settings: {
              stability: parseFloat(config.params.stability || '0.5'),
              similarity_boost: parseFloat(config.params.similarity_boost || '0.75'),
            },
          }),
          signal: ttsMerged.signal,
        })

        if (!res.ok) {
          const errText = await res.text()
          return { success: false, data: null, raw: `ElevenLabs error (${res.status}): ${errText.slice(0, 500)}` }
        }
      } finally {
        ttsMerged.cleanup()
      }

      // Audio is returned as binary — return metadata
      const contentType = res.headers.get('content-type') || 'audio/mpeg'
      return {
        success: true,
        data: {
          voice_id: voiceId,
          content_type: contentType,
          status: 'audio_generated',
          note: 'Audio binary returned. Use in downstream media nodes or save to storage.',
        },
        raw: JSON.stringify({ voice_id: voiceId, content_type: contentType, status: 'audio_generated' }),
      }
    }

    case 'list_voices': {
      return apiCall('https://api.elevenlabs.io/v1/voices', {
        method: 'GET',
        headers: { 'xi-api-key': apiKey },
      }, signal, timeout)
    }

    case 'get_voice': {
      const voiceId = config.params.voice_id
      if (!voiceId) return { success: false, data: null, raw: 'Voice ID is required' }
      return apiCall(`https://api.elevenlabs.io/v1/voices/${voiceId}`, {
        method: 'GET',
        headers: { 'xi-api-key': apiKey },
      }, signal, timeout)
    }

    default:
      return { success: false, data: null, raw: `Unknown ElevenLabs action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Trigger.dev
// ---------------------------------------------------------------------------

async function executeTriggerDev(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const secretKey = config.auth.secret_key
  if (!secretKey) return { success: false, data: null, raw: 'Trigger.dev secret key is required' }

  const baseUrl = (config.auth.api_url || 'https://api.trigger.dev').replace(/\/$/, '')
  const headers: Record<string, string> = {
    Authorization: `Bearer ${secretKey}`,
    'Content-Type': 'application/json',
  }

  switch (config.action) {
    case 'trigger_job': {
      const taskId = config.params.task_id
      if (!taskId) return { success: false, data: null, raw: 'Task ID is required' }

      let payload: unknown = {}
      try { payload = upstream ? JSON.parse(upstream) : JSON.parse(config.params.payload || '{}') } catch { payload = { content: upstream } }

      return apiCall(`${baseUrl}/api/v1/tasks/${taskId}/trigger`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ payload }),
      }, signal, timeout)
    }

    case 'get_run': {
      const runId = config.params.run_id
      if (!runId) return { success: false, data: null, raw: 'Run ID is required' }
      return apiCall(`${baseUrl}/api/v1/runs/${runId}`, {
        method: 'GET',
        headers,
      }, signal, timeout)
    }

    case 'list_runs': {
      const taskId = config.params.task_id
      const limit = config.params.limit || '10'
      const qs = new URLSearchParams({ ...(taskId ? { taskIdentifier: taskId } : {}), limit })
      return apiCall(`${baseUrl}/api/v1/runs?${qs}`, {
        method: 'GET',
        headers,
      }, signal, timeout)
    }

    default:
      return { success: false, data: null, raw: `Unknown Trigger.dev action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Render.com
// ---------------------------------------------------------------------------

async function executeRender(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const apiKey = config.auth.api_key
  if (!apiKey) return { success: false, data: null, raw: 'Render API key is required' }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  }

  switch (config.action) {
    case 'list_services': {
      const limit = config.params.limit || '20'
      return apiCall(`https://api.render.com/v1/services?limit=${limit}`, {
        method: 'GET',
        headers,
      }, signal, timeout)
    }

    case 'trigger_deploy': {
      const serviceId = config.params.service_id
      if (!serviceId) return { success: false, data: null, raw: 'Service ID is required' }
      return apiCall(`https://api.render.com/v1/services/${serviceId}/deploys`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ clearCache: config.params.clear_cache || 'do_not_clear' }),
      }, signal, timeout)
    }

    case 'get_deploy': {
      const serviceId = config.params.service_id
      const deployId = config.params.deploy_id
      if (!serviceId) return { success: false, data: null, raw: 'Service ID is required' }
      if (!deployId) return { success: false, data: null, raw: 'Deploy ID is required' }
      return apiCall(`https://api.render.com/v1/services/${serviceId}/deploys/${deployId}`, {
        method: 'GET',
        headers,
      }, signal, timeout)
    }

    default:
      return { success: false, data: null, raw: `Unknown Render action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// OpenClaw
// ---------------------------------------------------------------------------

async function executeOpenClaw(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const apiKey = config.auth.api_key
  if (!apiKey) return { success: false, data: null, raw: 'OpenClaw API key is required' }

  const baseUrl = (config.auth.base_url || 'https://api.openclaw.io').replace(/\/$/, '')
  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  }

  switch (config.action) {
    case 'create_contract': {
      const templateId = config.params.template_id
      return apiCall(`${baseUrl}/v1/contracts`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          template_id: templateId || '',
          title: config.params.title || 'New Contract',
          content: upstream || config.params.content || '',
          parties: config.params.parties ? JSON.parse(config.params.parties) : [],
        }),
      }, signal, timeout)
    }

    case 'get_contract': {
      const contractId = config.params.contract_id
      if (!contractId) return { success: false, data: null, raw: 'Contract ID is required' }
      return apiCall(`${baseUrl}/v1/contracts/${contractId}`, {
        method: 'GET',
        headers,
      }, signal, timeout)
    }

    case 'send_for_signature': {
      const contractId = config.params.contract_id
      if (!contractId) return { success: false, data: null, raw: 'Contract ID is required' }
      return apiCall(`${baseUrl}/v1/contracts/${contractId}/send`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          signers: config.params.signers ? JSON.parse(config.params.signers) : [],
          message: upstream || config.params.message || '',
        }),
      }, signal, timeout)
    }

    default:
      return { success: false, data: null, raw: `Unknown OpenClaw action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// NotebookLM (via notebooklm-py CLI)
// ---------------------------------------------------------------------------

// Defense-in-depth validation for the NotebookLM connector. Every invocation now
// goes through argv execFile (no shell), so free-text params are inert execve
// arguments; these guards only constrain the values that reach the CLI as
// identifiers or flag operands.
const VIDEO_STYLES = ['whiteboard', 'cinematic'] as const
const QUIZ_DIFFICULTIES = ['easy', 'medium', 'hard'] as const
// Anchored to an alphanumeric first char so a leading '-' (which argv would hand
// the CLI as a flag, e.g. -h / --help) is rejected, along with every shell
// metacharacter that the old exec() path would have evaluated.
const isValidNotebookId = (s: string) => /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(s)
const isAllowed = (v: string, set: readonly string[]) => set.includes(v)

async function executeNotebookLM(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const { execFile } = await import('child_process')
  const { promisify } = await import('util')
  const execFileAsync = promisify(execFile)
  const cliTimeout = timeout || 120_000

  // Single argv invocation of the notebooklm CLI. execFile on the bare name still
  // does PATH resolution (no regression versus the old shell path) but never
  // spawns a shell, so no argument can be interpreted as a shell metacharacter.
  async function runNb(argv: string[]): Promise<ConnectorResult> {
    try {
      if (signal?.aborted) return { success: false, data: null, raw: 'Aborted by caller' }
      const { stdout, stderr } = await execFileAsync('notebooklm', argv, { timeout: cliTimeout })
      const output = stdout.trim()
      let data: unknown = output
      try { data = JSON.parse(output) } catch { /* keep as string */ }
      return { success: true, data, raw: output || stderr || 'OK' }
    } catch (err) {
      const base = getErrorMessage(err) || 'CLI command failed'
      const errStderr =
        err && typeof err === 'object' && 'stderr' in err
          ? (err as { stderr?: unknown }).stderr
          : undefined
      const stderr = errStderr ? `\n\nstderr: ${String(errStderr)}` : ''
      return { success: false, data: null, raw: `${base}${stderr}`.slice(0, 500) }
    }
  }

  // Models the old shell '&&' as two sequential awaited CLI processes:
  // 'notebooklm use <id>' persists the selection, then the action runs. Short
  // circuits on selection failure, exactly as '&&' did.
  async function selectThen(id: string, actionArgv: string[]): Promise<ConnectorResult> {
    const sel = await runNb(['use', id])
    if (!sel.success) return sel
    return runNb(actionArgv)
  }

  switch (config.action) {
    case 'create_notebook': {
      const title = config.params.title || upstream || 'Untitled'
      return runNb(['create', title])
    }

    case 'add_source': {
      const notebookId = config.params.notebook_id
      if (!notebookId) return { success: false, data: null, raw: 'notebook_id is required' }
      if (!isValidNotebookId(notebookId)) return { success: false, data: null, raw: 'Invalid notebook_id' }
      const source = config.params.source_url || upstream
      if (!source) return { success: false, data: null, raw: 'source_url or upstream content is required' }
      return selectThen(notebookId, ['source', 'add', source])
    }

    case 'ask': {
      const notebookId = config.params.notebook_id
      if (!notebookId) return { success: false, data: null, raw: 'notebook_id is required' }
      if (!isValidNotebookId(notebookId)) return { success: false, data: null, raw: 'Invalid notebook_id' }
      const question = upstream || config.params.question || 'Summarize the sources'
      return selectThen(notebookId, ['ask', question])
    }

    case 'generate_audio': {
      const notebookId = config.params.notebook_id
      if (!notebookId) return { success: false, data: null, raw: 'notebook_id is required' }
      if (!isValidNotebookId(notebookId)) return { success: false, data: null, raw: 'Invalid notebook_id' }
      const instructions = upstream || config.params.instructions || ''
      const actionArgv = instructions
        ? ['generate', 'audio', instructions, '--wait']
        : ['generate', 'audio', '--wait']
      return selectThen(notebookId, actionArgv)
    }

    case 'generate_video': {
      const notebookId = config.params.notebook_id
      if (!notebookId) return { success: false, data: null, raw: 'notebook_id is required' }
      if (!isValidNotebookId(notebookId)) return { success: false, data: null, raw: 'Invalid notebook_id' }
      const style = config.params.style || 'whiteboard'
      if (!isAllowed(style, VIDEO_STYLES)) return { success: false, data: null, raw: `Invalid style. Allowed: ${VIDEO_STYLES.join(', ')}` }
      return selectThen(notebookId, ['generate', 'video', '--style', style, '--wait'])
    }

    case 'generate_quiz': {
      const notebookId = config.params.notebook_id
      if (!notebookId) return { success: false, data: null, raw: 'notebook_id is required' }
      if (!isValidNotebookId(notebookId)) return { success: false, data: null, raw: 'Invalid notebook_id' }
      const difficulty = config.params.difficulty || 'medium'
      if (!isAllowed(difficulty, QUIZ_DIFFICULTIES)) return { success: false, data: null, raw: `Invalid difficulty. Allowed: ${QUIZ_DIFFICULTIES.join(', ')}` }
      return selectThen(notebookId, ['generate', 'quiz', '--difficulty', difficulty])
    }

    case 'generate_flashcards': {
      const notebookId = config.params.notebook_id
      if (!notebookId) return { success: false, data: null, raw: 'notebook_id is required' }
      if (!isValidNotebookId(notebookId)) return { success: false, data: null, raw: 'Invalid notebook_id' }
      return selectThen(notebookId, ['generate', 'flashcards'])
    }

    case 'list_notebooks': {
      return runNb(['metadata', '--json'])
    }

    default:
      return { success: false, data: null, raw: `Unknown NotebookLM action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Vertex AI / Gemini API
// ---------------------------------------------------------------------------

async function executeVertexAI(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const apiKey = config.auth.api_key
  if (!apiKey) return { success: false, data: null, raw: 'Gemini API key is required' }

  const baseUrl = 'https://generativelanguage.googleapis.com/v1beta'
  const merged = mergedSignal(signal, timeout)
  const sig = merged.signal

  try {
  switch (config.action) {
    case 'generate_text': {
      const model = config.params.model || 'gemini-2.5-flash'
      const prompt = upstream || config.params.prompt || ''
      if (!prompt) return { success: false, data: null, raw: 'Prompt is required' }

      const systemInstruction = config.params.system_instruction || ''
      const temperature = config.params.temperature ? parseFloat(config.params.temperature) : undefined
      const maxTokens = config.params.max_tokens ? parseInt(config.params.max_tokens, 10) : undefined

      const body: Record<string, unknown> = {
        contents: [{ parts: [{ text: prompt }] }],
      }
      if (systemInstruction) {
        body.systemInstruction = { parts: [{ text: systemInstruction }] }
      }
      const generationConfig: Record<string, unknown> = {}
      if (temperature !== undefined) generationConfig.temperature = temperature
      if (maxTokens !== undefined) generationConfig.maxOutputTokens = maxTokens
      if (Object.keys(generationConfig).length > 0) body.generationConfig = generationConfig

      const res = await fetch(`${baseUrl}/models/${model}:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: sig,
      })
      const text = await res.text()
      let data: Record<string, unknown> = {}
      try { data = JSON.parse(text) } catch { /* keep empty */ }

      if (res.ok) {
        // Extract the generated text from the response
        const candidates = data.candidates as { content?: { parts?: { text?: string }[] } }[] | undefined
        const generatedText = candidates?.[0]?.content?.parts?.[0]?.text || ''
        return {
          success: true,
          data: { text: generatedText, model, usage: data.usageMetadata, full_response: data },
          raw: generatedText || text,
        }
      }
      return { success: false, data, raw: text }
    }

    case 'generate_image': {
      const model = config.params.model || 'imagen-3.0-generate-002'
      const prompt = upstream || config.params.prompt || ''
      if (!prompt) return { success: false, data: null, raw: 'Prompt is required' }

      const sampleCount = config.params.sample_count ? parseInt(config.params.sample_count, 10) : 1
      const aspectRatio = config.params.aspect_ratio || '1:1'

      const res = await fetch(`${baseUrl}/models/${model}:predict?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instances: [{ prompt }],
          parameters: { sampleCount, aspectRatio },
        }),
        signal: sig,
      })
      const text = await res.text()
      let data: Record<string, unknown> = {}
      try { data = JSON.parse(text) } catch { /* keep empty */ }

      if (res.ok) {
        return { success: true, data, raw: text }
      }
      return { success: false, data, raw: text }
    }

    case 'embed_text': {
      const model = config.params.model || 'text-embedding-005'
      const content = upstream || config.params.text || ''
      if (!content) return { success: false, data: null, raw: 'Text is required' }

      const res = await fetch(`${baseUrl}/models/${model}:embedContent?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: `models/${model}`,
          content: { parts: [{ text: content }] },
        }),
        signal: sig,
      })
      const text = await res.text()
      let data: Record<string, unknown> = {}
      try { data = JSON.parse(text) } catch { /* keep empty */ }
      return { success: res.ok, data, raw: text }
    }

    case 'list_models': {
      const res = await fetch(`${baseUrl}/models?key=${apiKey}`, { signal: sig })
      const text = await res.text()
      let data: Record<string, unknown> = {}
      try { data = JSON.parse(text) } catch { /* keep empty */ }
      return { success: res.ok, data, raw: text }
    }

    case 'count_tokens': {
      const model = config.params.model || 'gemini-2.5-flash'
      const prompt = upstream || config.params.prompt || ''
      if (!prompt) return { success: false, data: null, raw: 'Prompt is required' }

      const res = await fetch(`${baseUrl}/models/${model}:countTokens?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
        }),
        signal: sig,
      })
      const text = await res.text()
      let data: Record<string, unknown> = {}
      try { data = JSON.parse(text) } catch { /* keep empty */ }
      return { success: res.ok, data, raw: text }
    }

    default:
      return { success: false, data: null, raw: `Unknown Vertex AI action: ${config.action}` }
  }
  } finally {
    merged.cleanup()
  }
}

// ---------------------------------------------------------------------------
// Google Search Console
// ---------------------------------------------------------------------------

async function executeGoogleSearchConsole(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const serviceAccountJson = config.auth.service_account_json
  if (!serviceAccountJson) {
    return { success: false, data: null, raw: 'Google Service Account JSON key is required' }
  }

  let sa: { client_email: string; private_key: string; token_uri: string }
  try {
    sa = JSON.parse(serviceAccountJson)
  } catch {
    return { success: false, data: null, raw: 'Invalid Service Account JSON' }
  }

  const accessToken = await getGoogleAccessTokenWithScopes(sa, ['https://www.googleapis.com/auth/webmasters.readonly', 'https://www.googleapis.com/auth/webmasters'], signal)
  if (!accessToken) {
    return { success: false, data: null, raw: 'Failed to obtain Google access token' }
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  }

  const siteUrl = config.params.site_url || ''
  const encodedSiteUrl = encodeURIComponent(siteUrl)

  switch (config.action) {
    case 'query_analytics': {
      const startDate = config.params.start_date || new Date(Date.now() - 28 * 86400000).toISOString().slice(0, 10)
      const endDate = config.params.end_date || new Date().toISOString().slice(0, 10)
      const dimensions = config.params.dimensions ? config.params.dimensions.split(',').map((d) => d.trim()) : ['query', 'page']
      const rowLimit = parseInt(config.params.row_limit || '25', 10)

      return apiCall(`https://searchconsole.googleapis.com/webmasters/v3/sites/${encodedSiteUrl}/searchAnalytics/query`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          startDate,
          endDate,
          dimensions,
          rowLimit,
          ...(config.params.query_filter ? { dimensionFilterGroups: [{ filters: [{ dimension: 'query', expression: config.params.query_filter }] }] } : {}),
        }),
      }, signal, timeout)
    }

    case 'inspect_url': {
      const inspectionUrl = upstream || config.params.url || ''
      if (!inspectionUrl) return { success: false, data: null, raw: 'URL to inspect is required' }
      return apiCall('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect', {
        method: 'POST',
        headers,
        body: JSON.stringify({ inspectionUrl, siteUrl }),
      }, signal, timeout)
    }

    case 'submit_sitemap': {
      const sitemapUrl = upstream || config.params.sitemap_url || ''
      if (!sitemapUrl) return { success: false, data: null, raw: 'Sitemap URL is required' }
      return apiCall(`https://searchconsole.googleapis.com/webmasters/v3/sites/${encodedSiteUrl}/sitemaps/${encodeURIComponent(sitemapUrl)}`, {
        method: 'PUT',
        headers,
      }, signal, timeout)
    }

    case 'list_sitemaps':
      return apiCall(`https://searchconsole.googleapis.com/webmasters/v3/sites/${encodedSiteUrl}/sitemaps`, {
        method: 'GET',
        headers,
      }, signal, timeout)

    default:
      return { success: false, data: null, raw: `Unknown Search Console action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Google PageSpeed Insights
// ---------------------------------------------------------------------------

async function executeGooglePageSpeed(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const apiKey = config.auth.api_key
  if (!apiKey) return { success: false, data: null, raw: 'Google API Key is required' }

  switch (config.action) {
    case 'analyze_url': {
      const url = upstream || config.params.url || ''
      if (!url) return { success: false, data: null, raw: 'URL to analyze is required' }
      const strategy = config.params.strategy || 'mobile'
      const categories = config.params.categories || 'performance,accessibility,best-practices,seo'
      const params = new URLSearchParams({
        url,
        key: apiKey,
        strategy,
      })
      categories.split(',').forEach((c) => params.append('category', c.trim().toUpperCase()))
      return apiCall(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${params}`, {
        method: 'GET',
      }, signal, timeout ?? 60_000) // PSI can take up to 60s
    }

    case 'get_cwv': {
      const url = upstream || config.params.url || ''
      if (!url) return { success: false, data: null, raw: 'URL is required' }
      const strategy = config.params.strategy || 'mobile'
      const params = new URLSearchParams({ url, key: apiKey, strategy, category: 'PERFORMANCE' })
      const result = await apiCall(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${params}`, {
        method: 'GET',
      }, signal, timeout ?? 60_000)
      if (!result.success) return result

      // Extract just the CWV metrics
      const data = result.data as Record<string, unknown>
      const lhr = (data as { lighthouseResult?: Record<string, unknown> }).lighthouseResult
      const audits = lhr?.audits as Record<string, { numericValue?: number; displayValue?: string }> | undefined
      const crux = (data as { loadingExperience?: Record<string, unknown> }).loadingExperience

      const cwv = {
        lab: {
          LCP: audits?.['largest-contentful-paint']?.displayValue,
          CLS: audits?.['cumulative-layout-shift']?.displayValue,
          TBT: audits?.['total-blocking-time']?.displayValue,
          FCP: audits?.['first-contentful-paint']?.displayValue,
          SI: audits?.['speed-index']?.displayValue,
        },
        field: crux,
        performanceScore: (lhr?.categories as Record<string, { score?: number }>)?.performance?.score,
      }
      return { success: true, data: cwv, raw: JSON.stringify(cwv, null, 2) }
    }

    case 'batch_analyze': {
      const urls = (upstream || config.params.urls || '').split('\n').map((u) => u.trim()).filter(Boolean)
      if (urls.length === 0) return { success: false, data: null, raw: 'At least one URL is required (newline-separated)' }
      const strategy = config.params.strategy || 'mobile'
      const results: Record<string, unknown>[] = []
      for (const url of urls.slice(0, 10)) { // Cap at 10 to avoid quota exhaustion
        const params = new URLSearchParams({ url, key: apiKey, strategy, category: 'PERFORMANCE' })
        const r = await apiCall(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${params}`, {
          method: 'GET',
        }, signal, timeout ?? 60_000)
        results.push({ url, success: r.success, data: r.success ? r.data : r.raw })
      }
      return { success: true, data: results, raw: JSON.stringify(results, null, 2) }
    }

    default:
      return { success: false, data: null, raw: `Unknown PageSpeed action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Google Indexing API
// ---------------------------------------------------------------------------

async function executeGoogleIndexing(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const serviceAccountJson = config.auth.service_account_json
  if (!serviceAccountJson) {
    return { success: false, data: null, raw: 'Google Service Account JSON key is required' }
  }

  let sa: { client_email: string; private_key: string; token_uri: string }
  try {
    sa = JSON.parse(serviceAccountJson)
  } catch {
    return { success: false, data: null, raw: 'Invalid Service Account JSON' }
  }

  const accessToken = await getGoogleAccessTokenWithScopes(sa, ['https://www.googleapis.com/auth/indexing'], signal)
  if (!accessToken) {
    return { success: false, data: null, raw: 'Failed to obtain Google access token' }
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  }

  switch (config.action) {
    case 'submit_url': {
      const url = upstream || config.params.url || ''
      if (!url) return { success: false, data: null, raw: 'URL is required' }
      return apiCall('https://indexing.googleapis.com/v3/urlNotifications:publish', {
        method: 'POST',
        headers,
        body: JSON.stringify({ url, type: 'URL_UPDATED' }),
      }, signal, timeout)
    }

    case 'remove_url': {
      const url = upstream || config.params.url || ''
      if (!url) return { success: false, data: null, raw: 'URL is required' }
      return apiCall('https://indexing.googleapis.com/v3/urlNotifications:publish', {
        method: 'POST',
        headers,
        body: JSON.stringify({ url, type: 'URL_DELETED' }),
      }, signal, timeout)
    }

    case 'get_status': {
      const url = upstream || config.params.url || ''
      if (!url) return { success: false, data: null, raw: 'URL is required' }
      return apiCall(`https://indexing.googleapis.com/v3/urlNotifications/metadata?url=${encodeURIComponent(url)}`, {
        method: 'GET',
        headers,
      }, signal, timeout)
    }

    case 'batch_submit': {
      const urls = (upstream || config.params.urls || '').split('\n').map((u) => u.trim()).filter(Boolean)
      if (urls.length === 0) return { success: false, data: null, raw: 'At least one URL is required (newline-separated)' }
      const results: { url: string; success: boolean; raw: string }[] = []
      for (const url of urls.slice(0, 200)) { // API quota is typically 200/day
        const r = await apiCall('https://indexing.googleapis.com/v3/urlNotifications:publish', {
          method: 'POST',
          headers,
          body: JSON.stringify({ url, type: 'URL_UPDATED' }),
        }, signal, timeout)
        results.push({ url, success: r.success, raw: r.raw.slice(0, 200) })
      }
      return { success: true, data: results, raw: JSON.stringify(results, null, 2) }
    }

    default:
      return { success: false, data: null, raw: `Unknown Indexing API action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Google Knowledge Graph Search
// ---------------------------------------------------------------------------

async function executeGoogleKnowledgeGraph(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const apiKey = config.auth.api_key
  if (!apiKey) return { success: false, data: null, raw: 'Google API Key is required' }

  switch (config.action) {
    case 'search_entities': {
      const query = upstream || config.params.query || ''
      if (!query) return { success: false, data: null, raw: 'Search query is required' }
      const limit = config.params.limit || '10'
      const types = config.params.types || '' // e.g. 'Person,Organization'
      const params = new URLSearchParams({ query, key: apiKey, limit })
      if (types) params.set('types', types)
      return apiCall(`https://kgsearch.googleapis.com/v1/entities:search?${params}`, {
        method: 'GET',
      }, signal, timeout)
    }

    case 'get_entity': {
      const entityId = config.params.entity_id || ''
      if (!entityId) return { success: false, data: null, raw: 'Entity ID (MID) is required, e.g. /m/0d6lp' }
      const params = new URLSearchParams({ ids: entityId, key: apiKey })
      return apiCall(`https://kgsearch.googleapis.com/v1/entities:search?${params}`, {
        method: 'GET',
      }, signal, timeout)
    }

    default:
      return { success: false, data: null, raw: `Unknown Knowledge Graph action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Google Safe Browsing
// ---------------------------------------------------------------------------

async function executeGoogleSafeBrowsing(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const apiKey = config.auth.api_key
  if (!apiKey) return { success: false, data: null, raw: 'Google API Key is required' }

  switch (config.action) {
    case 'check_url': {
      const url = upstream || config.params.url || ''
      if (!url) return { success: false, data: null, raw: 'URL to check is required' }
      return apiCall(`https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client: { clientId: 'modular9-seo', clientVersion: '1.0.0' },
          threatInfo: {
            threatTypes: ['MALWARE', 'SOCIAL_ENGINEERING', 'UNWANTED_SOFTWARE', 'POTENTIALLY_HARMFUL_APPLICATION'],
            platformTypes: ['ANY_PLATFORM'],
            threatEntryTypes: ['URL'],
            threatEntries: [{ url }],
          },
        }),
      }, signal, timeout)
    }

    case 'batch_check': {
      const urls = (upstream || config.params.urls || '').split('\n').map((u) => u.trim()).filter(Boolean)
      if (urls.length === 0) return { success: false, data: null, raw: 'At least one URL is required (newline-separated)' }
      const threatEntries = urls.slice(0, 500).map((url) => ({ url }))
      return apiCall(`https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client: { clientId: 'modular9-seo', clientVersion: '1.0.0' },
          threatInfo: {
            threatTypes: ['MALWARE', 'SOCIAL_ENGINEERING', 'UNWANTED_SOFTWARE', 'POTENTIALLY_HARMFUL_APPLICATION'],
            platformTypes: ['ANY_PLATFORM'],
            threatEntryTypes: ['URL'],
            threatEntries,
          },
        }),
      }, signal, timeout)
    }

    case 'get_threat_lists':
      return apiCall(`https://safebrowsing.googleapis.com/v4/threatLists?key=${apiKey}`, {
        method: 'GET',
      }, signal, timeout)

    default:
      return { success: false, data: null, raw: `Unknown Safe Browsing action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Google Site Verification
// ---------------------------------------------------------------------------

async function executeGoogleSiteVerification(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const serviceAccountJson = config.auth.service_account_json
  if (!serviceAccountJson) {
    return { success: false, data: null, raw: 'Google Service Account JSON key is required' }
  }

  let sa: { client_email: string; private_key: string; token_uri: string }
  try {
    sa = JSON.parse(serviceAccountJson)
  } catch {
    return { success: false, data: null, raw: 'Invalid Service Account JSON' }
  }

  const accessToken = await getGoogleAccessTokenWithScopes(sa, ['https://www.googleapis.com/auth/siteverification'], signal)
  if (!accessToken) {
    return { success: false, data: null, raw: 'Failed to obtain Google access token' }
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  }

  switch (config.action) {
    case 'get_token': {
      const siteUrl = upstream || config.params.site_url || ''
      const method = config.params.verification_method || 'META'
      if (!siteUrl) return { success: false, data: null, raw: 'Site URL is required' }
      return apiCall('https://www.googleapis.com/siteVerification/v1/token', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          site: { type: 'SITE', identifier: siteUrl },
          verificationMethod: method,
        }),
      }, signal, timeout)
    }

    case 'verify_site': {
      const siteUrl = upstream || config.params.site_url || ''
      const method = config.params.verification_method || 'META'
      if (!siteUrl) return { success: false, data: null, raw: 'Site URL is required' }
      return apiCall(`https://www.googleapis.com/siteVerification/v1/webResource?verificationMethod=${method}`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          site: { type: 'SITE', identifier: siteUrl },
        }),
      }, signal, timeout)
    }

    case 'list_verified':
      return apiCall('https://www.googleapis.com/siteVerification/v1/webResource', {
        method: 'GET',
        headers,
      }, signal, timeout)

    default:
      return { success: false, data: null, raw: `Unknown Site Verification action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Ahrefs
// ---------------------------------------------------------------------------

async function executeAhrefs(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const token = config.auth.token
  if (!token) return { success: false, data: null, raw: 'Ahrefs API Bearer Token is required' }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/json',
  }

  const target = upstream || config.params.target || ''

  switch (config.action) {
    case 'get_backlinks': {
      if (!target) return { success: false, data: null, raw: 'Target domain or URL is required' }
      const limit = config.params.limit || '50'
      const mode = config.params.mode || 'domain' // domain, prefix, exact
      const params = new URLSearchParams({ target, limit, mode, output: 'json', select: 'url_from,url_to,ahrefs_rank,domain_rating_source,anchor,first_seen,last_seen' })
      return apiCall(`https://api.ahrefs.com/v3/site-explorer/all-backlinks?${params}`, {
        method: 'GET',
        headers,
      }, signal, timeout)
    }

    case 'get_domain_rating': {
      if (!target) return { success: false, data: null, raw: 'Target domain is required' }
      const params = new URLSearchParams({ target, output: 'json' })
      return apiCall(`https://api.ahrefs.com/v3/site-explorer/domain-rating?${params}`, {
        method: 'GET',
        headers,
      }, signal, timeout)
    }

    case 'get_keywords': {
      if (!target) return { success: false, data: null, raw: 'Target domain is required' }
      const limit = config.params.limit || '50'
      const country = config.params.country || 'us'
      const params = new URLSearchParams({ target, limit, country, output: 'json', select: 'keyword,position,volume,difficulty,traffic,url' })
      return apiCall(`https://api.ahrefs.com/v3/site-explorer/organic-keywords?${params}`, {
        method: 'GET',
        headers,
      }, signal, timeout)
    }

    case 'get_competitors': {
      if (!target) return { success: false, data: null, raw: 'Target domain is required' }
      const limit = config.params.limit || '20'
      const country = config.params.country || 'us'
      const params = new URLSearchParams({ target, limit, country, output: 'json' })
      return apiCall(`https://api.ahrefs.com/v3/site-explorer/competitors?${params}`, {
        method: 'GET',
        headers,
      }, signal, timeout)
    }

    default:
      return { success: false, data: null, raw: `Unknown Ahrefs action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// SEMrush
// ---------------------------------------------------------------------------

async function executeSEMrush(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const apiKey = config.auth.api_key
  if (!apiKey) return { success: false, data: null, raw: 'SEMrush API Key is required' }

  const domain = upstream || config.params.domain || ''

  switch (config.action) {
    case 'domain_overview': {
      if (!domain) return { success: false, data: null, raw: 'Domain is required' }
      const database = config.params.database || 'us'
      const params = new URLSearchParams({
        type: 'domain_ranks',
        key: apiKey,
        export_columns: 'Dn,Rk,Or,Ot,Oc,Ad,At,Ac',
        domain,
        database,
      })
      return apiCall(`https://api.semrush.com/?${params}`, {
        method: 'GET',
      }, signal, timeout)
    }

    case 'keyword_research': {
      const keyword = config.params.keyword || upstream || ''
      if (!keyword) return { success: false, data: null, raw: 'Keyword is required' }
      const database = config.params.database || 'us'
      const params = new URLSearchParams({
        type: 'phrase_all',
        key: apiKey,
        export_columns: 'Ph,Nq,Cp,Co,Nr,Td',
        phrase: keyword,
        database,
      })
      return apiCall(`https://api.semrush.com/?${params}`, {
        method: 'GET',
      }, signal, timeout)
    }

    case 'backlink_audit': {
      if (!domain) return { success: false, data: null, raw: 'Domain is required' }
      const params = new URLSearchParams({
        type: 'backlinks_overview',
        key: apiKey,
        target: domain,
        target_type: 'root_domain',
        export_columns: 'total,domains_num,urls_num,ips_num,follows_num,nofollows_num,texts_num,images_num',
      })
      return apiCall(`https://api.semrush.com/analytics/v1/?${params}`, {
        method: 'GET',
      }, signal, timeout)
    }

    case 'position_tracking': {
      if (!domain) return { success: false, data: null, raw: 'Domain is required' }
      const database = config.params.database || 'us'
      const params = new URLSearchParams({
        type: 'domain_organic',
        key: apiKey,
        export_columns: 'Ph,Po,Pp,Pd,Nq,Cp,Ur,Tg,Tr,Tc',
        domain,
        database,
        display_limit: config.params.limit || '50',
      })
      return apiCall(`https://api.semrush.com/?${params}`, {
        method: 'GET',
      }, signal, timeout)
    }

    default:
      return { success: false, data: null, raw: `Unknown SEMrush action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Google JWT auth with configurable scopes
// ---------------------------------------------------------------------------

async function getGoogleAccessTokenWithScopes(
  sa: { client_email: string; private_key: string; token_uri: string },
  scopes: string[],
  signal?: AbortSignal
): Promise<string | null> {
  try {
    const now = Math.floor(Date.now() / 1000)
    const header = btoa(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
    const claim = btoa(JSON.stringify({
      iss: sa.client_email,
      scope: scopes.join(' '),
      aud: sa.token_uri || 'https://oauth2.googleapis.com/token',
      exp: now + 3600,
      iat: now,
    }))

    const pemContent = sa.private_key
      .replace(/-----BEGIN PRIVATE KEY-----/, '')
      .replace(/-----END PRIVATE KEY-----/, '')
      .replace(/\n/g, '')

    const binaryKey = Uint8Array.from(atob(pemContent), (c) => c.charCodeAt(0))

    const key = await crypto.subtle.importKey(
      'pkcs8',
      binaryKey,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['sign']
    )

    const signatureInput = new TextEncoder().encode(`${header}.${claim}`)
    const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, signatureInput)
    const sig = btoa(String.fromCharCode(...new Uint8Array(signature)))
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

    const jwt = `${header}.${claim}.${sig}`

    const merged = mergedSignal(signal, 10_000)
    try {
      const tokenRes = await fetch(sa.token_uri || 'https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${jwt}`,
        signal: merged.signal,
      })

      const tokenData = await tokenRes.json()
      return tokenData.access_token || null
    } finally {
      merged.cleanup()
    }
  } catch (err) {
    console.error('[connector-executor] Google auth (scoped) failed:', err)
    return null
  }
}

