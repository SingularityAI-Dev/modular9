import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { testConnectorAuth } from "@/lib/execution/connectors/auth-test"

// Characterization tests for the "Test connection" auth probes (remediation
// plan Phase 2, written BEFORE the switch -> registry refactor). They pin the
// observable contract: probe URL/method/headers, success message shape, the
// `${status} ${statusText}` failure shape, required-field guards, and the
// outer catch. The refactor must keep every one of these green.

function mockFetchOnce(response: {
  ok?: boolean
  status?: number
  statusText?: string
  json?: unknown
  text?: string
}) {
  const fn = vi.fn().mockResolvedValue({
    ok: response.ok ?? true,
    status: response.status ?? 200,
    statusText: response.statusText ?? "OK",
    json: async () => response.json ?? {},
    text: async () => response.text ?? "",
  })
  vi.stubGlobal("fetch", fn)
  return fn
}

beforeEach(() => {
  vi.unstubAllGlobals()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("bearer-probe shape", () => {
  it("github success parses the login from the body", async () => {
    const fetchMock = mockFetchOnce({ json: { login: "geez" } })
    const result = await testConnectorAuth("github", { token: "ghp_x" })
    expect(result).toEqual({ ok: true, message: "Connected as geez" })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe("https://api.github.com/user")
    expect(init.headers.Authorization).toBe("Bearer ghp_x")
  })

  it("github failure returns status + statusText, never upstream body text", async () => {
    mockFetchOnce({ ok: false, status: 401, statusText: "Unauthorized" })
    const result = await testConnectorAuth("github", { token: "bad" })
    expect(result).toEqual({ ok: false, message: "401 Unauthorized" })
  })

  it("hubspot success is a fixed message (no body parse)", async () => {
    mockFetchOnce({})
    const result = await testConnectorAuth("hubspot", { token: "t" })
    expect(result).toEqual({ ok: true, message: "Connected to HubSpot" })
  })

  it("klaviyo sends its custom auth header", async () => {
    const fetchMock = mockFetchOnce({})
    await testConnectorAuth("klaviyo", { api_key: "pk_x" })
    const [, init] = fetchMock.mock.calls[0]
    expect(init.headers.Authorization).toBe("Klaviyo-API-Key pk_x")
    expect(init.headers.revision).toBe("2024-02-15")
  })
})

describe("body-parsing probes", () => {
  it("slack treats HTTP 200 + data.ok=false as failure with the API error", async () => {
    mockFetchOnce({ json: { ok: false, error: "invalid_auth" } })
    const result = await testConnectorAuth("slack", { token: "xoxb" })
    expect(result).toEqual({ ok: false, message: "invalid_auth" })
  })

  it("slack success names user and team", async () => {
    mockFetchOnce({ json: { ok: true, user: "geez", team: "SSS" } })
    const result = await testConnectorAuth("slack", { token: "xoxb" })
    expect(result).toEqual({ ok: true, message: "Connected as geez in SSS" })
  })

  it("telegram success names the bot", async () => {
    mockFetchOnce({ json: { result: { username: "m9bot" } } })
    const result = await testConnectorAuth("telegram", { bot_token: "123:abc" })
    expect(result).toEqual({ ok: true, message: "Connected as @m9bot" })
  })
})

describe("required-field guards (no fetch issued)", () => {
  it.each([
    ["zendesk", {}, "Subdomain required"],
    ["webhook", {}, "Webhook URL is required"],
    ["twitter", {}, "Bearer Token is required"],
    ["supabase", {}, "Supabase URL is required"],
    ["supabase", { url: "https://x.supabase.co" }, "Supabase API key is required"],
    ["telegram", {}, "Bot Token is required"],
    ["upstash", {}, "Redis REST URL and Token are required"],
    ["discord", {}, "Bot Token or Webhook URL is required"],
  ] as const)("%s with %o -> %s", async (pluginId, auth, message) => {
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)
    const result = await testConnectorAuth(pluginId, { ...auth })
    expect(result).toEqual({ ok: false, message })
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe("webhook probe", () => {
  it("POSTs the modular9 test payload to the user's URL", async () => {
    const fetchMock = mockFetchOnce({ status: 200 })
    const result = await testConnectorAuth("webhook", { url: "https://hooks.example.com/x" })
    expect(result).toEqual({ ok: true, message: "Webhook reachable (200)" })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe("https://hooks.example.com/x")
    expect(init.method).toBe("POST")
    const body = JSON.parse(init.body)
    expect(body.modular9_test).toBe(true)
    expect(typeof body.timestamp).toBe("string")
  })
})

describe("stitch header selection", () => {
  it("uses X-Goog-Api-Key for API keys and Bearer for ya29 OAuth tokens", async () => {
    let fetchMock = mockFetchOnce({})
    await testConnectorAuth("stitch", { api_key: "AIzaKey" })
    expect(fetchMock.mock.calls[0][1].headers["X-Goog-Api-Key"]).toBe("AIzaKey")

    fetchMock = mockFetchOnce({})
    await testConnectorAuth("stitch", { api_key: "ya29.token" })
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe("Bearer ya29.token")
  })
})

describe("special failure suffixes", () => {
  it("vertex-ai appends the API-key hint on failure", async () => {
    mockFetchOnce({ ok: false, status: 400, statusText: "Bad Request" })
    const result = await testConnectorAuth("vertex-ai", { api_key: "k" })
    expect(result).toEqual({ ok: false, message: "400 Bad Request — check your API key" })
  })

  it("storyforge-renderer accepts 405 as reachable", async () => {
    mockFetchOnce({ ok: false, status: 405, statusText: "Method Not Allowed" })
    const result = await testConnectorAuth("storyforge-renderer", { api_key: "k" })
    expect(result).toEqual({ ok: true, message: "Connected to StoryForge" })
  })
})

describe("bespoke: whatsapp session check", () => {
  it("reports connected when the session manager says connected", async () => {
    vi.doMock("@/lib/whatsapp/session-manager", () => ({
      getSessionStatus: () => ({ status: "connected" }),
    }))
    const result = await testConnectorAuth("whatsapp", { session_id: "s1" })
    expect(result).toEqual({
      ok: true,
      message: "Connected to WhatsApp (dedicated number) via Baileys",
    })
    vi.doUnmock("@/lib/whatsapp/session-manager")
  })

  it("requires a session id", async () => {
    const result = await testConnectorAuth("whatsapp", {})
    expect(result.ok).toBe(false)
    expect(result.message).toContain("Session ID is required")
  })
})

describe("error containment", () => {
  it("network errors surface as a normalised message, never a throw", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("getaddrinfo ENOTFOUND")))
    const result = await testConnectorAuth("github", { token: "t" })
    expect(result.ok).toBe(false)
    expect(result.message).toContain("ENOTFOUND")
  })

  it("an id outside the connector SSOT still gets the explicit unknown message", async () => {
    const result = await testConnectorAuth("not-a-connector", {})
    expect(result).toEqual({ ok: false, message: "Unknown connector: not-a-connector" })
  })
})

describe("registry exhaustiveness (R6)", () => {
  it("every CONNECTOR_PLUGIN_IDS entry has a tester — zero silent fallthrough", async () => {
    const { AUTH_TEST_REGISTRY } = await import("@/lib/execution/connectors/auth-test-registry")
    const { CONNECTOR_PLUGIN_IDS } = await import("@/lib/execution/connectors/types")
    for (const id of CONNECTOR_PLUGIN_IDS) {
      expect(typeof AUTH_TEST_REGISTRY[id], id).toBe("function")
    }
    expect(Object.keys(AUTH_TEST_REGISTRY).sort()).toEqual([...CONNECTOR_PLUGIN_IDS].sort())
  })

  it("previously-silent ids now probe (browserbase 401 shows status, not 'Unknown connector')", async () => {
    mockFetchOnce({ ok: false, status: 401, statusText: "Unauthorized" })
    const result = await testConnectorAuth("browserbase", { api_key: "k" })
    expect(result).toEqual({ ok: false, message: "401 Unauthorized" })
  })

  it.each([
    ["browserbase", "Browserbase API key is required"],
    ["vercel-connector", "Vercel API token is required"],
    ["firecrawl", "Firecrawl API key is required"],
    ["ahrefs-connector", "API Token is required"],
    ["semrush-connector", "API Key is required"],
    ["google-knowledge-graph", "API Key is required"],
    ["google-safe-browsing", "API Key is required"],
  ] as const)("%s guards its credential field", async (pluginId, message) => {
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)
    const result = await testConnectorAuth(pluginId, {})
    expect(result).toEqual({ ok: false, message })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("google-pagespeed is explicitly unsupported with a reason, not silent", async () => {
    const result = await testConnectorAuth("google-pagespeed", { api_key: "k" })
    expect(result.ok).toBe(false)
    expect(result.message).toContain("validated on the node's first run")
  })

  it("service-account Google APIs verify by minting the scoped token", async () => {
    vi.doMock("@/lib/execution/connectors/google-auth", () => ({
      getGoogleAccessToken: async () => "tok",
      getGoogleAccessTokenWithScopes: async () => "tok",
    }))
    vi.resetModules()
    const { testConnectorAuth: freshTest } = await import("@/lib/execution/connectors/auth-test")
    const result = await freshTest("google-search-console", {
      service_account_json: '{"client_email":"x","private_key":"y","token_uri":"z"}',
    })
    expect(result).toEqual({ ok: true, message: "Service account authenticated for Search Console" })
    vi.doUnmock("@/lib/execution/connectors/google-auth")
    vi.resetModules()
  })
})
