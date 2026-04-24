# Phase 26: Document Ingestion Queue + Worker Handler — Research

**Researched:** 2026-04-24
**Domain:** BullMQ worker extension, Drizzle schema migration, Redis pub/sub, async job lifecycle
**Confidence:** HIGH (all findings verified against live codebase files — no assumed claims)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- KB-Q-D1: Queue name `kb-ingest`. Same Redis as `workflow-executions`. Separate BullMQ queues, not a discriminator.
- KB-Q-D2: Single worker process (`src/workers/execution.worker.ts`), two `Worker` instances. Shared HTTP health server, shared Redis/DB connection lifecycle.
- KB-Q-D3: No BullMQ DLQ. Failed ingests stay in `kb_documents` with `status='failed'` + `errorMessage`.
- KB-Q-D4: `attempts: 3`, `backoff: { type: 'exponential', delay: 2000 }`. Terminal failure after 3 → `status='failed'`.
- KB-Q-D5: Table name `kb_documents`.
- KB-Q-D6: Columns: id (uuid pk), kb_id (uuid FK→knowledge_bases CASCADE), user_id (uuid FK→users), source_ref (text), source_type (text), status (text CHECK queued|processing|indexed|failed), chunk_count (int nullable), error_message (text nullable), created_at (timestamp default now()), indexed_at (timestamp nullable).
- KB-Q-D7: Migration filename NOT `0008_kb_documents.sql` (taken). Use next available — confirmed `0009_kb_documents.sql`.
- KB-Q-D8: Add `kbDocuments` pgTable to `src/lib/db/schema.ts`, matching `knowledgeBases` pattern.
- KB-Q-D9: Producer: `enqueueIngest(params: { kbId, userId, sourceRef, buffer: Buffer, mimeType }): Promise<{ jobId: string; documentId: string }>`.
- KB-Q-D10: Producer flow: INSERT `kb_documents` (status=queued) → queue.add() → return both IDs.
- KB-Q-D11: Buffer transport: inline base64 in job payload (acceptable for ≤4MB v1.5 cap).
- KB-Q-D12: Handler signature: `async (job: Job) => void`.
- KB-Q-D13: Handler flow: parse → UPDATE processing → publish → decode buffer → `ingestDocument()` → UPDATE indexed/chunksAdded → publish. On throw: BullMQ retries up to 3; terminal fail via `worker.on('failed', ...)`.
- KB-Q-D14: Error messages must be human-readable.
- KB-Q-D15: Redis channel: `kb:<kbId>:progress`.
- KB-Q-D16: Event payload types: `queued | processing | indexed | failed` (exact shape in CONTEXT.md).
- KB-Q-D17: Reuse existing Redis publisher client pattern from worker — don't create a new one.
- KB-Q-D18: Call `ingestDocument({kbId, userId, sourceRef, buffer, mimeType})` from `src/lib/knowledge-base/ingest.ts`.
- KB-Q-D19: Do NOT modify `ingestDocument()`.
- KB-Q-D20..D26: Out of scope: API routes, SSE endpoint, upload handling, canvas UI, feature flag gating at API/UI layer, BullMQ DLQ, URL ingest.

### Claude's Discretion
- Exact Drizzle schema syntax (pgTable definition, types, index choices).
- Index recommendation: at least `(kb_id, status)` composite for likely filter paths.
- Buffer base64 overhead vs blob transient storage — inline base64 is the default.
- Retry backoff tuning (2s/4s/8s is fine).
- Whether to use `Worker.on('failed', ...)` or a separate `QueueEvents` listener for the failed handler.
- Integration test shape.

### Deferred Ideas (OUT OF SCOPE)
- BullMQ DLQ.
- URL ingest / Firecrawl.
- SSE endpoint / API routes.
- Canvas + Settings UI.
- Rate limiting / observability / staged rollout.
- Blob-based buffer transport.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| KB-QUEUE-01 | `kb-ingest` BullMQ queue on same Redis; worker process starts two `Worker` instances sharing HTTP health server | Confirmed — worker.ts pattern supports multiple Worker instantiations; `getRedisConnectionConfig()` is reusable |
| KB-QUEUE-02 | `enqueueIngest()` inserts `kb_documents` row + enqueues job; worker transitions row through status states with Redis pub/sub events | Confirmed — `getExecutionQueue()` lazy-singleton pattern is the model; `createRedisClient()` is the pub/sub pattern |
| KB-QUEUE-03 | Migration creates `kb_documents` with all required columns + FK CASCADE | Confirmed — next migration number is `0009`; `knowledgeBases` Drizzle pattern is directly copyable |
| KB-QUEUE-04 | Progress events published to `kb:<kbId>:progress` Redis channel | Confirmed — `pubClient.publish()` pattern already established in worker for `run:{runId}` events |
| KB-QUEUE-05 | Deliberately failing ingest retries 3× with backoff, lands at `status=failed` with human-readable errorMessage; no DLQ | Confirmed — BullMQ 5.74.1 has `UnrecoverableError` for terminal-fail bypass; `Worker.on('failed', ...)` is the existing pattern |
</phase_requirements>

---

## Summary

Phase 26 builds the async ingestion pipeline on top of Phase 25's `ingestDocument()` engine. The `kb-ingest` BullMQ queue mirrors the existing `workflow-executions` queue (defined in `src/lib/execution/queue.ts` — a lazy-singleton exported as `getExecutionQueue()`). The worker file (`src/workers/execution.worker.ts`) already instantiates one `Worker` instance, one heartbeat Redis client, one pub/sub `publish` helper, an HTTP health server, and a `shutdown()` function — Phase 26 adds a second `Worker` instance alongside these without reorganizing the file structure. The critical risk is **`ingestDocument()` is NOT idempotent**: it does a blind `INSERT` with additive counter increments and no `ON CONFLICT` clause, so a BullMQ retry will double-insert chunks and double-increment `documentCount`/`chunkCount`. The plan must guard against this by deleting chunks for `(kbId, sourceRef)` before each handler attempt, or by using a status-gate pattern in the handler itself.

