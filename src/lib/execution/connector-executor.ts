/**
 * Connector Executor — direct API calls for native integration nodes.
 *
 * Each connector bypasses the LLM entirely and calls the target service's
 * REST API using credentials stored in node.data.connectorConfig.
 *
 * Upstream node output is injected as the body/content/description field
 * automatically so LLM-generated content flows into the action.
 */

export const CONNECTOR_PLUGIN_IDS = [
  'github',
  'slack',
  'notion',
  'hubspot',
  'zendesk',
  'google-drive',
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
    default:
      return { success: false, data: null, raw: `Unknown connector: ${pluginId}` }
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function mergedSignal(signal?: AbortSignal, timeoutMs?: number): AbortSignal {
  const ts = AbortSignal.timeout(timeoutMs ?? 30_000)
  if (!signal) return ts
  // Combine user signal + timeout
  const controller = new AbortController()
  const onAbort = () => controller.abort()
  signal.addEventListener('abort', onAbort, { once: true })
  ts.addEventListener('abort', onAbort, { once: true })
  return controller.signal
}

async function apiCall(
  url: string,
  opts: RequestInit,
  signal?: AbortSignal,
  timeoutMs?: number
): Promise<ConnectorResult> {
  const res = await fetch(url, { ...opts, signal: mergedSignal(signal, timeoutMs) })
  const text = await res.text()
  let data: unknown = text
  try { data = JSON.parse(text) } catch { /* keep as string */ }

  if (!res.ok) {
    return { success: false, data, raw: `${res.status} ${res.statusText}: ${text.slice(0, 500)}` }
  }
  return { success: true, data, raw: text }
}

// ---------------------------------------------------------------------------
// GitHub
// ---------------------------------------------------------------------------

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
      const boundary = '---vulpin-upload-boundary'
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

    const tokenRes = await fetch(sa.token_uri || 'https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${jwt}`,
      signal: signal ? mergedSignal(signal, 10_000) : AbortSignal.timeout(10_000),
    })

    const tokenData = await tokenRes.json()
    return tokenData.access_token || null
  } catch (err) {
    console.error('[connector-executor] Google auth failed:', err)
    return null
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

      default:
        return { ok: false, message: `Unknown connector: ${pluginId}` }
    }
  } catch (err: any) {
    return { ok: false, message: err?.message ?? 'Connection test failed' }
  }
}
