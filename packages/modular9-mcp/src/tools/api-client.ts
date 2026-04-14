/**
 * Shared HTTP client for Modular9 MCP tools.
 *
 * Each tool is a thin wrapper around an authenticated fetch to a Modular9
 * API route. This helper centralizes env-var reading, Bearer-token auth,
 * and error-shape construction so individual tool files stay trivial.
 */

type ToolResult = {
  isError?: true
  content: Array<{ type: 'text'; text: string }>
}

function getConfig(): { baseUrl: string; apiKey: string | undefined } {
  return {
    baseUrl: process.env.MODULAR9_BASE_URL ?? 'https://vulpin-modular-nine.vercel.app',
    apiKey: process.env.MODULAR9_API_KEY,
  }
}

export function missingKeyError(): ToolResult {
  return {
    isError: true,
    content: [
      {
        type: 'text',
        text: 'MODULAR9_API_KEY is not set. Generate one at Settings > API Keys in your Modular9 dashboard, then export it in your shell (e.g. `export MODULAR9_API_KEY=m9_...`).',
      },
    ],
  }
}

export async function apiFetch(path: string, options?: RequestInit): Promise<ToolResult> {
  const { baseUrl, apiKey } = getConfig()
  if (!apiKey) return missingKeyError()

  try {
    const res = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        ...(options?.headers ?? {}),
      },
    })

    if (!res.ok) {
      const body = await res.text().catch(() => 'No response body')
      return {
        isError: true,
        content: [{ type: 'text', text: `API error ${res.status}: ${body}` }],
      }
    }

    const data = await res.json()
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return {
      isError: true,
      content: [{ type: 'text', text: `Fetch failed: ${message}` }],
    }
  }
}