**Primary recommendation:** Mirror `getExecutionQueue()` exactly for `getIngestQueue()`. Use `UnrecoverableError` (available in BullMQ 5.74.1) to skip retries on terminal errors. Add a pre-insert cleanup step inside the worker handler to make each attempt idempotent. Use `Worker.on('failed', ...)` for the terminal-failure DB update (same pattern as the existing worker).

---

## Current State

### Priority 1: Migration Number — CONFIRMED

[VERIFIED: ls drizzle/migrations/]

```
0000_bored_rage.sql
0001_safe_excalibur.sql
0002_white_zeigeist.sql
0003_free_korg.sql
0004_elite_xorn.sql
0005_reaper_failure_reason.sql
0006_tan_thunderbolts.sql
0007_kb_dim_1024.sql       ← Phase 25
0008_sloppy_morg.sql       ← Phase 31 (execution_history summary columns)
```

Drizzle journal `_journal.json` shows `idx: 8` as the last entry (tag `0008_sloppy_morg`). **The next migration MUST be `0009_kb_documents.sql`** — idx 9. Any `drizzle-kit generate` run will auto-number to `0009` because it reads `_journal.json` to find the next `idx`.

**ROADMAP.md Phase 26 success criterion still says `0008_kb_documents.sql` — this is stale. CONTEXT.md D-7 already acknowledges this. Migration file name: `0009_kb_documents.sql`.**

### Priority 2: Worker Shape — CONFIRMED

[VERIFIED: src/workers/execution.worker.ts — full file read]

| Concern | Finding | Line(s) |
|---------|---------|---------|
| Worker instantiation | `new Worker<ExecutionJobData>("workflow-executions", handler, options)` — top-level, not in a function | L232-912 |
| Connection | `getRedisConnectionConfig()` returns a host/port config object (NOT an ioredis instance — BullMQ type conflict if you pass ioredis) | L69-99 |
| Worker options | `concurrency: 5`, `stalledInterval: 300000`, `maxStalledCount: 1`, `drainDelay: 60`, `lockDuration: 120000`, `removeOnComplete: { count: 100 }`, `removeOnFail: { count: 50 }` | L899-912 |
| Redis pub/sub client | `createRedisClient()` returns a new ioredis instance from `REDIS_URL`. Pub/sub uses this. Each run creates `pubClient` and `cancelCheckClient` as per-run instances. | L106-127, L247-249 |
| Heartbeat client | A module-level `heartbeatClient = createRedisClient()` is the shared long-lived client used for the heartbeat and the `/health` endpoint. | L940 |
| HTTP health server | `httpServer` binds on `PORT` (env var, default 3001), responds to `/health` and `/`. | L977-1000 |
| Graceful shutdown | `shutdown(signal)` function: clears timers, closes httpServer, disconnects heartbeatClient, calls `worker.close()`, `process.exit(0)`. Handles both SIGTERM and SIGINT. | L1025-1041 |
| `worker.on('error', ...)` | Registered at module level — surfaces connection errors | L924-926 |
| `worker.on('failed', ...)` | Registered at module level — logs terminal failures | L927-929 |
| No `QueueEvents` | Confirmed `QueueEvents` is not imported or used (Phase 25.1 Layer 4 removed it). | L25 (imports only `Worker, Job`) |

**Key insight for Phase 26:** The `kb-ingest` Worker can be instantiated immediately after the existing `worker` declaration. It should use the **same** `getRedisConnectionConfig()` (already defined), the **same** `createRedisClient()` for its pub/sub publisher, and must be added to the `shutdown()` function alongside `worker.close()`.

The `heartbeatClient` is a long-lived module-level client — the `kb-ingest` worker handler should create per-job pub/sub clients (matching the existing per-run `pubClient` pattern) rather than sharing `heartbeatClient`.

### Priority 3: Queue Definition — CONFIRMED

[VERIFIED: src/lib/execution/queue.ts — full file read]

```typescript
// src/lib/execution/queue.ts pattern:
let _queue: Queue<ExecutionJobData> | null = null

export function getExecutionQueue(): Queue<ExecutionJobData> {
  if (!_queue) {
    _queue = new Queue<ExecutionJobData>("workflow-executions", {
      connection: parseRedisConnection(),
      defaultJobOptions: {
        removeOnComplete: { count: 100 },
        removeOnFail: { count: 50 },
      },
    })
    _queue.on("error", (err) => {
      console.error("[queue] BullMQ queue error:", err instanceof Error ? err.message : err)
    })
  }
  return _queue
}
```

**The `kb-ingest` queue definition should live at `src/lib/queue/kb-ingest.ts`** (or `src/lib/knowledge-base/queue.ts` — either works; former matches a cleaner `src/lib/queue/` sub-module layout). The queue.ts file uses a `parseRedisConnection()` helper that is a **copy** of `getRedisConnectionConfig()` but without the Phase 25.1 Layer 2 reconnect hardening (`enableOfflineQueue`, `retryStrategy`, `maxRetriesPerRequest: null`). The worker's version is newer. The new queue file should use `getRedisConnectionConfig()` from a shared location OR repeat the parse logic — currently there is no shared export of `getRedisConnectionConfig` between `queue.ts` and `execution.worker.ts`. The simplest approach: new `src/lib/queue/kb-ingest.ts` copies `parseRedisConnection()` from `queue.ts` as-is (consistent with existing pattern; Phase 25.1 hardening is only needed in the long-lived worker process, not the serverless queue producer).

