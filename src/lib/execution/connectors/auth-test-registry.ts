/**
 * Per-connector auth probes behind the "Test connection" button.
 *
 * Exhaustive by construction: AUTH_TEST_REGISTRY is a
 * Record<ConnectorPluginId, ConnectorAuthTester>, so adding a connector id to
 * the SSOT without wiring an auth probe here is a compile error, not a silent
 * "Unknown connector" at runtime (the pre-2026-08 behavior for 11 ids).
 *
 * Same registry pattern as CONNECTOR_REGISTRY in registry.ts, which replaced
 * the execution switch. Probes that cannot be verified cheaply against a
 * stable endpoint use unsupported() and say so explicitly. Building blocks
 * live in auth-test-kit.ts.
 *
 * This path only probes auth and must return normalised messages, never raw
 * upstream error text (except the documented stitch hint).
 */

import type { ConnectorPluginId } from "./types"
import {
  probe,
  googleServiceAccountProbe,
  unsupported,
  TIMEOUT_MS,
  type ConnectorAuthTester,
} from "./auth-test-kit"
import { buildClaudeEnv, CLAUDE_CLI_PATH } from "./cli"
import { getErrorMessage } from "@/lib/error-message"

export type { AuthTestResult, ConnectorAuthTester } from "./auth-test-kit"

