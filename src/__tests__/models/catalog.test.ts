/**
 * Live model catalog: per-provider response parsing, chat filtering, and the
 * qualified values the pickers store.
 *
 * fetchProviderModels is the only piece that touches a provider API; the DB
 * side (getUserModelCatalog) is covered by the integration script in the same
 * change, not here, so this file stays hermetic.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { fetchProviderModels } from "@/lib/models/catalog"

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response
}

let fetchMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  fetchMock = vi.fn()
  vi.stubGlobal("fetch", fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("openai", () => {
  it("keeps chat families and drops embeddings, audio and image models", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: [
          { id: "gpt-4o" },
          { id: "gpt-4o-mini" },
          { id: "o3-mini" },
          { id: "text-embedding-3-large" },
          { id: "whisper-1" },
          { id: "dall-e-3" },
          { id: "tts-1" },
          { id: "omni-moderation-latest" },
          { id: "gpt-3.5-turbo-instruct" },
        ],
      })
    )
    const models = await fetchProviderModels("openai", "sk-test")
    expect(models.map((m) => m.value)).toEqual([
      "openai:gpt-4o",
      "openai:gpt-4o-mini",
      "openai:o3-mini",
    ])
  })

  it("sends the key as a bearer token and never in the URL", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: [] }))
    await fetchProviderModels("openai", "sk-secret")
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).not.toContain("sk-secret")
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer sk-secret")
  })
})

describe("anthropic", () => {
  it("uses display_name as the label and the id as the wire value", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: [{ id: "claude-sonnet-4-6", display_name: "Claude Sonnet 4.6" }],
      })
    )
    const models = await fetchProviderModels("anthropic", "sk-ant-test")
    expect(models).toEqual([
      { value: "anthropic:claude-sonnet-4-6", label: "Claude Sonnet 4.6" },
    ])
  })

  it("sends the versioned x-api-key headers", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: [] }))
    await fetchProviderModels("anthropic", "sk-ant-test")
    const headers = fetchMock.mock.calls[0][1].headers as Record<string, string>
    expect(headers["x-api-key"]).toBe("sk-ant-test")
    expect(headers["anthropic-version"]).toBe("2023-06-01")
  })
})

describe("gemini", () => {
  it("strips the models/ prefix and keeps only generateContent models", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        models: [
          {
            name: "models/gemini-2.5-pro",
            displayName: "Gemini 2.5 Pro",
            supportedGenerationMethods: ["generateContent", "countTokens"],
          },
          {
            name: "models/text-embedding-004",
            displayName: "Text Embedding 004",
            supportedGenerationMethods: ["embedContent"],
          },
          {
            name: "models/aqa",
            displayName: "AQA",
            supportedGenerationMethods: ["generateAnswer"],
          },
        ],
      })
    )
    const models = await fetchProviderModels("gemini", "AIza-test")
    expect(models).toEqual([
      { value: "gemini:gemini-2.5-pro", label: "Gemini 2.5 Pro" },
    ])
  })
})

describe("openrouter", () => {
  it("checks the key against an authenticated endpoint before trusting the public list", async () => {
    // /v1/models is public and returns 200 for any key (verified 2026-09-02),
    // so without the /v1/key precondition a bad key filled the picker with
    // models that then 401 on first execution.
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: "invalid" }, 401))
    await expect(fetchProviderModels("openrouter", "bad")).rejects.toThrow(/rejected the saved API key \(401\)/)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][0]).toBe("https://openrouter.ai/api/v1/key")
  })

  it("qualifies vendor-prefixed ids under openrouter, not the impersonated vendor", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ data: { label: "ok" } }))
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: [
          { id: "anthropic/claude-sonnet-4.6", name: "Anthropic: Claude Sonnet 4.6" },
          { id: "google/gemini-3-pro", name: "Google: Gemini 3 Pro" },
        ],
      })
    )
    const models = await fetchProviderModels("openrouter", "sk-or-test")
    expect(models.map((m) => m.value)).toEqual([
      "openrouter:anthropic/claude-sonnet-4.6",
      "openrouter:google/gemini-3-pro",
    ])
  })
})

describe("nvidia", () => {
  it("drops embedding and rerank endpoints from the NIM catalog", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: [
          { id: "nvidia/llama-3.3-nemotron-super-49b-v1" },
          { id: "nvidia/nv-embedqa-e5-v5" },
          { id: "nvidia/nv-rerankqa-mistral-4b-v3" },
        ],
      })
    )
    const models = await fetchProviderModels("nvidia", "nvapi-test")
    expect(models.map((m) => m.value)).toEqual([
      "nvidia:nvidia/llama-3.3-nemotron-super-49b-v1",
    ])
  })
})

describe("new OpenAI-compatible providers", () => {
  it("groq: qualifies chat models and drops whisper/guard", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: [
          { id: "llama-3.3-70b-versatile" },
          { id: "whisper-large-v3" },
          { id: "meta-llama/llama-guard-4-12b" },
        ],
      })
    )
    const models = await fetchProviderModels("groq", "gsk-test")
    expect(models.map((m) => m.value)).toEqual(["groq:llama-3.3-70b-versatile"])
  })

  it("together: tolerates a bare-array response shape", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [
        { id: "meta-llama/Llama-3.3-70B-Instruct-Turbo" },
        { id: "BAAI/bge-large-en-v1.5" },
      ],
    } as Response)
    const models = await fetchProviderModels("together", "sk-test")
    expect(models.map((m) => m.value)).toEqual([
      "together:meta-llama/Llama-3.3-70B-Instruct-Turbo",
    ])
  })

  it("deepinfra: drops audio/image models, keeps chat", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: [
          { id: "meta-llama/Llama-3.3-70B-Instruct" },
          { id: "ResembleAI/chatterbox-turbo" },
          { id: "black-forest-labs/FLUX.1-dev" },
        ],
      })
    )
    const models = await fetchProviderModels("deepinfra", "sk-test")
    expect(models.map((m) => m.value)).toEqual(["deepinfra:meta-llama/Llama-3.3-70B-Instruct"])
  })

  it("huggingface: validates the key against whoami-v2 before trusting the public list", async () => {
    // The HF router /v1/models is public, so without the precondition a bad key
    // would fill the picker. whoami-v2 401s on a bad token.
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: "invalid" }, 401))
    await expect(fetchProviderModels("huggingface", "bad")).rejects.toThrow(
      /rejected the saved API key \(401\)/
    )
    expect(fetchMock.mock.calls[0][0]).toBe("https://huggingface.co/api/whoami-v2")
  })

  it("huggingface: lists chat models once the key checks out", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ name: "geez" }))
    fetchMock.mockResolvedValue(jsonResponse({ data: [{ id: "zai-org/GLM-5.3-Flash" }] }))
    const models = await fetchProviderModels("huggingface", "hf_test")
    expect(models.map((m) => m.value)).toEqual(["huggingface:zai-org/GLM-5.3-Flash"])
  })
})

describe("shared behaviour", () => {
  it("de-duplicates repeated ids", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ data: [{ id: "gpt-4o" }, { id: "gpt-4o" }] })
    )
    const models = await fetchProviderModels("openai", "sk-test")
    expect(models).toHaveLength(1)
  })

  it("sorts by label so the picker order is stable", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ data: [{ id: "gpt-4o-mini" }, { id: "gpt-4o" }, { id: "o3-mini" }] })
    )
    const models = await fetchProviderModels("openai", "sk-test")
    expect(models.map((m) => m.label)).toEqual(["gpt-4o", "gpt-4o-mini", "o3-mini"])
  })

  it("throws on a non-OK response so the caller can scope the failure to one group", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: "nope" }, 401))
    await expect(fetchProviderModels("openai", "bad-key")).rejects.toThrow(/returned 401/)
  })

  it("tolerates a response with no recognisable list", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ unexpected: true }))
    await expect(fetchProviderModels("openai", "sk-test")).resolves.toEqual([])
  })
})
