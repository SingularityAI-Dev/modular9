import {
  pgTable,
  text,
  timestamp,
  uuid,
  jsonb,
  index,
  primaryKey,
  integer,
  unique,
  boolean,
  customType,
} from "drizzle-orm/pg-core"

// pgvector column type — stores float[] as vector(1024)
const vector = customType<{ data: number[]; driverData: string }>({
  dataType() {
    return "vector(1024)"
  },
  toDriver(value: number[]): string {
    return `[${value.join(",")}]`
  },
  fromDriver(value: unknown): number[] {
    // value comes as "[0.1,0.2,...]" from postgres
    const str = String(value)
    const inner = str.replace(/^\[/, "").replace(/\]$/, "")
    return inner ? inner.split(",").map(Number) : []
  },
})

// ---------------------------------------------------------------------------
// Auth.js v5 required tables (DrizzleAdapter schema)
// Column names must match exactly what @auth/drizzle-adapter expects
// ---------------------------------------------------------------------------

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name"),
  email: text("email").notNull().unique(),
  emailVerified: timestamp("email_verified", { mode: "date" }),
  password: text("password"), // null for OAuth-only users
  image: text("image"),
  // SETT-03. No column default since 0016: a pinned default rots (the previous
  // one, nemotron-super-49b-v1, was EOL on NIM by 2026-08-26). NULL means
  // "resolve from the tenant's live catalog" (see resolveNodeModel).
  defaultModel: text("default_model"),
  jurisdiction: text("jurisdiction"), // User's operating jurisdiction (ISO 3166-1 alpha-2 or free text)
  plan: text("plan").notNull().default("beta"), // Plan id; resolved through lib/billing/plans.ts, never compared inline
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
})

export const accounts = pgTable(
  "accounts",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("provider_account_id").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.provider, table.providerAccountId] }),
  })
)

export const sessions = pgTable("sessions", {
  sessionToken: text("session_token").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { mode: "date" }).notNull(),
})

export const verificationTokens = pgTable(
  "verification_tokens",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { mode: "date" }).notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.identifier, table.token] }),
  })
)

// ---------------------------------------------------------------------------
// Application tables
// ---------------------------------------------------------------------------

// FNDN-03, FNDN-04: Encrypted BYOK credentials (AES-256-GCM at rest)
// One key per provider per user enforced via unique constraint
export const encryptedCredentials = pgTable(
  "encrypted_credentials",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(), // "openai" | "anthropic"
    encryptedKey: text("encrypted_key").notNull(), // AES-256-GCM iv:tag:ciphertext (hex)
    maskedKey: text("masked_key").notNull(), // "****...abc1" — safe for browser display
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    userProviderIdx: index("user_provider_idx").on(table.userId, table.provider),
    userProviderUnique: unique("user_provider_unique").on(
      table.userId,
      table.provider
    ),
  })
)

// FNDN-06: Workflows table (canvas content added in Phase 2)
// Phase 3 adds tokenCeiling and timeoutMinutes for execution limits
export const workflows = pgTable(
  "workflows",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    canvas: jsonb("canvas"), // Serialized canvas state
    tokenCeiling: integer("token_ceiling").default(100000), // EXEC-04: per-workflow max token limit
    timeoutMinutes: integer("timeout_minutes").default(15), // EXEC-04: per-workflow timeout in minutes
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    // GET /api/workflows lists by userId
    userIdIdx: index("workflows_user_id_idx").on(table.userId),
  })
)

// FNDN-06, EXEC-01: Execution history table
// Phase 3 adds source, tokenCeiling, tokenUsed, nodeLogs, errorMessage columns
export const executionHistory = pgTable(
  "execution_history",
  {
  id: uuid("id").primaryKey().defaultRandom(),
  workflowId: uuid("workflow_id")
    .notNull()
    .references(() => workflows.id, { onDelete: "cascade" }),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("pending"), // pending|running|complete|error|cancelled
  source: text("source").notNull().default("manual"), // EXEC-01: 'manual' | 'chat' | 'cron' | 'webhook'
  tokenCeiling: integer("token_ceiling"), // EXEC-04: max tokens allowed for this run
  tokenUsed: integer("token_used").default(0), // EXEC-04: running total updated at completion
  nodeLogs: jsonb("node_logs"), // MNTR-03: array of per-node results { nodeId, status, input, output, tokens, durationMs }
  errorMessage: text("error_message"), // MNTR-05: human-readable error if failed (from error normalizer)
  failureReason: text("failure_reason"), // OPS-02: reaper writes 'stale'; null for healthy runs
  failedNodeId: text("failed_node_id"), // CONN-02: connector node that caused the failure; null for healthy runs or non-connector errors
  startedAt: timestamp("started_at"),
  completedAt: timestamp("completed_at"),
  logs: jsonb("logs"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  // Phase 31 (WFS-01): Workflow-level summary columns — nullable, no backfill
  summary: text("summary"),
  summaryGeneratedAt: timestamp("summary_generated_at"),
  summaryTokens: integer("summary_tokens"),
  },
  (table) => ({
    // Reaper scans by (status, started_at) to find stale runs
    statusStartedAtIdx: index("execution_history_status_started_at_idx").on(
      table.status,
      table.startedAt
    ),
  })
)

// Knowledge Base tables — pgvector RAG for document retrieval
export const knowledgeBases = pgTable("knowledge_bases", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  workflowId: uuid("workflow_id").references(() => workflows.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  description: text("description").default(""),
  chunkCount: integer("chunk_count").default(0).notNull(),
  documentCount: integer("document_count").default(0).notNull(),
  lastIngestedAt: timestamp("last_ingested_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
})

export const knowledgeChunks = pgTable(
  "knowledge_chunks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    knowledgeBaseId: uuid("knowledge_base_id")
      .notNull()
      .references(() => knowledgeBases.id, { onDelete: "cascade" }),
    documentId: uuid("document_id")
      .references(() => kbDocuments.id, { onDelete: "cascade" }),
    content: text("content").notNull(),
    embedding: vector("embedding").notNull(),
    metadata: jsonb("metadata").$type<{ source?: string; page?: number; chunkIndex?: number }>(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => ({
    kbIdIdx: index("knowledge_chunks_kb_id_idx").on(table.knowledgeBaseId),
    documentIdIdx: index("knowledge_chunks_document_id_idx").on(table.documentId),
  })
)

// KB-QUEUE-03: kb_documents — per-document ingest status tracking
// status CHECK constraint added manually in 0009_kb_documents.sql migration
// (drizzle-kit does not reliably emit CHECK for text().default() fields)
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
    status: text("status").notNull().default("queued"),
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

// TRIG-01..04: Workflow triggers table (cron, webhook, chat triggers)
export const workflowTriggers = pgTable("workflow_triggers", {
  id: uuid("id").primaryKey().defaultRandom(),
  workflowId: uuid("workflow_id")
    .notNull()
    .references(() => workflows.id, { onDelete: "cascade" }),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  type: text("type").notNull(), // 'cron' | 'webhook' | 'chat'
  config: jsonb("config").notNull(), // { pattern?: string, webhookSecret?: string, webhookUrl?: string }
  enabled: boolean("enabled").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
})

// API Keys — hashed Bearer tokens for headless API access (Phase 21)
// M9-AUTH-01..04: SHA-256 hashed, scoped to userId, IDOR-protected, one-time plaintext return.
export const apiKeys = pgTable(
  "api_keys",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    hashedKey: text("hashed_key").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    lastUsedAt: timestamp("last_used_at"),
  },
  (table) => ({
    hashedKeyIdx: index("api_keys_hashed_key_idx").on(table.hashedKey),
  })
)