export const AUTH_TEST_REGISTRY: Record<ConnectorPluginId, ConnectorAuthTester> = {
  github: probe((auth) => ({
    url: "https://api.github.com/user",
    init: { headers: { Authorization: `Bearer ${auth.token}`, Accept: "application/vnd.github+json" } },
    ok: async (res) => {
      const user = await res.json()
      return { ok: true, message: `Connected as ${user.login}` }
    },
  })),

  slack: probe((auth) => ({
    url: "https://slack.com/api/auth.test",
    init: {
      method: "POST",
      headers: { Authorization: `Bearer ${auth.token}`, "Content-Type": "application/json" },
    },
    // Slack returns HTTP 200 for auth failures; the body's ok field decides.
    ok: async (res) => {
      const data = await res.json()
      return data.ok
        ? { ok: true, message: `Connected as ${data.user} in ${data.team}` }
        : { ok: false, message: data.error || "Auth failed" }
    },
  })),

  notion: probe((auth) => ({
    url: "https://api.notion.com/v1/users/me",
    init: { headers: { Authorization: `Bearer ${auth.token}`, "Notion-Version": "2022-06-28" } },
    ok: async (res) => {
      const user = await res.json()
      return { ok: true, message: `Connected as ${user.name || user.id}` }
    },
  })),

  hubspot: probe((auth) => ({
    url: "https://api.hubapi.com/crm/v3/objects/contacts?limit=1",
    init: { headers: { Authorization: `Bearer ${auth.token}` } },
    ok: () => ({ ok: true, message: "Connected to HubSpot" }),
  })),

  zendesk: probe(({ token, email, subdomain }) => {
    if (!subdomain) return { error: "Subdomain required" }
    return {
      url: `https://${subdomain}.zendesk.com/api/v2/users/me.json`,
      init: { headers: { Authorization: "Basic " + btoa(`${email}/token:${token}`) } },
      ok: async (res) => {
        const data = await res.json()
        return { ok: true, message: `Connected as ${data.user?.name || data.user?.email}` }
      },
    }
  }),

  "google-drive": googleServiceAccountProbe(null, "Google Drive"),

  // TODO: Replace with OAuth flow in Phase 2
  gmail: probe((auth) => ({
    url: "https://gmail.googleapis.com/gmail/v1/users/me/profile",
    init: { headers: { Authorization: `Bearer ${auth.token}` } },
    ok: async (res) => {
      const profile = await res.json()
      return { ok: true, message: `Connected as ${profile.emailAddress}` }
    },
  })),

  // TODO: Replace with OAuth flow in Phase 2
  outlook: probe((auth) => ({
    url: "https://graph.microsoft.com/v1.0/me",
    init: { headers: { Authorization: `Bearer ${auth.token}` } },
    ok: async (res) => {
      const user = await res.json()
      return { ok: true, message: `Connected as ${user.displayName || user.mail}` }
    },
  })),

  mailchimp: probe((auth) => {
    const serverPrefix = auth.server_prefix || auth.api_key?.split("-").pop() || "us1"
    return {
      url: `https://${serverPrefix}.api.mailchimp.com/3.0/`,
      init: { headers: { Authorization: `Basic ${btoa(`apikey:${auth.api_key}`)}` } },
      ok: async (res) => {
        const data = await res.json()
        return { ok: true, message: `Connected to ${data.account_name || "Mailchimp"}` }
      },
    }
  }),

  sendgrid: probe((auth) => ({
    url: "https://api.sendgrid.com/v3/user/profile",
    init: { headers: { Authorization: `Bearer ${auth.api_key}` } },
    ok: () => ({ ok: true, message: "Connected to SendGrid" }),
  })),

  mailerlite: probe((auth) => ({
    url: "https://connect.mailerlite.com/api/subscribers?limit=1",
    init: { headers: { Authorization: `Bearer ${auth.api_key}` } },
    ok: () => ({ ok: true, message: "Connected to Mailerlite" }),
  })),

  klaviyo: probe((auth) => ({
    url: "https://a.klaviyo.com/api/accounts/",
    init: { headers: { Authorization: `Klaviyo-API-Key ${auth.api_key}`, revision: "2024-02-15" } },
    ok: () => ({ ok: true, message: "Connected to Klaviyo" }),
  })),

  webhook: probe(({ url }) => {
    if (!url) return { error: "Webhook URL is required" }
    return {
      url,
      init: {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modular9_test: true, timestamp: new Date().toISOString() }),
      },
      ok: (res) => ({ ok: true, message: `Webhook reachable (${res.status})` }),
    }
  }),

  // TODO: OAuth flow Phase 3 — redirect to provider, store token via BYOK system
  twitter: probe((auth) => {
    const bearer = auth.bearer_token || auth.access_token
    if (!bearer) return { error: "Bearer Token is required" }
    return {
      url: "https://api.twitter.com/2/users/me",
      init: { headers: { Authorization: `Bearer ${bearer}` } },
      ok: async (res) => {
        const data = (await res.json()) as { data?: { username?: string } }
        return { ok: true, message: `Connected as @${data?.data?.username || "unknown"}` }
      },
    }
  }),

  // TODO: OAuth flow Phase 3 — redirect to provider, store token via BYOK system
  "linkedin-connector": probe((auth) => {
    if (!auth.access_token) return { error: "Access Token is required" }
    return {
      url: "https://api.linkedin.com/v2/userinfo",
      init: { headers: { Authorization: `Bearer ${auth.access_token}` } },
      ok: async (res) => {
        const data = (await res.json()) as { name?: string; email?: string }
        return { ok: true, message: `Connected as ${data?.name || data?.email || "LinkedIn user"}` }
      },
    }
  }),

  // TODO: OAuth flow Phase 3 — redirect to provider, store token via BYOK system
  instagram: probe((auth) => {
    if (!auth.access_token) return { error: "Access Token is required" }
    const igId = auth.ig_user_id
    if (!igId) return { error: "Instagram Account ID is required" }
    return {
      url: `https://graph.facebook.com/v19.0/${igId}?fields=username&access_token=${auth.access_token}`,
      ok: async (res) => {
        const data = (await res.json()) as { username?: string }
        return { ok: true, message: `Connected as @${data?.username || igId}` }
      },
    }
  }),

  // TODO: OAuth flow Phase 3 — redirect to provider, store token via BYOK system
  "youtube-connector": probe((auth) => {
    if (!auth.access_token) return { error: "OAuth Access Token is required" }
    return {
      url: "https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true",
      init: { headers: { Authorization: `Bearer ${auth.access_token}` } },
      ok: async (res) => {
        const data = (await res.json()) as { items?: Array<{ snippet?: { title?: string } }> }
        const title = data?.items?.[0]?.snippet?.title
        return { ok: true, message: `Connected to ${title || "YouTube channel"}` }
      },
    }
  }),

  // TODO: OAuth flow Phase 3 — redirect to provider, store token via BYOK system
  "facebook-pages": probe((auth) => {
    const token = auth.page_access_token || auth.access_token
    const pageId = auth.page_id
    if (!token) return { error: "Page Access Token is required" }
    if (!pageId) return { error: "Page ID is required" }
    return {
      url: `https://graph.facebook.com/v19.0/${pageId}?fields=name&access_token=${token}`,
      ok: async (res) => {
        const data = (await res.json()) as { name?: string }
        return { ok: true, message: `Connected to ${data?.name || "Facebook Page"}` }
      },
    }
  }),

  supabase: probe((auth) => {
    const url = auth.supabase_url || auth.url
    const key = auth.service_key || auth.anon_key || auth.api_key
    if (!url) return { error: "Supabase URL is required" }
    if (!key) return { error: "Supabase API key is required" }
    return {
      url: `${url.replace(/\/$/, "")}/rest/v1/`,
      init: { headers: { apikey: key, Authorization: `Bearer ${key}` } },
      ok: () => ({ ok: true, message: "Connected to Supabase" }),
    }
  }),

  "storyforge-renderer": probe((auth) => {
    const baseUrl = (auth.render_url || "https://storyforge-vfm5.onrender.com").replace(/\/$/, "")
    if (!auth.api_key) return { error: "API Key is required" }
    return {
      url: `${baseUrl}/api/render`,
      init: { method: "OPTIONS", headers: { "X-API-Key": auth.api_key } },
      okStatuses: [204, 405],
      ok: () => ({ ok: true, message: "Connected to StoryForge" }),
    }
  }),

  firecrawl: probe((auth) => {
    if (!auth.api_key) return { error: "Firecrawl API key is required" }
    return {
      url: "https://api.firecrawl.dev/v1/team/credit-usage",
      init: { headers: { Authorization: `Bearer ${auth.api_key}` } },
      ok: () => ({ ok: true, message: "Connected to Firecrawl" }),
    }
  }),

  stitch: probe((auth) => {
    const apiKey = auth.api_key
    if (!apiKey) return { error: "API Key or OAuth token is required" }
    // Stitch's public API is MCP-over-HTTP at /mcp, not a REST API at /v1/.
    // API keys from stitch.withgoogle.com Settings use X-Goog-Api-Key header.
    // OAuth2 access tokens (ya29...) use Authorization: Bearer.
    const authHeaders: Record<string, string> = apiKey.startsWith("ya29.")
      ? { Authorization: `Bearer ${apiKey}` }
      : { "X-Goog-Api-Key": apiKey }
    return {
      // tools/list confirms credentials without side effects.
      url: "https://stitch.googleapis.com/mcp",
      init: {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
      },
      ok: () => ({ ok: true, message: "Connected to Google Stitch" }),
      fail: async (res) => {
        const errBody = await res.text().catch(() => "")
        return {
          ok: false,
          message: `${res.status} ${res.statusText}${errBody ? ` — ${errBody}` : " — Ensure you have a valid Stitch API key from stitch.withgoogle.com/settings"}`,
        }
      },
    }
  }),

  "claude-code": async () => {
    try {
      const { execFile } = await import("child_process")
      const { promisify } = await import("util")
      const execFileAsync = promisify(execFile)
      const claudeBin = CLAUDE_CLI_PATH ?? "claude"
      const { stdout } = await execFileAsync(claudeBin, ["--version"], {
        timeout: TIMEOUT_MS,
        env: buildClaudeEnv(),
      })
      return { ok: true, message: `Claude Code CLI v${stdout.trim()} detected` }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      const isSpawnEnoent =
        CLAUDE_CLI_PATH === null &&
        (err as NodeJS.ErrnoException).code === "ENOENT" &&
        ((err as NodeJS.ErrnoException).syscall?.startsWith("spawn") ?? false)
      if (isSpawnEnoent) {
        return { ok: false, message: "Claude CLI not found. Install with: npm install -g @anthropic-ai/claude-code" }
      }
      return { ok: false, message: `Claude CLI error: ${msg}` }
    }
  },

  browserbase: probe((auth) => {
    if (!auth.api_key) return { error: "Browserbase API key is required" }
    return {
      url: "https://www.browserbase.com/v1/projects",
      init: { headers: { "X-BB-API-Key": auth.api_key } },
      ok: () => ({ ok: true, message: "Connected to Browserbase" }),
    }
  }),

  "vercel-connector": probe((auth) => {
    if (!auth.token) return { error: "Vercel API token is required" }
    return {
      url: "https://api.vercel.com/v2/user",
      init: { headers: { Authorization: `Bearer ${auth.token}` } },
      ok: () => ({ ok: true, message: "Connected to Vercel" }),
    }
  }),

  whatsapp: async (auth) => {
    const sessionId = auth.session_id
    if (!sessionId) {
      return { ok: false, message: "Session ID is required — reopen the connector dialog to auto-generate one" }
    }
    try {
      // Dynamic import keeps Baileys out of this module's static graph.
      const { getSessionStatus } = await import("@/lib/whatsapp/session-manager")
      const status = getSessionStatus(sessionId)
      const label = (auth.number_type || "dedicated") === "personal" ? "personal" : "dedicated"
      if (status.status === "connected") {
        return { ok: true, message: `Connected to WhatsApp (${label} number) via Baileys` }
      }
      if (status.status === "qr" || status.status === "connecting") {
        return { ok: false, message: "Session exists but not fully connected. Scan the QR code first." }
      }
      return { ok: false, message: "No active session. Open settings and scan the QR code to link your device." }
    } catch (err: unknown) {
      return { ok: false, message: `Failed to check session: ${err instanceof Error ? err.message : String(err)}` }
    }
  },

  telegram: probe(({ bot_token }) => {
    if (!bot_token) return { error: "Bot Token is required" }
    return {
      url: `https://api.telegram.org/bot${bot_token}/getMe`,
      ok: async (res) => {
        const data = (await res.json()) as { result?: { username?: string } }
        return { ok: true, message: `Connected as @${data?.result?.username || "bot"}` }
      },
    }
  }),

  // Discord accepts either a bot token or a webhook URL; two probe shapes.
  discord: async (auth) => {
    if (auth.bot_token) {
      return probe(() => ({
        url: "https://discord.com/api/v10/users/@me",
        init: { headers: { Authorization: `Bot ${auth.bot_token}` } },
        ok: async (res) => {
          const data = (await res.json()) as { username?: string }
          return { ok: true, message: `Connected as ${data?.username || "Discord Bot"}` }
        },
      }))(auth)
    }
    if (auth.webhook_url) {
      return probe(() => ({
        url: auth.webhook_url,
        ok: async (res) => {
          const data = (await res.json()) as { name?: string }
          return { ok: true, message: `Webhook: ${data?.name || "Connected"}` }
        },
      }))(auth)
    }
    return { ok: false, message: "Bot Token or Webhook URL is required" }
  },

  clickup: probe(({ token }) => {
    if (!token) return { error: "API Token is required" }
    return {
      url: "https://api.clickup.com/api/v2/user",
      init: { headers: { Authorization: token } },
      ok: async (res) => {
        const data = (await res.json()) as { user?: { username?: string } }
        return { ok: true, message: `Connected as ${data?.user?.username || "ClickUp user"}` }
      },
    }
  }),

  "noyz-machine": probe((auth) => {
    if (!auth.api_key) return { error: "API Key is required" }
    const baseUrl = (auth.base_url || "https://api.noyzmachine.com").replace(/\/$/, "")
    return {
      url: `${baseUrl}/v1/me`,
      init: { headers: { Authorization: `Bearer ${auth.api_key}` } },
      ok: () => ({ ok: true, message: "Connected to Noyz Machine" }),
    }
  }),

  neon: probe((auth) => {
    if (!auth.api_key) return { error: "API Key is required" }
    return {
      url: "https://console.neon.tech/api/v2/projects",
      init: { headers: { Authorization: `Bearer ${auth.api_key}` } },
      ok: async (res) => {
        const data = (await res.json()) as { projects?: Array<{ name?: string }> }
        const count = data?.projects?.length ?? 0
        return { ok: true, message: `Connected to Neon (${count} project${count !== 1 ? "s" : ""})` }
      },
    }
  }),

  upstash: probe(({ redis_url, redis_token }) => {
    if (!redis_url || !redis_token) return { error: "Redis REST URL and Token are required" }
    return {
      url: `${redis_url.replace(/\/$/, "")}/ping`,
      init: { headers: { Authorization: `Bearer ${redis_token}` } },
      ok: () => ({ ok: true, message: "Connected to Upstash Redis" }),
    }
  }),

  elevenlabs: probe(({ api_key }) => {
    if (!api_key) return { error: "API Key is required" }
    return {
      url: "https://api.elevenlabs.io/v1/user",
      init: { headers: { "xi-api-key": api_key } },
      ok: async (res) => {
        const data = (await res.json()) as { subscription?: { tier?: string } }
        return { ok: true, message: `Connected to ElevenLabs (${data?.subscription?.tier || "active"})` }
      },
    }
  }),

  "trigger-dev": probe((auth) => {
    if (!auth.secret_key) return { error: "Secret Key is required" }
    const baseUrl = (auth.api_url || "https://api.trigger.dev").replace(/\/$/, "")
    return {
      url: `${baseUrl}/api/v1/projects`,
      init: { headers: { Authorization: `Bearer ${auth.secret_key}` } },
      ok: () => ({ ok: true, message: "Connected to Trigger.dev" }),
    }
  }),

  render: probe(({ api_key }) => {
    if (!api_key) return { error: "API Key is required" }
    return {
      url: "https://api.render.com/v1/services?limit=1",
      init: { headers: { Authorization: `Bearer ${api_key}` } },
      ok: () => ({ ok: true, message: "Connected to Render" }),
    }
  }),

  openclaw: probe((auth) => {
    if (!auth.api_key) return { error: "API Key is required" }
    const baseUrl = (auth.base_url || "https://api.openclaw.io").replace(/\/$/, "")
    return {
      url: `${baseUrl}/v1/me`,
      init: { headers: { Authorization: `Bearer ${auth.api_key}` } },
      ok: () => ({ ok: true, message: "Connected to OpenClaw" }),
    }
  }),

  notebooklm: async () => {
    // NotebookLM uses browser-cookie auth via the notebooklm-py CLI.
    // We verify by checking if the CLI is installed and authenticated.
    try {
      const { exec } = await import("child_process")
      const { promisify } = await import("util")
      const execAsync = promisify(exec)
      const { stdout } = await execAsync("notebooklm auth check --test", { timeout: 15_000 })
      const output = stdout.trim()
      if (output.includes("authenticated") || output.includes("valid") || output.includes("ok")) {
        return { ok: true, message: "Connected to NotebookLM (authenticated via browser cookies)" }
      }
      return { ok: false, message: `Auth check returned: ${output.slice(0, 200)}` }
    } catch (cliErr) {
      const cliErrMsg = getErrorMessage(cliErr)
      if (cliErrMsg.includes("not found") || cliErrMsg.includes("ENOENT")) {
        return { ok: false, message: 'notebooklm CLI not found. Install with: pip install "notebooklm-py[browser]" && notebooklm login' }
      }
      return { ok: false, message: `CLI error: ${cliErrMsg.slice(0, 200) || "Unknown error"}` }
    }
  },

  "vertex-ai": probe(({ api_key }) => {
    if (!api_key) return { error: "Gemini API Key is required" }
    return {
      url: `https://generativelanguage.googleapis.com/v1beta/models?key=${api_key}`,
      ok: async (res) => {
        const data = (await res.json()) as { models?: { name: string }[] }
        const count = data?.models?.length ?? 0
        return { ok: true, message: `Connected to Gemini API (${count} models available)` }
      },
      fail: (res) => ({ ok: false, message: `${res.status} ${res.statusText} — check your API key` }),
    }
  }),

  // The four service-account Google APIs verify by minting the same scoped
  // token their executors use — that validates the credential end to end.
  "google-search-console": googleServiceAccountProbe(
    ["https://www.googleapis.com/auth/webmasters.readonly", "https://www.googleapis.com/auth/webmasters"],
    "Search Console",
  ),
  "google-indexing": googleServiceAccountProbe(
    ["https://www.googleapis.com/auth/indexing"],
    "Indexing API",
  ),
  "google-site-verification": googleServiceAccountProbe(
    ["https://www.googleapis.com/auth/siteverification"],
    "Site Verification",
  ),

  "google-knowledge-graph": probe(({ api_key }) => {
    if (!api_key) return { error: "API Key is required" }
    return {
      url: `https://kgsearch.googleapis.com/v1/entities:search?query=test&limit=1&key=${api_key}`,
      ok: () => ({ ok: true, message: "Connected to Knowledge Graph API" }),
      fail: (res) => ({ ok: false, message: `${res.status} ${res.statusText} — check your API key` }),
    }
  }),

  "google-safe-browsing": probe(({ api_key }) => {
    if (!api_key) return { error: "API Key is required" }
    return {
      // Mirrors the executor's threatMatches:find call with a benign URL; a
      // valid key returns 200 (empty matches), a bad key 400/403.
      url: `https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${api_key}`,
      init: {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client: { clientId: "modular9", clientVersion: "1.0.0" },
          threatInfo: {
            threatTypes: ["MALWARE"],
            platformTypes: ["ANY_PLATFORM"],
            threatEntryTypes: ["URL"],
            threatEntries: [{ url: "https://example.com" }],
          },
        }),
      },
      ok: () => ({ ok: true, message: "Connected to Safe Browsing API" }),
      fail: (res) => ({ ok: false, message: `${res.status} ${res.statusText} — check your API key` }),
    }
  }),

  "google-pagespeed": unsupported(
    "PageSpeed API keys cannot be verified cheaply (every probe runs a full audit); the key is validated on the node's first run.",
  ),

  "ahrefs-connector": probe(({ token }) => {
    if (!token) return { error: "API Token is required" }
    return {
      url: "https://api.ahrefs.com/v3/subscription-info/limits-and-usage",
      init: { headers: { Authorization: `Bearer ${token}` } },
      ok: () => ({ ok: true, message: "Connected to Ahrefs" }),
    }
  }),

  "semrush-connector": probe(({ api_key }) => {
    if (!api_key) return { error: "API Key is required" }
    return {
      // Long-standing Semrush balance endpoint; returns the remaining API
      // units for a valid key.
      url: `https://www.semrush.com/users/countapiunits.html?key=${api_key}`,
      ok: () => ({ ok: true, message: "Connected to Semrush" }),
    }
  }),
}
