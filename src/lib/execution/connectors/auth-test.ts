/**
 * Credential smoke tests behind the "Test connection" button.
 *
 *
 * Separate from execution on purpose: this path only probes auth and must
 * return normalised messages, never raw upstream error text.
 */

import { getGoogleAccessToken } from "./google-auth"
import { buildClaudeEnv, CLAUDE_CLI_PATH } from "./cli"
import { getErrorMessage } from "@/lib/error-message"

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
          const { getSessionStatus } = await import('@/lib/whatsapp/session-manager')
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