**`defaultJobOptions` for `kb-ingest`:**
```typescript
defaultJobOptions: {
  attempts: 3,
  backoff: { type: 'exponential', delay: 2000 },
  removeOnComplete: { count: 100 },
  removeOnFail: { count: 50 },
}
```

### Priority 4: `ingestDocument()` Signature + Error Behavior — CONFIRMED

[VERIFIED: src/lib/knowledge-base/ingest.ts — full file read]

**Exact return type:**
```typescript
export interface IngestResult {
  chunksAdded: number  // 0 for whitespace/empty doc, N for successful ingest
}
```
Return is `Promise<IngestResult>` — confirmed matches CONTEXT.md KB-Q-D18.

**Errors thrown (all propagate to BullMQ job handler):**

| Error | Class | Condition | Retry appropriate? |
|-------|-------|-----------|-------------------|
| `MissingCredentialError` | `src/lib/execution/errors.ts` — `.name === "MissingCredentialError"` | No NVIDIA key stored for `userId` | NO — terminal |
| `CredentialDecryptionError` | `src/lib/execution/errors.ts` — `.name === "CredentialDecryptionError"` | ENCRYPTION_KEY changed | NO — terminal |
| `DocumentExtractionError` | `src/lib/knowledge-base/extract/errors.ts` — `.name === "DocumentExtractionError"` | Corrupt file, unsupported mime | NO — terminal |
| `Error("Knowledge base not found or not owned by user")` | Generic Error | IDOR guard fails (wrong kbId/userId) | NO — terminal |
| NIM 429 exhaustion `Error("NIM API error 429...")` | Generic Error | Embed retry budget exhausted | YES — transient |
| NIM non-2xx | Generic Error | Transient NIM failure | YES — transient |
| Drizzle/Postgres error | Generic Error | DB connectivity, constraint violation | YES — transient |

**DB transaction behavior:** Steps 1-4 (extract, chunk, embed) run OUTSIDE the Drizzle transaction. The transaction opens at step 5 with: (a) IDOR ownership check, (b) `INSERT INTO knowledge_chunks`, (c) `UPDATE knowledge_bases` with additive SQL counters. If any step throws, Drizzle auto-rolls back.

### Priority 5: Idempotency — CRITICAL FINDING

[VERIFIED: src/lib/knowledge-base/ingest.ts — lines 66-85]

`ingestDocument()` is **NOT idempotent**. It performs:
- A blind `tx.insert(knowledgeChunks).values(...)` — no `ON CONFLICT` clause
- `chunkCount: sql\`${knowledgeBases.chunkCount} + ${chunks.length}\`` — purely additive
- `documentCount: sql\`${knowledgeBases.documentCount} + 1\`` — purely additive

If BullMQ retries a job (attempt 2 after attempt 1 partially succeeded), and attempt 1's transaction committed before throwing a non-DB error, attempt 2 will double-insert all chunks and double-increment counters.

**In practice:** The transaction is atomic. If the tx commits, `ingestDocument()` returns `{chunksAdded: N}` successfully. The only retry-causing scenario is when the tx DOES NOT commit — a Postgres error, a timeout on the DB connection, or a process crash mid-attempt. In those cases the tx auto-rolls back and retrying is safe.

However, there is a subtle failure window: if the transaction DOES commit but the `ingestDocument()` call never returns to the handler (e.g., process crash after tx commit but before the handler updates `kb_documents`). In that case:
- BullMQ retries the job
- `ingestDocument()` calls `embed()` (fine, same result)
- Opens tx → IDOR check passes → inserts DUPLICATE chunks → increments counters AGAIN

**Recommendation (see Plan breakdown):** The worker handler should delete existing `knowledge_chunks` WHERE `(knowledgeBaseId = kbId AND metadata->>'source' = sourceRef)` BEFORE calling `ingestDocument()` on retry attempts (i.e., `job.attemptsMade > 0`). This is a one-line Drizzle delete before the `ingestDocument()` call. Do NOT modify `ingestDocument()` itself.

Alternatively: use `job.attemptsMade` in the handler — only run the pre-delete cleanup on retries. On attempt 0 it's a no-op.

### Priority 6: Buffer Serialization over BullMQ — CONFIRMED

[VERIFIED: CONTEXT.md KB-Q-D11 + BullMQ 5.74.1 behavior]

BullMQ serializes job data as JSON via `JSON.stringify`. Node.js `Buffer` objects serialize as `{"type":"Buffer","data":[...bytes]}` (base64 is NOT the default — it serializes as a byte array). For a 4MB file, this is `4 * 1024 * 1024 = 4,194,304` bytes rendered as `[n, n, n, ...]` JSON — far larger than base64.

**Correct approach (locked in KB-Q-D11):** The producer must call `buffer.toString('base64')` before passing to `queue.add()`, and the worker handler must call `Buffer.from(data.buffer, 'base64')` before calling `ingestDocument()`. Base64 overhead: 4MB × 1.33 ≈ 5.3MB as a string.

**BullMQ job size limit:** BullMQ stores jobs in Redis HASH fields. The Redis `maxmemory-policy` and per-command limits apply. Upstash free tier has a 1MB max request size by default. **This is a production concern:** 5.3MB base64 payload will fail on Upstash free tier. Confirm with user: Upstash plan limits. For local dev this is fine (Redis 7 has no per-value size limit by default). The 4MB cap enforced at the upload layer (Phase 27) mitigates this at API entry — but Phase 26 itself does not enforce this cap. Document as a known dependency on Phase 27.

