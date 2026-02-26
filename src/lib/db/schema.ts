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
} from "drizzle-orm/pg-core"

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
  defaultModel: text("default_model").default("gpt-4o-mini"), // SETT-03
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

// FNDN-06: Workflows table (stub — canvas content added in Phase 2)
export const workflows = pgTable("workflows", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description"),
  canvas: jsonb("canvas"), // Serialized canvas state — null until Phase 2
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
})

// FNDN-06: Execution history table (stub — populated in Phase 3)
export const executionHistory = pgTable("execution_history", {
  id: uuid("id").primaryKey().defaultRandom(),
  workflowId: uuid("workflow_id")
    .notNull()
    .references(() => workflows.id, { onDelete: "cascade" }),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("pending"), // pending|running|complete|error
  startedAt: timestamp("started_at"),
  completedAt: timestamp("completed_at"),
  logs: jsonb("logs"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
})
