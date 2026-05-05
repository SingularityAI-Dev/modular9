import { NextRequest, NextResponse } from "next/server"
import { chatWithAgent } from "@/actions/agent"

export const dynamic = "force-dynamic"

// Dev-only Composer UAT bridge for Phase 33.
// Returns 404 in production so this never ships.
export async function POST(req: NextRequest) {
  if (process.env.NODE_ENV === "production") {
    return new NextResponse("Not Found", { status: 404 })
  }

  let body: { prompt?: unknown; nodes?: unknown; edges?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 })
  }

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : ""
  if (!prompt) {
    return NextResponse.json({ error: "prompt required" }, { status: 400 })
  }
  const nodes = Array.isArray(body.nodes) ? body.nodes : []
  const edges = Array.isArray(body.edges) ? body.edges : []

  const start = Date.now()
  try {
    const response = await chatWithAgent(prompt, nodes as never, edges as never)
    const durationMs = Date.now() - start
    return NextResponse.json({ ok: true, durationMs, response })
  } catch (e: unknown) {
    const durationMs = Date.now() - start
    const err = e as { message?: string; stack?: string; name?: string }
    return NextResponse.json(
      { ok: false, durationMs, error: err?.message ?? "unknown", name: err?.name, stack: err?.stack },
      { status: 500 }
    )
  }
}