**Upstash free tier limit check:** Upstash free tier max message size is 1MB [ASSUMED — unverified in this session; the CONTEXT.md locks inline base64 so the planner accepts this risk]. The plan should include a note that this path requires Upstash paid tier OR blob-transport if the 4MB limit is hit in production.

### Priority 7: Redis pub/sub Publisher Client — CONFIRMED

[VERIFIED: src/workers/execution.worker.ts — L247-275]

The existing worker creates a `pubClient = createRedisClient()` **per run** — it is NOT a module-level persistent publisher. Each job gets its own ioredis client, which is connected and then disconnected in the `finally` block.

For the `kb-ingest` worker handler, the same pattern is appropriate: create a `pubClient` at the start of each job, use it to publish `processing/indexed/failed` events, and disconnect in `finally`. This is consistent with the existing codebase and avoids shared-state issues.

**The `heartbeatClient` (module-level) MUST NOT be used for pub/sub publishing in the kb-ingest handler** — it is the heartbeat-only dedicated client.

### Priority 8: Terminal Error Classification — CONFIRMED

[VERIFIED: node_modules/bullmq/dist/cjs/classes/errors/unrecoverable-error.js]

BullMQ 5.74.1 exports `UnrecoverableError` from the main `bullmq` package:

```typescript
import { Worker, UnrecoverableError, type Job } from "bullmq"
```

When thrown inside the Worker handler, `UnrecoverableError` causes BullMQ to immediately move the job to `failed` state without exhausting remaining retry attempts. This is the correct mechanism for terminal errors.

**Terminal error classification in the handler:**
```typescript
// Inside kb-ingest handler:
try {
  // ... 
  await ingestDocument(params)
} catch (err) {
  const isTerminal =
    err instanceof MissingCredentialError ||
    err instanceof CredentialDecryptionError ||
    err instanceof DocumentExtractionError ||
    (err instanceof Error && err.message.includes("not found or not owned by user"))
  
  if (isTerminal) {
    throw new UnrecoverableError(toHumanMessage(err))  // skips all retries
  }
  throw err  // BullMQ retries up to attempts: 3
}
```

This ensures `MissingCredentialError`, `DocumentExtractionError`, and IDOR errors never waste retry budget.

### Priority 9: Integration Test Strategy — CONFIRMED

[VERIFIED: vitest.config.ts, src/__tests__/workers/execution.worker.redis-budget.test.ts, docker-compose.yml]

**Existing test infrastructure:**
- Vitest 3.2.4, `include: ["src/__tests__/**/*.test.ts"]`
- `server-only` aliased to a shim (`src/__tests__/_shims/server-only.ts`) so Vitest can import server-only modules
- Phase 25 KB tests: all mock `db.transaction` — no live Postgres required
- Phase 25.1 Redis budget test: spins up Docker Redis on port 6380 (detects Docker availability, skips if absent)
- `docker-compose.yml`: defines `pgvector/pgvector:pg16` on 5432, `redis:7-alpine` on 6379

**Recommendation for Phase 26 integration tests:**

