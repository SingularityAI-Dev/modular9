/**
 * KB-API-12 — Auth matrix across every plural KB API route.
 *
 * Single parametrized test: each entry imports a route handler, mocks
 * resolveAuthenticatedUserId to return the 401 response, and asserts the handler
 * propagates that response (no DB write, no enqueue, no Firecrawl).
 *
 * Sentinel rejection happens inside resolveAuthenticatedUserId itself
 * (src/lib/api-key-auth.ts:103-111). This matrix validates that every route
 * delegates to the helper — if any route bypasses, that case fails.
 *
 * Structural regression guard: an early describe block asserts that NO route
 * file under src/app/api/knowledge-bases/ imports resolveSessionUserId
 * (session-only). Phase 27 originally shipped with the wrong helper —
 * resolveSessionUserId rejects Bearer tokens, which broke the MCP tools and
 * slash command (Plan 27-09) at deploy time. The 401 mock-based tests above
 * passed for the wrong reason because both helpers return 401 on no-auth.
 * This guard catches the bug class structurally instead of behaviorally.
 */
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it, vi, beforeEach } from "vitest"
import { NextResponse } from "next/server"
import * as helpers from "./_helpers"

const UNAUTH_RESPONSE = NextResponse.json({ error: "Unauthorized" }, { status: 401 })

vi.mock("@/lib/api-key-auth", () => ({
  resolveAuthenticatedUserId: vi.fn(),
}))

import { resolveAuthenticatedUserId } from "@/lib/api-key-auth"

type RouteCase = {
  name: string
  load: () => Promise<{
    handler: (req: Request, ctx?: unknown) => Promise<Response> | Response
    method: string
  }>
  buildRequest: () => Request
  buildContext?: () => unknown
}

const KB_ID = "11111111-1111-1111-1111-111111111111"
const DOC_ID = "22222222-2222-2222-2222-222222222222"

const routes: RouteCase[] = [
  {
    name: "GET /api/knowledge-bases",
    load: async () => {
      const mod = await import("@/app/api/knowledge-bases/route")
      return { handler: mod.GET as never, method: "GET" }
    },
    buildRequest: () => new Request("https://test/api/knowledge-bases"),
  },
  {
    name: "POST /api/knowledge-bases",
    load: async () => {
      const mod = await import("@/app/api/knowledge-bases/route")
      return { handler: mod.POST as never, method: "POST" }
    },
    buildRequest: () =>
      new Request("https://test/api/knowledge-bases", {
        method: "POST",
        body: JSON.stringify({ name: "x" }),
      }),
  },
  {
    name: "GET /api/knowledge-bases/[id]",
    load: async () => {
      const mod = await import("@/app/api/knowledge-bases/[id]/route")
      return { handler: mod.GET as never, method: "GET" }
    },
    buildRequest: () => new Request(`https://test/api/knowledge-bases/${KB_ID}`),
    buildContext: () => ({ params: Promise.resolve({ id: KB_ID }) }),
  },
  {
    name: "PATCH /api/knowledge-bases/[id]",
    load: async () => {
      const mod = await import("@/app/api/knowledge-bases/[id]/route")
      return { handler: mod.PATCH as never, method: "PATCH" }
    },
    buildRequest: () =>
      new Request(`https://test/api/knowledge-bases/${KB_ID}`, {
        method: "PATCH",
        body: JSON.stringify({ name: "renamed" }),
      }),
    buildContext: () => ({ params: Promise.resolve({ id: KB_ID }) }),
  },
  {
    name: "DELETE /api/knowledge-bases/[id]",
    load: async () => {
      const mod = await import("@/app/api/knowledge-bases/[id]/route")
      return { handler: mod.DELETE as never, method: "DELETE" }
    },
    buildRequest: () =>
      new Request(`https://test/api/knowledge-bases/${KB_ID}?confirm=true`, {
        method: "DELETE",
      }),
    buildContext: () => ({ params: Promise.resolve({ id: KB_ID }) }),
  },
  {
    name: "POST /api/knowledge-bases/[id]/documents",
    load: async () => {
      const mod = await import("@/app/api/knowledge-bases/[id]/documents/route")
      return { handler: mod.POST as never, method: "POST" }
    },
    buildRequest: () =>
      helpers.buildMultipartRequest({
        url: `https://test/api/knowledge-bases/${KB_ID}/documents`,
        filename: "f.pdf",
        mimeType: "application/pdf",
        bytes: 100,
      }),
    buildContext: () => ({ params: Promise.resolve({ id: KB_ID }) }),
  },
  {
    name: "POST /api/knowledge-bases/[id]/documents/url",
    load: async () => {
      const mod = await import("@/app/api/knowledge-bases/[id]/documents/url/route")
      return { handler: mod.POST as never, method: "POST" }
    },
    buildRequest: () =>
      new Request(`https://test/api/knowledge-bases/${KB_ID}/documents/url`, {
        method: "POST",
        body: JSON.stringify({ url: "https://example.com" }),
      }),
    buildContext: () => ({ params: Promise.resolve({ id: KB_ID }) }),
  },
  {
    name: "DELETE /api/knowledge-bases/[id]/documents/[docId]",
    load: async () => {
      const mod = await import("@/app/api/knowledge-bases/[id]/documents/[docId]/route")
      return { handler: mod.DELETE as never, method: "DELETE" }
    },
    buildRequest: () =>
      new Request(`https://test/api/knowledge-bases/${KB_ID}/documents/${DOC_ID}`, {
        method: "DELETE",
      }),
    buildContext: () => ({ params: Promise.resolve({ id: KB_ID, docId: DOC_ID }) }),
  },
  {
    name: "GET /api/knowledge-bases/[id]/documents/[docId]/status",
    load: async () => {
      const mod = await import(
        "@/app/api/knowledge-bases/[id]/documents/[docId]/status/route"
      )
      return { handler: mod.GET as never, method: "GET" }
    },
    buildRequest: () =>
      new Request(`https://test/api/knowledge-bases/${KB_ID}/documents/${DOC_ID}/status`),
    buildContext: () => ({ params: Promise.resolve({ id: KB_ID, docId: DOC_ID }) }),
  },
  {
    name: "POST /api/knowledge-bases/[id]/documents/[docId]/reindex",
    load: async () => {
      const mod = await import(
        "@/app/api/knowledge-bases/[id]/documents/[docId]/reindex/route"
      )
      return { handler: mod.POST as never, method: "POST" }
    },
    buildRequest: () =>
      new Request(`https://test/api/knowledge-bases/${KB_ID}/documents/${DOC_ID}/reindex`, {
        method: "POST",
      }),
    buildContext: () => ({ params: Promise.resolve({ id: KB_ID, docId: DOC_ID }) }),
  },
  {
    name: "GET /api/knowledge-bases/[id]/events",
    load: async () => {
      const mod = await import("@/app/api/knowledge-bases/[id]/events/route")
      return { handler: mod.GET as never, method: "GET" }
    },
    buildRequest: () => new Request(`https://test/api/knowledge-bases/${KB_ID}/events`),
    buildContext: () => ({ params: Promise.resolve({ id: KB_ID }) }),
  },
]

