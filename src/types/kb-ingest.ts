/**
 * Shared type contracts for the kb-ingest BullMQ queue.
 *
 * KBIngestJobData is the JSON-serializable payload BullMQ stores in Redis.
 * The raw Buffer is base64-encoded by the producer (enqueueIngest) and decoded
 * by the worker handler. This avoids BullMQ's default byte-array JSON shape
 * which is ~5x larger than base64.
 *
 * KBProgressEvent is the JSON payload published to Redis channel
 * `kb:<kbId>:progress` — consumed by Phase 27 SSE endpoint.
 */

export interface KBIngestJobData {
  /** kb_documents.id — the user-visible document tracking ID */
  documentId: string
  /** knowledge_bases.id this document will be ingested into */
  kbId: string
  /** owning user id (for IDOR checks inside ingestDocument()) */
  userId: string
  /** opaque reference — filename, URL, etc. */
  sourceRef: string
  /** e.g. "pdf", "docx", "md", "txt", "url" — used for display, not routing */
  sourceType: string
  /** base64-encoded file contents. Worker decodes with Buffer.from(buffer, 'base64'). */
  buffer: string
  /** MIME type — routes to the correct extractor inside ingestDocument() */
  mimeType: string
}

export type KBProgressEvent =
  | { type: "queued"; documentId: string; sourceRef: string }
  | { type: "processing"; documentId: string }
  | { type: "indexed"; documentId: string; chunkCount: number }
  | { type: "failed"; documentId: string; error: string }

/**
 * Redis pub/sub channel name for KB ingest progress.
 * Channel is per-KB, not per-document. UI filters client-side by documentId.
 */
export function kbProgressChannel(kbId: string): string {
  return `kb:${kbId}:progress`
}

/**
 * BullMQ queue name for kb-ingest jobs. Single source of truth — both the
 * producer (src/lib/queue/kb-ingest.ts) and the worker consumer
 * (src/workers/execution.worker.ts) read this constant.
 *
 * Override via `KB_INGEST_QUEUE_NAME` env var to isolate UAT runs from prod
 * (e.g. `KB_INGEST_QUEUE_NAME=kb-ingest-uat` so a local UAT worker doesn't
 * race the always-warm Render production worker for the same Redis queue).
 */
export const KB_INGEST_QUEUE_NAME = process.env.KB_INGEST_QUEUE_NAME || "kb-ingest"

/**
 * Maximum raw buffer size acceptable for inline base64 transport over BullMQ.
 *
 * Rationale (from RESEARCH Priority 6 + Open Question #2):
 * - Base64 adds 33% overhead: 4MB raw → 5.3MB encoded
 * - Upstash free tier assumed ~1MB max message size (A1 in research assumptions)
 * - 700_000 raw bytes → ~933_333 base64 bytes — fits under 1MB ceiling
 * - v1.5 Vercel Hobby upload cap is 4MB at the API layer, but this queue
 *   path cannot accept the full 4MB until either (a) Upstash paid tier, or
 *   (b) blob-transport refactor deferred to v1.6.
 * - Exceeding this threshold throws at enqueue time with a human-readable message.
 */
export const MAX_INGEST_BUFFER_BYTES = 700_000