Use the **hybrid approach** — real Redis (trivial, Docker or local 6379), mocked Postgres (via vi.fn stubs matching the existing `ingest.test.ts` pattern). Reasoning:
1. Phase 25 already established the mock-tx pattern; the Phase 26 test can reuse it to verify handler → `ingestDocument` flow without a live DB.
2. Real Redis is needed to prove BullMQ job lifecycle: enqueue → Worker picks up → handler fires → `worker.on('failed', ...)` fires after 3 attempts.
3. Testcontainers adds significant complexity and CI dependency; Docker-detect-and-skip (same as Phase 25.1's Redis budget test) is a clean precedent.

**Test file location:** `src/__tests__/workers/kb-ingest.worker.test.ts`

**Key test cases:**
1. Happy path: `enqueueIngest()` → Worker picks up job → `ingestDocument()` mock called → `kb_documents.status` transitions to `indexed` → Redis event published to `kb:<kbId>:progress`.
2. Terminal error path: Handler throws `MissingCredentialError` → `UnrecoverableError` raised → job goes to `failed` state in 1 attempt (no retries) → `worker.on('failed', ...)` fires → `kb_documents.status='failed'` with human-readable message.
3. Transient error + retry: Handler throws generic Error twice, succeeds on attempt 3 → `kb_documents.status='indexed'` after 3 total attempts.
4. FK cascade: Deleting `knowledge_bases` row cascades to `kb_documents` (pure SQL test, no BullMQ needed).

### Priority 10: Schema-Push Gate — CONFIRMED

[VERIFIED: package.json scripts + scripts/migrate.ts + drizzle.config.ts]

This codebase uses **migration files** (not `drizzle-kit push`). The pattern is:
1. Run `pnpm db:generate` (= `drizzle-kit generate`) to generate the SQL migration file from the schema diff.
2. Commit the migration file.
3. Apply via `pnpm db:migrate` (= `tsx scripts/migrate.ts`, which runs `drizzle/postgres-js/migrator` against `DATABASE_URL`).

Previous phases (25-01) applied migrations to Neon prod with a `[BLOCKING]` human gate. Phase 26 follows the same pattern.

**Migration command sequence:**
```bash
pnpm db:generate           # generates drizzle/migrations/0009_kb_documents.sql
pnpm db:migrate            # applies to local dev DB
# [BLOCKING] human apply to Neon prod
```

There is no `pnpm db:push` script — Phase 23-02 used `npx drizzle-kit push` as a dev shortcut, but the project convention is `db:generate` + `db:migrate` via `scripts/migrate.ts`.

---

## Architecture Patterns

### Recommended Project Structure

New files:
```
src/lib/queue/
└── kb-ingest.ts           # getIngestQueue() — mirrors src/lib/execution/queue.ts

src/lib/knowledge-base/
└── (no new files — ingest.ts already exists from Phase 25)
```

Modified files:
```
src/lib/db/schema.ts       # add kbDocuments pgTable
src/workers/execution.worker.ts  # add second Worker instance + shutdown update
drizzle/migrations/
├── 0009_kb_documents.sql  # new migration
└── meta/                  # _journal.json + 0009_snapshot.json updated by drizzle-kit
```

### Pattern 1: Queue Definition (mirror of getExecutionQueue)

```typescript
// src/lib/queue/kb-ingest.ts
// Source: src/lib/execution/queue.ts (existing pattern)
import { Queue } from "bullmq"
import type { KBIngestJobData } from "@/types/kb-ingest"

let _ingestQueue: Queue<KBIngestJobData> | null = null

export function getIngestQueue(): Queue<KBIngestJobData> {
  if (!_ingestQueue) {
    _ingestQueue = new Queue<KBIngestJobData>("kb-ingest", {
      connection: parseRedisConnection(),  // copy from queue.ts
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
```

### Pattern 2: Second Worker in execution.worker.ts

```typescript
// Append after the existing `worker` declaration (L232-912)
// Source: existing worker instantiation pattern
import { UnrecoverableError } from "bullmq"
import { ingestDocument } from "@/lib/knowledge-base/ingest"
import { kbDocuments } from "@/lib/db/schema"
// ...

const kbIngestWorker = new Worker<KBIngestJobData>(
  "kb-ingest",
  async (job: Job<KBIngestJobData>) => {
    // handler body — see KB-Q-D13
  },
  {
    connection: getRedisConnectionConfig(),  // reuse existing function
    concurrency: 3,                          // ingests are more memory-intensive
    stalledInterval: 300000,
    maxStalledCount: 1,
    drainDelay: 60,
    lockDuration: 120000,
    removeOnComplete: { count: 100 },
    removeOnFail: { count: 50 },
  }
)

kbIngestWorker.on("error", (err) => {
  console.error("[kb-worker] BullMQ worker error:", err instanceof Error ? err.message : err)
})
kbIngestWorker.on("failed", async (job, err) => {
  // Terminal failure — update kb_documents.status='failed'
  if (job?.data?.documentId) {
    await db.update(kbDocuments)
      .set({ status: "failed", errorMessage: err.message })
      .where(eq(kbDocuments.id, job.data.documentId))
  }
  // Publish failed event to Redis
  // ...
  console.error(`[kb-worker] Job ${job?.id ?? "<unknown>"} failed:`, err instanceof Error ? err.message : err)
})
```

### Pattern 3: Shutdown Extension

```typescript
// Extend existing shutdown() to close both workers
async function shutdown(signal: string): Promise<void> {
  console.log(`[worker] Received ${signal} — shutting down gracefully`)
  if (keepaliveTimer) clearInterval(keepaliveTimer)
  clearInterval(heartbeatTimer)
  await new Promise<void>((resolve) => httpServer.close(() => resolve()))
  await heartbeatClient.disconnect()
  await worker.close()
  await kbIngestWorker.close()  // add this line
  process.exit(0)
}
```

### Pattern 4: Drizzle Schema (kbDocuments)

```typescript
// src/lib/db/schema.ts — append after knowledgeChunks table
// Source: knowledgeBases pattern (verified from schema.ts)
export const kbDocuments = pgTable(
  "kb_documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kbId: uuid("kb_id")
      .notNull()
      .references(() => knowledgeBases.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    sourceRef: text("source_ref").notNull(),
    sourceType: text("source_type").notNull(),
    status: text("status").notNull().default("queued"),  // CHECK enforced in SQL migration
    chunkCount: integer("chunk_count"),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    indexedAt: timestamp("indexed_at"),
  },
  (table) => ({
    kbIdStatusIdx: index("kb_documents_kb_id_status_idx").on(table.kbId, table.status),
    userIdCreatedAtIdx: index("kb_documents_user_id_created_at_idx").on(table.userId, table.createdAt),
  })
)
```

Note: Drizzle does not natively generate SQL `CHECK` constraints from `text()` definitions. The `0009_kb_documents.sql` migration must manually add:
```sql
ALTER TABLE kb_documents ADD CONSTRAINT kb_documents_status_check
  CHECK (status IN ('queued', 'processing', 'indexed', 'failed'));
```
Drizzle's `check()` helper can be used in the table definition, OR add it manually in the generated migration file after `drizzle-kit generate`.

### Anti-Patterns to Avoid

- **Sharing `heartbeatClient` for kb-ingest pub/sub**: It is a dedicated heartbeat-only client. Use `createRedisClient()` per job.
- **Passing ioredis instance to BullMQ Worker `connection`**: BullMQ bundles its own ioredis version — passing an ioredis instance causes type conflicts. Always pass the config object from `getRedisConnectionConfig()`. This is documented in the existing worker (L51-56 comment).
- **Using `QueueEvents` for the failed handler**: The existing pattern uses `Worker.on('failed', ...)` directly; `QueueEvents` was removed in Phase 25.1 (Layer 4). Do not reintroduce it.
- **Calling `ingestDocument()` without idempotency guard on retry**: See Priority 5. Add chunk cleanup before `ingestDocument()` when `job.attemptsMade > 0`.
- **Forgetting to add `kbIngestWorker.close()` to shutdown()**: The process will hang on SIGTERM if only `worker.close()` is called.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Job retry with backoff | Custom retry loop | BullMQ `attempts` + `backoff` options | BullMQ handles Redis state, backoff timing, attempt counting; hand-rolling loses jobs on crash |
| Terminal-error-no-retry | `if (attempts >= 3) return` | `UnrecoverableError` from bullmq | BullMQ immediately moves to failed state; no need to inspect attempt count |
| Dead-letter queue | Custom failure queue | `Worker.on('failed', ...)` + DB update | Phase locked no DLQ; DB row + Redis event is the audit trail |
| Base64 Buffer encoding | Custom binary serializer | `buffer.toString('base64')` / `Buffer.from(str, 'base64')` | Node built-in; no dependencies |
| Status transitions | State machine class | Direct DB UPDATE calls | State is simple linear (queued→processing→indexed|failed); Drizzle UPDATE is sufficient |

---

## Idempotency Risk — Open Question for Planner

This is the highest-risk finding in Phase 26.

**The problem:** `ingestDocument()` is not idempotent. A job that crashes AFTER the Drizzle transaction commits but BEFORE the handler updates `kb_documents` to `indexed` will be retried by BullMQ. The retry will call `ingestDocument()` again, inserting duplicate chunks and incrementing counters again.

**Recommended mitigation (plan must include this):**

In the worker handler, before calling `ingestDocument()`, check `job.attemptsMade` and if > 0, delete existing `knowledge_chunks` for `(knowledgeBaseId = kbId, metadata->>'source' = sourceRef)`:

```typescript
if (job.attemptsMade > 0) {
  // Clean up partial state from previous attempt before retrying
  await db.delete(knowledgeChunks)
    .where(
      and(
        eq(knowledgeChunks.knowledgeBaseId, kbId),
        sql`${knowledgeChunks.metadata}->>'source' = ${sourceRef}`
      )
    )
  // Also decrement counters if previous attempt's tx committed
  // (this requires reading current chunkCount — complex; alternative: accept
  // chunkCount/documentCount may be inflated by 1 crash-recovery cycle,
  // and reconcile via a Phase 27 audit endpoint)
}
```

**Simpler alternative:** Use `status='processing'` as an idempotency gate. If `kb_documents.status` is already `'indexed'` when the handler starts, skip the call entirely and return successfully. This covers the case where the tx committed but the `worker.on('failed', ...)` path mis-fired. However, this still leaves the double-insert window.

**Planner decision required:** Which mitigation to use. The research recommends the pre-delete cleanup on `job.attemptsMade > 0` because it's the only approach that guarantees no duplicate chunks in the DB.

---

## Plan Breakdown

### Plan 26-01: Schema Migration + Drizzle Schema Entry (BLOCKING)

**Scope:** Create `0009_kb_documents.sql`, add `kbDocuments` pgTable to `schema.ts`, apply to local dev DB.

**Tasks:**
1. Add `kbDocuments` to `src/lib/db/schema.ts` (Drizzle table definition with indexes).
2. Run `pnpm db:generate` to produce `drizzle/migrations/0009_kb_documents.sql`.
3. Review generated SQL — manually add `CHECK (status IN ('queued','processing','indexed','failed'))` constraint if Drizzle did not include it.
4. **[BLOCKING]** Apply migration to local dev DB: `pnpm db:migrate`.
5. **[BLOCKING — HUMAN GATE]** Apply migration to Neon prod: human runs `tsx scripts/migrate.ts` with `DATABASE_URL` pointing at Neon prod.
6. Verify with `\d kb_documents` — check FK constraints, CHECK constraint, indexes.

**Deliverables:** `src/lib/db/schema.ts` (+kbDocuments), `drizzle/migrations/0009_kb_documents.sql`, `drizzle/migrations/meta/_journal.json` updated, `drizzle/migrations/meta/0009_snapshot.json`.

### Plan 26-02: Queue Definition + Producer `enqueueIngest()`

**Scope:** Create `src/lib/queue/kb-ingest.ts` with `getIngestQueue()` + `enqueueIngest()` producer function. Depends on Plan 26-01 (needs `kbDocuments` schema).

**Tasks:**
1. Create `src/lib/queue/kb-ingest.ts` with `getIngestQueue()` (lazy singleton pattern mirroring `getExecutionQueue()`).
2. Define `KBIngestJobData` type in `src/types/kb-ingest.ts`: `{ documentId: string; kbId: string; userId: string; sourceRef: string; sourceType: string; buffer: string; mimeType: string }` (buffer is base64 string).
3. Implement `enqueueIngest(params)`:
   - INSERT `kb_documents` row with `status='queued'`
   - `getIngestQueue().add('ingest', { documentId, kbId, userId, sourceRef, sourceType, buffer: params.buffer.toString('base64'), mimeType })`
   - Return `{ jobId, documentId }`
4. Publish `{ type: 'queued', documentId, sourceRef }` to `kb:<kbId>:progress` (requires a Redis publisher — either inline in enqueueIngest or lazily created).
5. Unit test `enqueueIngest()` — mock DB insert and queue.add; assert both called, correct IDs returned.

**Note on the `queued` Redis event:** The CONTEXT.md specifies the `queued` event shape. Since `enqueueIngest()` runs in the Next.js API layer (no long-lived Redis subscriber), publishing from here requires a short-lived ioredis client. The alternative: publish the `queued` event from the worker handler at job start (before the status update to `processing`). The latter is simpler and removes ioredis from the API layer producer. **Planner decision required:** where to publish the `queued` event.

### Plan 26-03: Worker Handler + Retry/Terminal-Failure Wiring + Redis pub/sub

**Scope:** Add `kbIngestWorker` to `src/workers/execution.worker.ts`. Depends on Plans 26-01 and 26-02.

**Tasks:**
1. Import `UnrecoverableError`, `kbDocuments` schema, `ingestDocument`, `MissingCredentialError`, `CredentialDecryptionError`, `DocumentExtractionError`, `getRedisConnectionConfig`, `createRedisClient`.
2. Implement the `kb-ingest` handler (per KB-Q-D13):
   - Decode base64 buffer
   - If `job.attemptsMade > 0`, delete existing chunks for `(kbId, sourceRef)` (idempotency guard)
   - UPDATE `kb_documents SET status='processing'`
   - Publish `{ type: 'processing', documentId }` to `kb:<kbId>:progress`
   - Call `ingestDocument()`
   - On success: UPDATE `status='indexed', chunk_count, indexed_at` + publish `indexed` event
   - On terminal error: throw `UnrecoverableError(humanMessage)` — triggers `kbIngestWorker.on('failed', ...)` immediately
   - On transient error: rethrow — BullMQ retries
3. Register `kbIngestWorker.on('error', ...)` and `kbIngestWorker.on('failed', ...)` (the `failed` handler does the DB update to `status='failed'` + publishes the `failed` Redis event).
4. Add `await kbIngestWorker.close()` to `shutdown()`.
5. Integration test against Docker Redis: enqueue → worker picks up → verify DB state transitions + Redis events.

**Concurrency note:** Use `concurrency: 3` for `kbIngestWorker` (lower than `workflow-executions`'s 5) because `ingestDocument()` is more memory-intensive (pdf-parse, mammoth, NIM call with large payload).

### Plan 26-04: Integration Test + UAT

**Scope:** Write integration test + localhost UAT. Depends on Plans 26-01 through 26-03.

**Tasks:**
1. Write `src/__tests__/workers/kb-ingest.worker.test.ts`:
   - Requires Docker Redis on port 6380 (same pattern as `execution.worker.redis-budget.test.ts`)
   - Mock Drizzle DB operations (vi.fn pattern from `ingest.test.ts`)
   - Spin up a `Worker` instance pointing at the test queue
   - Test: happy path, terminal error (UnrecoverableError in 1 attempt), transient retry (3 attempts to succeed), `worker.on('failed', ...)` fires on terminal fail
2. UAT checklist:
   - `curl` or script: call `enqueueIngest()` with a real fixture PDF
   - Worker picks up job (verify console log)
   - `kb_documents.status` transitions to `processing` then `indexed`
   - Redis `SUBSCRIBE kb:<kbId>:progress` receives `processing` + `indexed` events
   - Deliberate bad mimeType → `status='failed'` with human-readable `errorMessage` in 1 attempt (no retries)
   - Delete `knowledge_bases` row → `kb_documents` rows cascade-deleted

---

## Validation Architecture

This phase requires Nyquist validation. BullMQ's retry behavior is probabilistic — correct retry count and backoff can only be proven by exercising the actual BullMQ state machine, not by mocking it.

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Vitest 3.2.4 |
| Config file | `vitest.config.ts` (root) |
| Quick run | `pnpm test src/__tests__/workers/kb-ingest.worker.test.ts --run` |
| Full suite | `pnpm test --run` |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| KB-QUEUE-01 | Two Worker instances share HTTP health server; both process jobs | integration | `pnpm test src/__tests__/workers/kb-ingest.worker.test.ts --run` | No — Wave 0 |
| KB-QUEUE-02 | `enqueueIngest()` inserts row + enqueues job; worker transitions status | integration | same | No — Wave 0 |
| KB-QUEUE-03 | Migration creates `kb_documents` with correct columns + FK | manual (DB inspect) | manual: `\d kb_documents` on target DB | N/A |
| KB-QUEUE-04 | Progress events published to Redis channel at each transition | integration | same (subscribe to channel in test) | No — Wave 0 |
| KB-QUEUE-05 | Terminal error: 1 attempt, `status=failed`, human-readable message; transient error: ≤3 attempts, backoff between retries | integration | same + timing assertion | No — Wave 0 |

### Async Behaviors Needing Validation

| Behavior | Why Hard | Test Approach |
|----------|----------|---------------|
| Retry count stops at 3 | BullMQ internal counter — must be proven by real queue state, not mock | Inject job that throws `attemptsMade < 3` times, assert 3 total handler calls |
| `UnrecoverableError` skips retries | BullMQ behavior — not verifiable without running the Worker | Inject `MissingCredentialError` → wrap as `UnrecoverableError` → assert `worker.on('failed', ...)` fires after 1 attempt |
| Backoff timing (2s/4s) | Exponential backoff is a BullMQ scheduler concern | Test at reduced delay (set `backoff.delay: 100ms` in test) to avoid 90s wait |
| Redis event ordering | `processing` must arrive before `indexed` | Subscribe to channel, assert event sequence |
| Status transitions are DB-durable | Not just in-memory | Mock DB and assert UPDATE calls in order: processing → indexed/failed |
| Idempotency cleanup on retry | Pre-delete on attempt > 0 | Craft a job where attempt 0 throws after tx commits (simulate by mocking); assert DELETE called on attempt 1 |

### Sampling Rate

- **Per task commit:** `pnpm test src/__tests__/workers/kb-ingest.worker.test.ts --run`
- **Per wave merge:** `pnpm test --run` (full suite — 31 KB tests + new worker tests)
- **Phase gate:** Full suite green before `/gsd:verify-work 26`

### Wave 0 Gaps

- [ ] `src/__tests__/workers/kb-ingest.worker.test.ts` — covers KB-QUEUE-01..05
- [ ] `src/types/kb-ingest.ts` — shared type used by queue + worker + tests
- [ ] Docker-detect helper already exists in `execution.worker.redis-budget.test.ts` — can be copied

---

## Open Questions / Risks for the Planner

| # | Question | Risk if Ignored | Recommendation |
|---|---------|-----------------|----------------|
| 1 | **Idempotency on retry** — `ingestDocument()` does blind INSERT; retry doubles chunks + counters | Duplicate chunks in vector search results, inflated `documentCount`/`chunkCount` | Add pre-delete cleanup in handler when `job.attemptsMade > 0` (Plan 26-03) |
| 2 | **Upstash 1MB max message size** — base64 of 4MB file = 5.3MB job payload | BullMQ job enqueue will fail silently or throw on Upstash free tier | Document in Plan 26-02 as a known prod dependency on Upstash paid tier; add a guard at enqueue time (`if (buffer.length > 750000) throw new Error("File too large for queue")`). Exact Upstash limit is [ASSUMED] — verify against user's Upstash plan. |
| 3 | **Where to publish the `queued` Redis event** — `enqueueIngest()` runs in Next.js serverless; publishing from there requires an ioredis client in the API layer | If published from API: adds ioredis dependency to serverless invocation. If published from worker: slight delay (job must be picked up first) | Recommend: publish `queued` event from the worker handler at job start (before `processing` update), not from `enqueueIngest()`. This keeps ioredis out of the Next.js function. |
| 4 | **`kbIngestWorker` concurrency** — `ingestDocument()` loads pdf-parse/mammoth + makes NIM calls; memory-intensive | High concurrency on Render free tier (512MB RAM) may OOM | Use `concurrency: 3` for kb-ingest Worker (vs 5 for workflow-executions) |
| 5 | **Drizzle CHECK constraint** — `drizzle-kit generate` may not emit a CHECK constraint for `text().default("queued")` | Without CHECK, invalid status values can be written | Manually add `CHECK (status IN (...))` to the generated SQL file before committing |
| 6 | **`server-only` guard on ingest.ts** — Phase 25-05 SUMMARY says `import "server-only"` is present (self-check line 197) | If true, `ingest.ts` cannot be imported in the worker (which runs outside Next.js) | Phase 25.1 quick task `260421-j4v` explicitly removed server-only imports from the BullMQ worker import chain. The worker uses vitest's `server-only` shim. Verify `ingest.ts` file HEAD state before Plan 26-03 starts. |
| 7 | **ROADMAP success criterion KB-QUEUE-03 still says `0008_kb_documents.sql`** | Executor may use wrong filename | CONTEXT.md KB-Q-D7 already corrects this. Migration is `0009_kb_documents.sql`. Document in PLAN.md explicitly. |

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Docker | Integration test (Redis on 6380) | Likely (dev machine) | Unknown | Test skips if Docker absent — same as Phase 25.1 redis-budget test |
| Redis (local or Docker) | Worker integration test | ✓ (Docker in compose) | 7-alpine (compose) | Test skips |
| Neon Postgres (prod) | Plan 26-01 BLOCKING migration apply | ✓ (human gate) | Neon pg16 + pgvector | N/A |
| BullMQ | Queue + Worker | ✓ | 5.74.1 [VERIFIED] | N/A |
| ioredis | Redis pub/sub clients | ✓ | 5.10.0 [VERIFIED: package.json] | N/A |
| drizzle-orm | Schema + migrations | ✓ | 0.45.1 [VERIFIED: package.json] | N/A |

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Upstash free tier has a ~1MB max message size limit | Priority 6 | If limit is higher, base64 5.3MB payload works on free tier — risk disappears. If lower, even smaller files fail. Verify against Upstash account/docs before shipping. |

All other claims in this research were verified against live codebase files or installed packages.

---

## Sources

### Primary (HIGH confidence)
- `src/workers/execution.worker.ts` — full file read; Worker instantiation, shutdown, Redis patterns
- `src/lib/execution/queue.ts` — full file read; Queue definition pattern
- `src/lib/knowledge-base/ingest.ts` — full file read; `ingestDocument()` signature, error behavior, idempotency characteristics
- `src/lib/db/schema.ts` — full file read; `knowledgeBases` and `knowledgeChunks` Drizzle patterns
- `src/lib/knowledge-base/extract/errors.ts` — `DocumentExtractionError` class
- `src/lib/execution/errors.ts` — `MissingCredentialError`, `CredentialDecryptionError` classes
- `node_modules/bullmq/dist/cjs/classes/errors/unrecoverable-error.js` — `UnrecoverableError` availability confirmed
- `drizzle/migrations/_journal.json` — last idx = 8 (`0008_sloppy_morg`), next = `0009`
- `vitest.config.ts` — test framework, include pattern, server-only shim
- `docker-compose.yml` — Redis + Postgres services available locally
- `.planning/phases/25-embedding-ingestion-engine-alignment/25-05-SUMMARY.md` — `ingestDocument()` final contract, composition, test cases
- `package.json` scripts — `db:generate`, `db:migrate` (no `db:push`)

### Secondary (MEDIUM confidence)
- `src/__tests__/workers/execution.worker.redis-budget.test.ts` — Docker-detect-and-skip test pattern for integration tests

---

## Metadata

**Confidence breakdown:**
- Migration number: HIGH — verified via `ls` + `_journal.json`
- Worker patterns: HIGH — verified against full execution.worker.ts read
- Queue patterns: HIGH — verified against full queue.ts read
- `ingestDocument()` behavior: HIGH — verified against source + Phase 25 summary
- Idempotency risk: HIGH — verified by absence of ON CONFLICT in ingest.ts
- `UnrecoverableError` availability: HIGH — verified from installed package
- Integration test strategy: HIGH — verified against existing test infrastructure
- Upstash message size limit: LOW (A1 — single assumed claim, unverified in session)

**Research date:** 2026-04-24
**Valid until:** 2026-05-24 (stable stack; BullMQ version is pinned)
