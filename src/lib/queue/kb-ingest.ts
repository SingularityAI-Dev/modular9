/**
 * Shared BullMQ Queue for kb-ingest jobs (KB-QUEUE-01).
 *
 * Mirrors src/lib/execution/queue.ts pattern exactly:
 * - lazy singleton
 * - URL-parsed Redis connection config
 * - error listener for surface connection failures
 *
 * Producer enqueueIngest() is the single entry point the API layer calls
 * to start an ingest (KB-QUEUE-02). Inserts kb_documents row with status='queued'
 * FIRST, then enqueues the BullMQ job. If queue.add fails after the DB insert
 * succeeds, the row is left at status='queued' with no worker job — an operator
 * can see this in /settings/knowledge-bases (Phase 28) and delete/re-enqueue.
 *
 * Buffer is base64-encoded in the job payload to avoid BullMQ's default
 * byte-array JSON serialization (~5x larger than base64).
 *
 * Size guard: MAX_INGEST_BUFFER_BYTES (700_000) rejects files that would
 * exceed Upstash's assumed 1MB max message size after base64 overhead.
 * See src/types/kb-ingest.ts for rationale.
 *
 * SERVER-SIDE ONLY.
 */

import { Queue } from "bullmq"
import { withUserScope } from "@/lib/db/scoped"
import { kbDocuments } from "@/lib/db/schema"
import {
  type KBIngestJobData,
  KB_INGEST_QUEUE_NAME,
  MAX_INGEST_BUFFER_BYTES,
} from "@/types/kb-ingest"

// ---------------------------------------------------------------------------
// Redis connection config (copied from src/lib/execution/queue.ts — same pattern)
// ---------------------------------------------------------------------------

type RedisConnectionConfig = {
  host: string
  port: number
  username?: string
  password?: string
  tls?: Record<string, never>
  family?: 0
}

function parseRedisConnection(): RedisConnectionConfig {
  const url = process.env.REDIS_URL
  if (url) {
    try {
      const parsed = new URL(url)
      const isTls = parsed.protocol === "rediss:"
      return {
        host: parsed.hostname || "localhost",
        port: Number(parsed.port) || (isTls ? 6380 : 6379),
        username: parsed.username || undefined,
        password: parsed.password ? decodeURIComponent(parsed.password) : undefined,
        ...(isTls ? { tls: {} as Record<string, never> } : {}),
        family: 0 as const,
      }
    } catch {
      /* fall through */
    }
  }
  return {
    host: process.env.REDIS_HOST ?? "localhost",
    port: Number(process.env.REDIS_PORT ?? 6379),
  }
}

// ---------------------------------------------------------------------------
// Queue singleton
// ---------------------------------------------------------------------------

let _ingestQueue: Queue<KBIngestJobData> | null = null

export function getIngestQueue(): Queue<KBIngestJobData> {
  if (!_ingestQueue) {
    _ingestQueue = new Queue<KBIngestJobData>(KB_INGEST_QUEUE_NAME, {
      connection: parseRedisConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: "exponential", delay: 2000 },
        removeOnComplete: { count: 100 },
        removeOnFail: { count: 50 },
      },
    })
    _ingestQueue.on("error", (err) => {
      console.error("[kb-queue] BullMQ queue error:", err instanceof Error ? err.message : err)
    })
  }
  return _ingestQueue
}

// ---------------------------------------------------------------------------
// Producer
// ---------------------------------------------------------------------------

export interface EnqueueIngestParams {
  kbId: string
  userId: string
  sourceRef: string
  buffer: Buffer
  mimeType: string
  /**
   * Override the MIME-derived source_type. Pass "url" for URL ingest so the
   * reindex route (reindex/route.ts:43) can identify reindexable docs. File
   * uploads omit this and get the MIME-derived value (pdf/md/txt/docx).
   *
   * Without this override, URL-ingested docs get source_type="md" (because
   * Firecrawl returns markdown), which makes reindex reject them — the bug
   * surfaced in Phase 27 UAT Test 2d.
   */
  sourceType?: string
}

export interface EnqueueIngestResult {
  jobId: string
  documentId: string
}

/**
 * Derive a short sourceType label from MIME type. Used only for display in
 * kb_documents.source_type. Unknown types pass through — ingestDocument()
 * handles unknown MIMEs via DocumentExtractionError.
 */
function deriveSourceType(mimeType: string): string {
  switch (mimeType) {
    case "application/pdf":
      return "pdf"
    case "text/markdown":
      return "md"
    case "text/plain":
      return "txt"
    case "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
      return "docx"
    default:
      return mimeType
  }
}

export async function enqueueIngest(
  params: EnqueueIngestParams,
): Promise<EnqueueIngestResult> {
  const { kbId, userId, sourceRef, buffer, mimeType } = params

  // Upstash size guard — see MAX_INGEST_BUFFER_BYTES rationale in src/types/kb-ingest.ts
  if (buffer.length > MAX_INGEST_BUFFER_BYTES) {
    throw new Error(
      `File too large for inline queue transport: ${buffer.length} bytes > ${MAX_INGEST_BUFFER_BYTES} MAX_INGEST_BUFFER_BYTES. ` +
        `This threshold protects the Upstash ~1MB per-message limit after base64 overhead. ` +
        `Upload a smaller file or upgrade the Upstash plan / adopt blob transport (v1.6).`,
    )
  }

  const sourceType = params.sourceType ?? deriveSourceType(mimeType)

  // 1. INSERT kb_documents row with status='queued' — returns documentId.
  //    If this throws, nothing is enqueued (caller sees the error).
  const inserted = await withUserScope(userId, (tx) =>
    tx
      .insert(kbDocuments)
      .values({
        kbId,
        userId,
        sourceRef,
        sourceType,
        status: "queued",
      })
      .returning({ id: kbDocuments.id })
  )

  const documentId = inserted[0]?.id
  if (!documentId) {
    throw new Error("enqueueIngest: db.insert returned no id — aborting enqueue")
  }

  // 2. Enqueue BullMQ job — buffer base64-encoded.
  //    If this throws after the insert succeeded, the row remains at status='queued'
  //    with no worker job. An operator can see + delete/re-enqueue from the
  //    settings UI (Phase 28). We do NOT wrap this in a tx because the queue.add
  //    is not transactional with Postgres anyway.
  const job = await getIngestQueue().add("ingest", {
    documentId,
    kbId,
    userId,
    sourceRef,
    sourceType,
    buffer: buffer.toString("base64"),
    mimeType,
  })

  const jobId = job.id
  if (!jobId) {
    // BullMQ should always assign an id; this is defensive.
    throw new Error("enqueueIngest: queue.add returned job with no id")
  }

  return { jobId, documentId }
}
