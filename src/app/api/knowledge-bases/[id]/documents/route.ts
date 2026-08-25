/**
 * POST /api/knowledge-bases/[id]/documents — multipart upload (KB-API-06)
 *
 * Per CONTEXT D-09: 4MB Content-Length pre-check + post-parse file.size check.
 * Per CONTEXT D-10: mime whitelist (pdf/docx/md/txt) with extension fallback.
 * Per CONTEXT D-11: form fields { file (required), sourceRef? }.
 * Per RESEARCH Pitfall 3: 700KB queue transport cap surfaces as 413 with operator message.
 */
export const runtime = "nodejs"
export const dynamic = "force-dynamic"

import { and, eq } from "drizzle-orm"
import { NextResponse } from "next/server"
import { resolveAuthenticatedUserId } from "@/lib/api-key-auth"
import { checkKBRateLimit } from "@/lib/knowledge-base/rate-limit"
import { withUserScope } from "@/lib/db/scoped"
import { knowledgeBases } from "@/lib/db/schema"
import { enqueueIngest } from "@/lib/queue/kb-ingest"
import { isKnowledgeBaseEnabled } from "@/lib/feature-flags"

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024 // 4_194_304

const MIME_WHITELIST = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/markdown",
  "text/plain",
])
const EXT_FALLBACK: Record<string, string> = {
  ".pdf": "application/pdf",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".md": "text/markdown",
  ".txt": "text/plain",
}

/** Size + mime validation for the uploaded file; resolves mime from the extension fallback table. */
function validateUploadFile(
  fileField: FormDataEntryValue | null,
): { file: File; mimeType: string } | { response: NextResponse } {
  if (!(fileField instanceof File)) {
    return { response: NextResponse.json({ error: "file field is required" }, { status: 400 }) }
  }
  if (fileField.size > MAX_UPLOAD_BYTES) {
    return {
      response: NextResponse.json(
        { error: "File exceeds 4MB upload limit (Vercel Hobby cap)" },
        { status: 413 },
      ),
    }
  }
  // Resolve mime: prefer file.type, fall back to extension
  let mimeType = fileField.type
  if (!MIME_WHITELIST.has(mimeType)) {
    const ext = fileField.name.toLowerCase().match(/\.[^.]+$/)?.[0]
    if (ext && EXT_FALLBACK[ext]) {
      mimeType = EXT_FALLBACK[ext]
    } else {
      return {
        response: NextResponse.json(
          { error: "Unsupported file type. Allowed: pdf, docx, md, txt" },
          { status: 415 },
        ),
      }
    }
  }
  return { file: fileField, mimeType }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!isKnowledgeBaseEnabled()) {
    return new Response(null, { status: 404 })
  }
  const auth = await resolveAuthenticatedUserId(request)
  if ("response" in auth) return auth.response
  const { userId } = auth

  const rl = await checkKBRateLimit(userId, "upload")
  if (!rl.ok) {
    return NextResponse.json(rl.body, { status: rl.status, headers: rl.headers })
  }

  const { id } = await params

  // IDOR — verify KB ownership before reading body
  const kb = await withUserScope(userId, (tx) =>
    tx.query.knowledgeBases.findFirst({
      where: and(eq(knowledgeBases.id, id), eq(knowledgeBases.userId, userId)),
    })
  )
  if (!kb) return NextResponse.json({ error: "Not found" }, { status: 404 })

  // Pre-check Content-Length (cheaper than parsing body)
  const contentLength = Number(request.headers.get("content-length") ?? 0)
  if (contentLength > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: "File exceeds 4MB upload limit (Vercel Hobby cap)" },
      { status: 413 },
    )
  }

  let form: FormData
  try {
    form = await request.formData()
  } catch (err) {
    console.error("[api/knowledge-bases/[id]/documents] formData parse error:", err)
    return NextResponse.json({ error: "Invalid multipart body" }, { status: 400 })
  }

  const validated = validateUploadFile(form.get("file"))
  if ("response" in validated) return validated.response
  const { file, mimeType } = validated

  const buffer = Buffer.from(await file.arrayBuffer())
  const sourceRefRaw = form.get("sourceRef")
  const sourceRef =
    typeof sourceRefRaw === "string" && sourceRefRaw.trim().length > 0
      ? sourceRefRaw.trim()
      : file.name

  try {
    const { documentId } = await enqueueIngest({
      kbId: id,
      userId,
      sourceRef,
      buffer,
      mimeType,
    })
    return NextResponse.json({ documentId, status: "queued" }, { status: 202 })
  } catch (err) {
    console.error("[api/knowledge-bases/[id]/documents] enqueueIngest error:", err)
    const msg = err instanceof Error ? err.message : ""
    if (msg.startsWith("File too large for inline queue transport")) {
      // Per RESEARCH Pitfall 3: 4MB Vercel cap is operative limit, but Upstash
      // queue caps at ~700KB raw / ~933KB base64. Surface with operator message.
      return NextResponse.json(
        {
          error:
            "File exceeds inline-queue transport limit (~700KB raw). Vercel Hobby allows 4MB upload but Upstash queue caps at 1MB. Upgrade required for larger files.",
        },
        { status: 413 },
      )
    }
    return NextResponse.json({ error: "Failed to enqueue ingest" }, { status: 500 })
  }
}
