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
  'gmail',
  'outlook',
  'mailchimp',
  'sendgrid',
  'mailerlite',
  'klaviyo',
  'webhook',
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
      const subject = config.params.subject || 'Vulpin Workflow Output'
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
      const subject = config.params.subject || 'Vulpin Draft'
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
            subject: config.params.subject || 'Vulpin Workflow Output',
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
          subject: config.params.subject || 'Vulpin Draft',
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
            subject_line: config.params.subject || 'Vulpin Campaign',
            from_name: config.params.fromName || 'Vulpin',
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
          subject: config.params.subject || 'Vulpin Workflow Output',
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
          name: config.params.name || 'Vulpin Campaign',
          type: 'regular',
          emails: [{
            subject: config.params.subject || 'Vulpin Campaign',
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
              name: config.params.name || 'Vulpin Campaign',
              audiences: { included: [config.params.listId || ''] },
              send_strategy: { method: 'immediate' },
              campaign_messages: {
                data: [{
                  type: 'campaign-message',
                  attributes: {
                    channel: 'email',
                    label: 'Email',
                    content: { subject: config.params.subject || 'Vulpin Campaign', body: content },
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
    signatureHeaders = { 'X-Vulpin-Signature': `sha256=${hex}` }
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
          body: JSON.stringify({ vulpin_test: true, timestamp: new Date().toISOString() }),
          signal: AbortSignal.timeout(10_000),
        })
        return res.ok
          ? { ok: true, message: `Webhook reachable (${res.status})` }
          : { ok: false, message: `${res.status} ${res.statusText}` }
      }

      default:
        return { ok: false, message: `Unknown connector: ${pluginId}` }
    }
  } catch (err: any) {
    return { ok: false, message: err?.message ?? 'Connection test failed' }
  }
}
