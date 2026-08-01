/**
 * Developer-platform and messaging connectors: Browserbase, Vercel, WhatsApp,
 *
 * Telegram, Discord, ClickUp, Noyz Machine, Neon, Upstash, ElevenLabs,
 * Trigger.dev, Render, OpenClaw.
 *
 * Neon sql_query and Upstash redis_command prefer config.params; upstream LLM
 * text only executes with allow_upstream_command (prompt-injection
 * containment, 785a4fd).
 */

import type { ConnectorConfig, ConnectorResult } from "./types"
import { apiCall, mergedSignal } from "./http"

export async function executeBrowserbase(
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

export async function executeVercelConnector(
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

export async function executeWhatsApp(
  config: ConnectorConfig,
  upstream: string,
  _signal?: AbortSignal,
  _timeout?: number
): Promise<ConnectorResult> {
  const sessionId = config.auth.session_id
  if (!sessionId) return { success: false, data: null, raw: 'Session ID is required — reopen the connector dialog to auto-generate one' }

  try {
    const { sendMessage, sendMedia } = await import('@/lib/whatsapp/session-manager')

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

export async function executeTelegram(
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

export async function executeDiscord(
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

export async function executeClickUp(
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

export async function executeNoyzMachine(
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

export async function executeNeon(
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

export async function executeUpstash(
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

export async function executeElevenLabs(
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

export async function executeTriggerDev(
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

export async function executeRender(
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

export async function executeOpenClaw(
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