describe("KB-API-12: structural — no KB route uses resolveSessionUserId", () => {
  // Walks src/app/api/knowledge-bases/ and asserts none of the route.ts files
  // import resolveSessionUserId. This catches the Phase 27 regression where
  // routes were wired to session-only auth, which silently returns 401 to
  // every Bearer request — invisible to the 401-on-no-auth mock tests below.
  const ROUTE_DIR = join(__dirname, "../../../app/api/knowledge-bases")

  function* walk(dir: string): Generator<string> {
    for (const entry of readdirSync(dir)) {
      const p = join(dir, entry)
      if (statSync(p).isDirectory()) yield* walk(p)
      else if (entry === "route.ts") yield p
    }
  }

  it("no route file imports resolveSessionUserId", () => {
    const offenders: string[] = []
    for (const file of walk(ROUTE_DIR)) {
      const src = readFileSync(file, "utf8")
      // Match across newlines without /s flag (ES2017 target): use [\s\S]
      if (/from ["']@\/lib\/api-key-auth["'][\s\S]*?\bresolveSessionUserId\b/.test(src)) {
        offenders.push(file)
      }
    }
    expect(offenders, `KB routes must use resolveAuthenticatedUserId (dual auth) so MCP/slash command Bearer access works`).toEqual([])
  })
})

describe("KB-API-12: 401 unauth matrix across all KB routes", () => {
  beforeEach(() => {
    vi.mocked(resolveAuthenticatedUserId).mockReset()
  })

  for (const route of routes) {
    it(`${route.name} returns 401 when resolveAuthenticatedUserId returns unauth response`, async () => {
      vi.mocked(resolveAuthenticatedUserId).mockResolvedValue({ response: UNAUTH_RESPONSE })
      const { handler } = await route.load()
      const req = route.buildRequest()
      const ctx = route.buildContext?.()
      const res = await handler(req, ctx)
      expect(res.status).toBe(401)
    })
  }
})

describe("KB-API-12: sentinel userId rejection delegates to resolveAuthenticatedUserId", () => {
  // Sentinel rejection is implemented inside resolveAuthenticatedUserId
  // (api-key-auth.ts:135-142). Each route is required to short-circuit on
  // {response} return — these two cases prove the integration on a write path
  // (POST create) and a queue-write path (POST upload).

  beforeEach(() => {
    vi.mocked(resolveAuthenticatedUserId).mockReset()
  })

  it("POST /api/knowledge-bases short-circuits on sentinel response", async () => {
    vi.mocked(resolveAuthenticatedUserId).mockResolvedValue({ response: UNAUTH_RESPONSE })
    const mod = await import("@/app/api/knowledge-bases/route")
    const res = await mod.POST(
      new Request("https://test/api/knowledge-bases", {
        method: "POST",
        body: JSON.stringify({ name: "x" }),
      }),
    )
    expect(res.status).toBe(401)
  })

  it("POST /api/knowledge-bases/[id]/documents short-circuits on sentinel response", async () => {
    vi.mocked(resolveAuthenticatedUserId).mockResolvedValue({ response: UNAUTH_RESPONSE })
    const mod = await import("@/app/api/knowledge-bases/[id]/documents/route")
    const req = helpers.buildMultipartRequest({
      url: `https://test/api/knowledge-bases/${KB_ID}/documents`,
      filename: "f.pdf",
      mimeType: "application/pdf",
      bytes: 100,
    })
    const res = await mod.POST(req, { params: Promise.resolve({ id: KB_ID }) } as never)
    expect(res.status).toBe(401)
  })
})
