# Phase 1: Foundation - Research

**Researched:** 2026-02-25
**Domain:** Authentication, encrypted credential storage, data layer, Docker Compose dev environment, SaaS shell UI
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Authentication**
- Providers: Email/password + Google OAuth + GitHub OAuth
- Email verification: Required — user must verify email before accessing the platform
- Error messaging: Generic messages only — "Email or password is incorrect" (never reveal which field is wrong)
- Auth screens: Branded — Vulpin Modular wordmark/logo, dark-themed background, sets the visual tone from the very first interaction

**BYOK Settings Panel**
- Key display after save: Masked with last 4 characters visible (e.g., `sk-...abc1`) — confirms saved, identifies which key, never exposes it
- Key validation: "Test connection" button per provider — makes a minimal API call to confirm the key works before the user relies on it in a workflow
- Settings access: Gear icon in the top-right corner of the platform shell
- Settings layout: Full settings page (route: `/settings`) — not a modal or drawer; provides room for 6+ providers

**Post-Login / First-Run Experience**
- Landing route: `/canvas` or `/workspace` — user lands directly on the main working area, not a dashboard
- First visit: Empty canvas with a subtle "Start by adding your first node" hint — gets straight to the product
- BYOK nudge: Soft — non-intrusive banner prompts "Add API keys in Settings to run workflows" if no keys are configured; user can explore freely before setting up
- Onboarding: Claude's discretion — minimal, unobtrusive approach (e.g., a few first-visit tooltips that disappear after interaction)

**Platform Shell & Navigation**
- Structure: Left sidebar + top bar — standard SaaS layout
  - Left sidebar: Plugin library, Workflows, Settings links (placeholder sections; content fills in Phase 2)
  - Top bar: Logo/wordmark (left), user avatar + gear icon (right); workflow controls come in Phase 2
- Phase 1 sidebar: Placeholder structure — sidebar shell with labelled sections already in place, content fills in Phase 2
- Theme: Dark by default — dark background, light text; developer aesthetic consistent with the tool's target audience and visual identity
- Top bar Phase 1: Minimal — logo left, user avatar + settings gear right; no workflow controls yet

### Claude's Discretion

- Exact onboarding tooltip copy and animation style
- Precise spacing, typography scale, and component radius values
- Loading skeleton / spinner design
- Error state handling on OAuth failures
- Exact colour palette beyond "dark" — Claude picks specific hex values consistent with a modern SaaS aesthetic

### Deferred Ideas (OUT OF SCOPE)

- Light mode / theme toggle — Phase 1 ships dark only; no toggle needed until users ask
- Profile page (display name, avatar, billing) — settings is API keys only in Phase 1
- Team/org accounts, invite links — individual accounts only for MVP

</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| FNDN-01 | User can create an account with email and password | Auth.js v5 Credentials provider + bcrypt password hashing + Drizzle users table |
| FNDN-02 | User session persists across browser refresh | Auth.js v5 JWT strategy (stateless, survives browser close/reopen); or database sessions with Drizzle adapter |
| FNDN-03 | User can securely store BYOK API keys (AES-256-GCM encrypted at rest) | Node.js built-in `crypto` module; AES-256-GCM with per-key random IV; master key from env |
| FNDN-04 | User can configure API keys for OpenAI and Anthropic providers | Settings page `/settings`; server action saves encrypted key; masked display on load |
| FNDN-05 | Platform runs via Docker Compose in development (Postgres + Redis + App) | Docker Compose with `depends_on: condition: service_healthy`; healthchecks on Postgres/Redis |
| FNDN-06 | Database schema supports users, workflows, encrypted credentials, and execution history | Drizzle ORM schema with pgTable; 4 tables: users, workflows, encrypted_credentials, execution_history |
| SETT-01 | User can access a global settings panel from the platform shell | Gear icon top-right → `/settings` route; accessible from shell layout |
| SETT-02 | User can add, edit, and remove BYOK API keys per provider | Server actions: createCredential, updateCredential, deleteCredential; masked read endpoint |
| SETT-03 | User can set a default LLM model for new nodes | User preferences row in users table; settings UI for model selection; Phase 1 can store preference even if canvas is Phase 2 |

</phase_requirements>

---

## Summary

Phase 1 establishes the full technical foundation of Vulpin Modular: authentication, encrypted secret storage, database schema, and a working dev environment — all before any canvas or AI functionality. The technology choices are well-validated in the 2025/2026 Next.js ecosystem: Next.js 15 App Router as the full-stack framework, Auth.js v5 (beta but production-grade) for auth, Drizzle ORM with PostgreSQL for the data layer, and the Node.js built-in `crypto` module for AES-256-GCM encryption.

The single highest-risk area is email verification with credentials + OAuth. Auth.js v5 handles OAuth verification natively, but credentials-based email verification requires custom implementation on top — a verification token flow using a separate email provider (Resend recommended). The second highest-risk area is the Docker Compose setup: automatic migrations on first start require careful service ordering and an entrypoint migration script to avoid race conditions between the app and Postgres.

The UI layer (shadcn/ui + Tailwind CSS v4 + next-themes) has excellent 2025 guides, works seamlessly with Next.js 15 App Router, and ships dark-only cleanly without the complexity of a theme toggle. The Vercel/Linear-inspired dark aesthetic is achievable out of the box with OKLCH color tokens in Tailwind v4.

**Primary recommendation:** Use Next.js 15 + Auth.js v5 + Drizzle ORM (postgres.js driver) + shadcn/ui + Tailwind CSS v4. Implement AES-256-GCM encryption with Node.js `crypto` (no external package needed). Use Docker Compose with a separate migration service step. Deploy dark-only using next-themes with `defaultTheme="dark"` and no toggle.

---

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| next | 15.x | Full-stack React framework, App Router, Server Actions | Project decision; standard for full-stack React in 2025/2026 |
| next-auth (Auth.js) | v5 beta (`next-auth@beta`) | Authentication: email/password + Google + GitHub | Official Auth.js for Next.js; supports all three providers in one config |
| @auth/drizzle-adapter | latest | Connects Auth.js session/account storage to Drizzle/Postgres | Required for database sessions and OAuth account linking |
| drizzle-orm | 0.38+ | Type-safe ORM; schema-first, SQL-transparent | Fastest-growing ORM in the ecosystem; excellent TypeScript support; lighter than Prisma |
| drizzle-kit | 0.29+ | Migration generation and management CLI | Pairs with drizzle-orm; generates SQL migrations from schema diff |
| postgres | 3.x | PostgreSQL driver (postgres.js — fastest JS PG client) | Recommended in Drizzle docs; no native binary deps; excellent for Docker |
| bcrypt | 5.x | Password hashing | Official Next.js docs recommendation; industry standard |
| next-themes | 0.4+ | Dark/light mode provider | shadcn/ui's recommended companion; handles SSR hydration correctly |
| shadcn/ui | latest CLI | Component library built on Radix UI + Tailwind | Vercel/Linear aesthetic out-of-the-box; fully owned, not a package |
| tailwindcss | 4.x | Utility CSS | Required by shadcn/ui; v4 works without tailwind.config.ts |
| zod | 3.x | Schema validation for server actions and form inputs | Required by shadcn/ui form patterns; standard in Next.js ecosystem |
| resend | latest | Transactional email for email verification tokens | Auth.js v5 official email provider; simple API; free tier |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| @hookform/resolvers | 3.x | Zod resolvers for react-hook-form | Form validation on client side with shadcn Form component |
| react-hook-form | 7.x | Form state management | Comes with shadcn/ui form components |
| lucide-react | latest | Icon set | Used by shadcn/ui; consistent with Vercel/Linear aesthetic |
| dotenv | 16.x | .env loading in migration scripts and Docker entrypoint | Only needed for CLI migration scripts outside Next.js |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Auth.js v5 | Better Auth | Better Auth is GA (not beta), has better docs for credentials, but smaller ecosystem; Auth.js is the long-term standard |
| Auth.js v5 | Clerk | Clerk is hosted SaaS; conflicts with BYOK self-host philosophy; adds vendor dependency |
| Drizzle ORM | Prisma | Prisma generates a binary client; harder in Docker; Drizzle is lighter with sql-transparent queries |
| postgres.js driver | node-postgres (pg) | Both work; postgres.js is faster and has no native binary; node-postgres is more familiar — either is fine |
| Node.js `crypto` | `tweetnacl`, `libsodium` | Node.js crypto is built-in (AES-256-GCM), requires no extra package, audited; sufficient for BYOK at rest |
| bcrypt | bcryptjs | bcryptjs is pure JS (slower, simpler); bcrypt is C++ binding (faster, but sometimes install issues in Docker); both are secure |
| Resend | Nodemailer | Nodemailer requires SMTP config; Resend is HTTP-based, simpler in serverless/Docker; Nodemailer works too |

**Installation:**
```bash
# Core
npm install next-auth@beta @auth/drizzle-adapter
npm install drizzle-orm postgres
npm install -D drizzle-kit
npm install bcrypt
npm install -D @types/bcrypt
npm install next-themes
npm install zod react-hook-form @hookform/resolvers
npm install resend

# shadcn/ui (CLI-based, not npm install)
npx shadcn@latest init
# Then add components as needed:
npx shadcn@latest add button input form card avatar badge
```

---

## Architecture Patterns

### Recommended Project Structure

```
src/
├── app/                        # Next.js App Router
│   ├── (auth)/                 # Route group: public auth pages
│   │   ├── login/page.tsx
│   │   ├── register/page.tsx
│   │   └── verify-email/page.tsx
│   ├── (platform)/             # Route group: authenticated platform
│   │   ├── layout.tsx          # Shell layout (sidebar + topbar)
│   │   ├── canvas/page.tsx     # Post-login landing
│   │   └── settings/page.tsx   # BYOK settings
│   ├── api/
│   │   └── auth/[...nextauth]/ # Auth.js route handler
│   ├── layout.tsx              # Root layout (ThemeProvider, SessionProvider)
│   └── globals.css             # Tailwind v4 + OKLCH tokens
├── components/
│   ├── ui/                     # shadcn/ui generated components
│   ├── auth/                   # Auth-specific components (LoginForm, RegisterForm)
│   ├── shell/                  # Platform shell (Sidebar, TopBar, UserMenu)
│   └── settings/               # Settings page components (ApiKeyRow, TestConnectionButton)
├── lib/
│   ├── auth.ts                 # Auth.js config (providers, adapter, callbacks)
│   ├── db/
│   │   ├── index.ts            # Drizzle db instance
│   │   └── schema.ts           # All table definitions
│   ├── crypto.ts               # AES-256-GCM encrypt/decrypt utilities
│   └── email.ts                # Resend client + email templates
├── actions/                    # Server Actions (co-located with domain)
│   ├── auth.ts                 # register, verifyEmail actions
│   └── credentials.ts          # saveApiKey, deleteApiKey, testConnection actions
├── middleware.ts               # Auth.js middleware (route protection)
└── types/
    └── index.ts                # Shared TypeScript types
drizzle/
└── migrations/                 # Generated SQL migration files
drizzle.config.ts               # Drizzle Kit config
docker-compose.yml              # Postgres + Redis + App
Dockerfile                      # Multi-stage: deps → builder → runner
```

### Pattern 1: Auth.js v5 Configuration (auth.ts)

**What:** Single root-level auth.ts exports auth, handlers, signIn, signOut — consumed everywhere.
**When to use:** Standard for all Auth.js v5 projects.

```typescript
// src/lib/auth.ts
// Source: https://authjs.dev/getting-started/migrating-to-v5
import NextAuth from "next-auth"
import Credentials from "next-auth/providers/credentials"
import Google from "next-auth/providers/google"
import GitHub from "next-auth/providers/github"
import { DrizzleAdapter } from "@auth/drizzle-adapter"
import { db } from "@/lib/db"
import bcrypt from "bcrypt"
import { z } from "zod"

export const { auth, handlers, signIn, signOut } = NextAuth({
  adapter: DrizzleAdapter(db),
  session: { strategy: "jwt" },  // JWT for stateless, edge-compatible sessions
  pages: {
    signIn: "/login",
    error: "/login",             // Generic error page — no leakage
  },
  providers: [
    Google,
    GitHub,
    Credentials({
      async authorize(credentials) {
        const parsed = z.object({
          email: z.string().email(),
          password: z.string().min(8),
        }).safeParse(credentials)
        if (!parsed.success) return null

        const user = await getUserByEmail(parsed.data.email)
        if (!user || !user.password) return null
        if (!user.emailVerified) return null  // Block unverified accounts

        const match = await bcrypt.compare(parsed.data.password, user.password)
        return match ? user : null
      },
    }),
  ],
})
```

**Critical:** bcrypt must NOT be imported in middleware.ts (it uses Node.js APIs unavailable in Edge runtime). Keep auth.ts separate from middleware config.

### Pattern 2: Auth.js v5 Middleware (middleware.ts)

**What:** Protects authenticated routes. Must use a separate auth config WITHOUT bcrypt.
**When to use:** Route protection.

```typescript
// middleware.ts
// Source: https://authjs.dev/reference/nextjs
import { auth } from "@/lib/auth"

export default auth((req) => {
  const isLoggedIn = !!req.auth
  const isAuthRoute = req.nextUrl.pathname.startsWith("/login") ||
    req.nextUrl.pathname.startsWith("/register")
  const isPlatformRoute = req.nextUrl.pathname.startsWith("/canvas") ||
    req.nextUrl.pathname.startsWith("/settings")

  if (isPlatformRoute && !isLoggedIn) {
    return Response.redirect(new URL("/login", req.nextUrl))
  }
  if (isAuthRoute && isLoggedIn) {
    return Response.redirect(new URL("/canvas", req.nextUrl))
  }
})

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
}
```

**CVE-2025-29927 mitigation:** Middleware alone is NOT sufficient for auth. Server Actions and Route Handlers must ALSO call `await auth()` and validate the session before performing any sensitive operations. Never rely solely on middleware.

### Pattern 3: AES-256-GCM Encryption for BYOK Keys

**What:** Encrypt API keys before storing in DB; decrypt server-side only; never return plaintext to browser.
**When to use:** FNDN-03 — all BYOK credential storage.

```typescript
// src/lib/crypto.ts
// Source: Node.js crypto docs — https://nodejs.org/api/crypto.html
import { createCipheriv, createDecipheriv, randomBytes } from "crypto"

const ALGORITHM = "aes-256-gcm"
const KEY_LENGTH = 32  // 256 bits
const IV_LENGTH = 12   // 96 bits — standard for GCM
const TAG_LENGTH = 16  // 128-bit auth tag

function getMasterKey(): Buffer {
  const key = process.env.ENCRYPTION_KEY
  if (!key) throw new Error("ENCRYPTION_KEY env var is not set")
  const buf = Buffer.from(key, "hex")
  if (buf.length !== KEY_LENGTH) throw new Error("ENCRYPTION_KEY must be 32 bytes (64 hex chars)")
  return buf
}

export function encryptApiKey(plaintext: string): string {
  const iv = randomBytes(IV_LENGTH)
  const key = getMasterKey()
  const cipher = createCipheriv(ALGORITHM, key, iv)

  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()])
  const tag = cipher.getAuthTag()

  // Format: iv:tag:ciphertext (all hex)
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`
}

export function decryptApiKey(stored: string): string {
  const [ivHex, tagHex, encHex] = stored.split(":")
  if (!ivHex || !tagHex || !encHex) throw new Error("Invalid encrypted format")

  const key = getMasterKey()
  const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(ivHex, "hex"))
  decipher.setAuthTag(Buffer.from(tagHex, "hex"))

  return decipher.update(Buffer.from(encHex, "hex")).toString("utf8") + decipher.final("utf8")
}

export function maskApiKey(plaintext: string): string {
  // Returns format like: sk-...abc1 (last 4 chars visible)
  if (plaintext.length <= 4) return "****"
  return `****...${plaintext.slice(-4)}`
}
```

**Key management:** `ENCRYPTION_KEY` is a 64-char hex string (32 bytes) stored ONLY in environment variables. Generate with: `openssl rand -hex 32`. Never commit to git, never log.

### Pattern 4: Drizzle ORM Schema

**What:** Type-safe schema definition covering all 4 required tables.
**When to use:** FNDN-06 — covers users, workflows, encrypted credentials, execution history.

```typescript
// src/lib/db/schema.ts
// Source: https://orm.drizzle.team/docs/sql-schema-declaration
import {
  pgTable, text, timestamp, boolean, uuid, jsonb, index
} from "drizzle-orm/pg-core"

// Auth.js v5 required tables (DrizzleAdapter schema)
export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name"),
  email: text("email").notNull().unique(),
  emailVerified: timestamp("email_verified", { mode: "date" }),
  password: text("password"),  // null for OAuth-only users
  image: text("image"),
  defaultModel: text("default_model").default("gpt-4o-mini"),  // SETT-03
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
})

export const accounts = pgTable("accounts", {
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  type: text("type").notNull(),
  provider: text("provider").notNull(),
  providerAccountId: text("provider_account_id").notNull(),
  refresh_token: text("refresh_token"),
  access_token: text("access_token"),
  expires_at: text("expires_at"),
  token_type: text("token_type"),
  scope: text("scope"),
  id_token: text("id_token"),
  session_state: text("session_state"),
})

export const sessions = pgTable("sessions", {
  sessionToken: text("session_token").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { mode: "date" }).notNull(),
})

export const verificationTokens = pgTable("verification_tokens", {
  identifier: text("identifier").notNull(),
  token: text("token").notNull(),
  expires: timestamp("expires", { mode: "date" }).notNull(),
})

// FNDN-03, FNDN-04: Encrypted BYOK credentials
export const encryptedCredentials = pgTable("encrypted_credentials", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  provider: text("provider").notNull(),  // "openai" | "anthropic"
  encryptedKey: text("encrypted_key").notNull(),  // AES-256-GCM format
  maskedKey: text("masked_key").notNull(),  // "sk-...abc1" — safe for display
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => ({
  userProviderIdx: index("user_provider_idx").on(table.userId, table.provider),
}))

// FNDN-06: Workflows table (schema stub — content in Phase 2)
export const workflows = pgTable("workflows", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description"),
  canvas: jsonb("canvas"),  // Serialized canvas state — populated in Phase 2
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
})

// FNDN-06: Execution history table (schema stub — content in Phase 3)
export const executionHistory = pgTable("execution_history", {
  id: uuid("id").primaryKey().defaultRandom(),
  workflowId: uuid("workflow_id").notNull().references(() => workflows.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("pending"),  // pending|running|complete|error
  startedAt: timestamp("started_at"),
  completedAt: timestamp("completed_at"),
  logs: jsonb("logs"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
})
```

### Pattern 5: Docker Compose (dev environment)

**What:** Starts Postgres, Redis, and the app. Runs migrations automatically on first start.
**When to use:** FNDN-05.

```yaml
# docker-compose.yml
services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: vulpin
      POSTGRES_PASSWORD: vulpin_dev
      POSTGRES_DB: vulpin_modular
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD", "pg_isready", "-U", "vulpin"]
      interval: 5s
      timeout: 5s
      retries: 5
      start_period: 10s

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 3s
      retries: 3

  migrate:
    build: .
    command: npm run db:migrate
    environment:
      DATABASE_URL: postgresql://vulpin:vulpin_dev@postgres:5432/vulpin_modular
    depends_on:
      postgres:
        condition: service_healthy

  app:
    build:
      context: .
      target: development   # Multi-stage Dockerfile target
    ports:
      - "3000:3000"
    environment:
      DATABASE_URL: postgresql://vulpin:vulpin_dev@postgres:5432/vulpin_modular
      REDIS_URL: redis://redis:6379
    env_file:
      - .env.local          # AUTH_SECRET, ENCRYPTION_KEY, OAuth credentials
    volumes:
      - .:/app
      - /app/node_modules
      - /app/.next
    depends_on:
      migrate:
        condition: service_completed_successfully

volumes:
  postgres_data:
```

### Pattern 6: Masked API Key Display (SETT-02)

**What:** Server returns masked key for display; never returns plaintext to browser after save.
**When to use:** Settings page — listing saved keys.

```typescript
// actions/credentials.ts
"use server"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { encryptedCredentials } from "@/lib/db/schema"
import { encryptApiKey, decryptApiKey, maskApiKey } from "@/lib/crypto"
import { eq, and } from "drizzle-orm"

export async function saveApiKey(provider: string, rawKey: string) {
  const session = await auth()
  if (!session?.user?.id) throw new Error("Unauthorized")

  const encrypted = encryptApiKey(rawKey)
  const masked = maskApiKey(rawKey)

  await db.insert(encryptedCredentials)
    .values({ userId: session.user.id, provider, encryptedKey: encrypted, maskedKey: masked })
    .onConflictDoUpdate({
      target: [encryptedCredentials.userId, encryptedCredentials.provider],
      set: { encryptedKey: encrypted, maskedKey: masked, updatedAt: new Date() },
    })
}

export async function getApiKeys() {
  const session = await auth()
  if (!session?.user?.id) return []

  const keys = await db.select({
    id: encryptedCredentials.id,
    provider: encryptedCredentials.provider,
    maskedKey: encryptedCredentials.maskedKey,  // NEVER return encryptedKey
    updatedAt: encryptedCredentials.updatedAt,
  }).from(encryptedCredentials).where(eq(encryptedCredentials.userId, session.user.id))

  return keys
}

export async function deleteApiKey(provider: string) {
  const session = await auth()
  if (!session?.user?.id) throw new Error("Unauthorized")

  await db.delete(encryptedCredentials)
    .where(and(
      eq(encryptedCredentials.userId, session.user.id),
      eq(encryptedCredentials.provider, provider),
    ))
}
```

### Pattern 7: Dark-Only UI with Tailwind v4 + shadcn/ui

**What:** Force dark theme on initial load; no toggle.
**When to use:** Phase 1 ships dark-only.

```typescript
// app/layout.tsx
import { ThemeProvider } from "@/components/theme-provider"

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          forcedTheme="dark"      // Locks to dark — no toggle possible
          disableTransitionOnChange
        >
          {children}
        </ThemeProvider>
      </body>
    </html>
  )
}
```

```css
/* app/globals.css — Tailwind v4 dark theme OKLCH tokens */
/* Source: https://ui.shadcn.com/docs/tailwind-v4 */
@import "tailwindcss";

@layer base {
  :root {
    --background: oklch(0.145 0 0);        /* Near-black: ~#141414 */
    --foreground: oklch(0.985 0 0);        /* Near-white */
    --card: oklch(0.175 0 0);              /* Slightly lighter card bg */
    --card-foreground: oklch(0.985 0 0);
    --primary: oklch(0.965 0 0);
    --primary-foreground: oklch(0.145 0 0);
    --muted: oklch(0.269 0 0);
    --muted-foreground: oklch(0.6 0 0);
    --border: oklch(0.269 0 0);
    --ring: oklch(0.6 0 0);
    --accent: oklch(0.18 0.05 250);        /* Subtle blue-grey accent */
    --accent-foreground: oklch(0.985 0 0);
    --destructive: oklch(0.65 0.2 25);     /* Error red */
    --radius: 0.375rem;                    /* Tight radius — Vercel/Linear feel */
  }
}
```

### Anti-Patterns to Avoid

- **Middleware-only auth protection:** CVE-2025-29927 demonstrated that relying solely on Next.js middleware for auth allows complete bypass. Always validate session in Server Components and Server Actions too.
- **Returning encrypted or plaintext keys to the browser:** `getApiKeys()` must only return `maskedKey`, never `encryptedKey` or the decrypted value.
- **Storing ENCRYPTION_KEY in the database or .env committed to git:** Must be an env-only secret. Generate fresh per deployment.
- **Reusing IVs in AES-256-GCM:** Each encryption call must generate a fresh `randomBytes(12)` IV. IV reuse with the same key is a critical cryptographic failure.
- **Importing bcrypt in middleware.ts:** bcrypt uses Node.js native APIs not available in the Edge runtime. Auth.js v5 provides a separate `authConfig` for middleware that avoids this.
- **Running migrations inside the app container on startup:** Race conditions are common. Use a separate `migrate` service in Docker Compose that completes before the app container starts.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| OAuth flow (Google, GitHub) | Custom OAuth state/PKCE/callback | Auth.js v5 providers | State tampering, CSRF, token validation — immense surface area |
| Session management | Custom JWT signing/verification | Auth.js v5 JWT strategy | Key rotation, replay attacks, expiry handled automatically |
| CSRF protection | Custom token generation | Auth.js v5 built-in | Incorrect implementations are common and subtle |
| Email magic links / verification tokens | Custom time-limited token system | Auth.js v5 email provider (Resend) | Token expiry, one-time-use enforcement, replay prevention |
| Password hashing | Custom hash function | bcrypt with salt rounds ≥12 | bcrypt is intentionally slow (cost factor); custom is always worse |
| Database schema migration | SQL files hand-applied | Drizzle Kit (`drizzle-kit generate` + `migrate`) | Idempotent, version-controlled, automated in Docker Compose |
| UI components (buttons, inputs, forms) | Custom React components | shadcn/ui components | Accessibility (Radix UI), keyboard nav, ARIA — not trivial to get right |

**Key insight:** In auth, every shortcut creates a security vulnerability. Auth.js has spent years hardening OAuth flows, CSRF protection, and session security. The encryption module is the one area where hand-rolling is correct — but using Node.js built-in `crypto` rather than npm packages.

---

## Common Pitfalls

### Pitfall 1: bcrypt in Edge Runtime / Middleware

**What goes wrong:** Importing bcrypt (or anything that uses Node.js native bindings) in middleware.ts causes a runtime error in the Next.js Edge runtime.
**Why it happens:** Next.js middleware runs in the Edge runtime by default, which is a restricted subset of Node.js APIs.
**How to avoid:** Create a separate `authConfig` object (without Credentials provider) used only in middleware. Keep the full auth config in `src/lib/auth.ts`. Auth.js v5 docs explicitly call this out.
**Warning signs:** Build error "bcrypt is not defined in edge runtime" or similar.

### Pitfall 2: CVE-2025-29927 Middleware Bypass

**What goes wrong:** If middleware is the ONLY auth check, attackers can add `x-middleware-subrequest` header to bypass all middleware logic entirely and access protected routes/data.
**Why it happens:** Next.js ≤15.2.2 trusted this internal header from external requests.
**How to avoid:** Use Next.js 15.2.3+ (patched). Additionally: always call `await auth()` in Server Actions and Server Components before accessing user data. Never rely on middleware alone.
**Warning signs:** Using Next.js versions below 15.2.3.

### Pitfall 3: Auth.js v5 Credentials + Email Verification Gap

**What goes wrong:** Auth.js's Credentials provider does NOT automatically handle email verification flows. Users can sign in without verifying their email unless explicitly checked.
**Why it happens:** Auth.js manages OAuth account creation differently from credentials; for credentials, emailVerified is never set automatically.
**How to avoid:** In the `authorize` callback, check `if (!user.emailVerified) return null`. Implement a custom verification flow: on register, generate a token, email it via Resend, store in `verificationTokens` table, and mark `emailVerified` when clicked.
**Warning signs:** Users reaching the platform with `emailVerified: null` in the database.

### Pitfall 4: IV Reuse in AES-256-GCM

**What goes wrong:** If the same IV is used twice with the same key, the confidentiality of GCM is completely broken — an attacker can XOR two ciphertexts to recover plaintext.
**Why it happens:** Developers use a static or counter-based IV for convenience.
**How to avoid:** Always generate IV with `randomBytes(12)` per encryption call. Store the IV with the ciphertext (as shown in the crypto pattern above). This is safe because the IV is not secret — only the key must be secret.
**Warning signs:** Any code that uses a constant IV or derives IV from user data.

### Pitfall 5: Docker Compose Race Condition (Migrations)

**What goes wrong:** App container starts before Postgres is ready, or migrations haven't finished, causing connection errors or "table not found" errors.
**Why it happens:** `depends_on` with `condition: service_healthy` only checks Postgres is accepting connections, not that migrations have run.
**How to avoid:** Use a separate `migrate` service that runs `drizzle-kit migrate` (or a programmatic migrate script) and completes before the app starts. Set `condition: service_completed_successfully` on the migrate service dependency in the app service.
**Warning signs:** App crashes on first `docker compose up` with "relation does not exist" errors.

### Pitfall 6: Leaking Encrypted Keys to the Browser

**What goes wrong:** A `select *` or poorly scoped query returns `encryptedKey` to the client. Even though it's encrypted, leaking it is a security violation.
**Why it happens:** Convenience — selecting all columns from a table.
**How to avoid:** Every select query on `encryptedCredentials` must explicitly list only `id, provider, maskedKey, updatedAt`. Never return `encryptedKey`. The decrypted value is only read server-side when making an LLM API call (Phase 3).
**Warning signs:** Any client component that receives an `encryptedKey` field.

### Pitfall 7: Tailwind v4 Dark Mode Configuration Change

**What goes wrong:** Code written for Tailwind v3 uses `darkMode: 'class'` in `tailwind.config.js`. Tailwind v4 has no config file — this breaks silently.
**Why it happens:** Tailwind v4 changed the configuration model completely.
**How to avoid:** In Tailwind v4, enable dark mode in `globals.css` by defining a `@custom-variant`. Using `next-themes` with `attribute="class"` and `forcedTheme="dark"` works with shadcn/ui's default `dark:` variant if you add `@custom-variant dark (&.dark, .dark *)` in your CSS.
**Warning signs:** `dark:` Tailwind classes not applying in v4 without the custom variant.

---

## Code Examples

Verified patterns from official sources:

### Email Verification Token (Register Flow)

```typescript
// actions/auth.ts — registration with email verification
// Pattern: create user (emailVerified: null) → generate token → send email
"use server"
import { db } from "@/lib/db"
import { users, verificationTokens } from "@/lib/db/schema"
import { randomBytes } from "crypto"
import bcrypt from "bcrypt"
import { Resend } from "resend"

const resend = new Resend(process.env.RESEND_API_KEY)

export async function registerUser(email: string, password: string) {
  const hashedPassword = await bcrypt.hash(password, 12)

  const [user] = await db.insert(users)
    .values({ email, password: hashedPassword })
    .returning({ id: users.id })

  // Generate 24-hour verification token
  const token = randomBytes(32).toString("hex")
  const expires = new Date(Date.now() + 24 * 60 * 60 * 1000)

  await db.insert(verificationTokens).values({
    identifier: email,
    token,
    expires,
  })

  await resend.emails.send({
    from: "noreply@vulpin.app",
    to: email,
    subject: "Verify your Vulpin Modular account",
    html: `<a href="${process.env.NEXTAUTH_URL}/verify-email?token=${token}">Verify email</a>`,
  })
}
```

### Drizzle Kit Config

```typescript
// drizzle.config.ts
// Source: https://orm.drizzle.team/docs/get-started-postgresql
import { defineConfig } from "drizzle-kit"

export default defineConfig({
  schema: "./src/lib/db/schema.ts",
  out: "./drizzle/migrations",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
})
```

### Migration Script (for Docker entrypoint)

```typescript
// scripts/migrate.ts — run via "npm run db:migrate"
import { drizzle } from "drizzle-orm/postgres-js"
import { migrate } from "drizzle-orm/postgres-js/migrator"
import postgres from "postgres"

const sql = postgres(process.env.DATABASE_URL!, { max: 1 })
const db = drizzle(sql)

await migrate(db, { migrationsFolder: "./drizzle/migrations" })
await sql.end()
console.log("Migrations complete")
```

```json
// package.json scripts
{
  "scripts": {
    "db:migrate": "tsx scripts/migrate.ts",
    "db:generate": "drizzle-kit generate",
    "db:studio": "drizzle-kit studio"
  }
}
```

### Programmatic Drizzle DB Instance

```typescript
// src/lib/db/index.ts
// Source: https://orm.drizzle.team/docs/get-started-postgresql
import { drizzle } from "drizzle-orm/postgres-js"
import postgres from "postgres"
import * as schema from "./schema"

const client = postgres(process.env.DATABASE_URL!)
export const db = drizzle(client, { schema })
```

### Generate ENCRYPTION_KEY (shell)

```bash
# Run once per environment — store in .env.local and deployment secrets
openssl rand -hex 32
# Output example: a3f1c2d4e5b6a7f8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `getServerSession()` in every Server Component | Single `auth()` from root `auth.ts` | Auth.js v5 (2024) | Eliminates scattered session calls; one import |
| `tailwind.config.js` with `darkMode: 'class'` | `@custom-variant dark` in `globals.css` | Tailwind v4 (2025) | No config file needed; CSS-first |
| `pages/api/auth/[...nextauth].ts` | `app/api/auth/[...nextauth]/route.ts` | Next.js App Router | Standard route handler pattern |
| Prisma for DB | Drizzle ORM | 2023–2025 shift | No binary, lighter, sql-transparent, faster in Docker |
| External auth (Clerk, Auth0) for credentials | Auth.js v5 self-hosted credentials | Ongoing | BYOK philosophy aligns with self-hosted auth |
| HSL color tokens | OKLCH color tokens | shadcn/ui + Tailwind v4 (2025) | Better perceptual uniformity; shadcn v4 now outputs OKLCH |

**Deprecated/outdated:**
- `withAuth` HOC from NextAuth v4: replaced by `auth()` middleware wrapper in v5
- `next-auth/jwt getToken()`: replaced by unified `auth()` call
- `prisma` for simple full-stack Next.js: Drizzle is the 2025 default for new projects
- `tailwind.config.js` `darkMode` option: removed in v4; use CSS `@custom-variant`

---

## Open Questions

1. **Auth.js v5 stable release timing**
   - What we know: v5 is `next-auth@beta` as of Feb 2026; version 5.0.0-beta.25+ is used in production by many projects
   - What's unclear: Exact stable release date; whether it will introduce breaking changes before GA
   - Recommendation: Pin to `next-auth@beta` and lock the exact beta version in package.json. The API is stable enough for production. Monitor the Auth.js GitHub for release notes.

2. **Email verification UX with mixed OAuth + credentials users**
   - What we know: OAuth users (Google/GitHub) have `emailVerified` set automatically by Auth.js. Credentials users do not.
   - What's unclear: The exact UX flow if a credentials user tries to log in before verifying — should they see a specific "check your email" page or a generic error?
   - Recommendation: Add a specific `/verify-email-pending` page shown after registration. In the Credentials `authorize` callback, return `null` (which shows the generic error page) or throw `CredentialsSignin` with a code that the login page can detect. The CONTEXT.md specifies generic error messages, so the register flow should handle the "check email" messaging, not the login page.

3. **SETT-03 default LLM model scope**
   - What we know: The requirement is "user can set a default LLM model for new nodes" — stored in Phase 1
   - What's unclear: The model options list is defined in Phase 3 (LLM gateway). In Phase 1, the settings UI can show the field, but what are the valid values?
   - Recommendation: In Phase 1, store `defaultModel` as a free-text field with a hardcoded dropdown of `["gpt-4o-mini", "gpt-4o", "claude-3-5-haiku-20241022", "claude-3-5-sonnet-20241022"]`. This list is updated in Phase 3 when the LLM gateway formalizes provider support.

---

## Sources

### Primary (HIGH confidence)
- `https://authjs.dev/getting-started/migrating-to-v5` — Auth.js v5 config structure, session strategies, migration from v4
- `https://authjs.dev/getting-started/providers/credentials` — Credentials provider authorize callback pattern
- `https://authjs.dev/getting-started/adapters/drizzle` — Drizzle adapter schema (users, accounts, sessions, verificationTokens tables)
- `https://orm.drizzle.team/docs/get-started-postgresql` — Drizzle ORM postgres.js driver setup, drizzle.config.ts
- `https://nextjs.org/learn/dashboard-app/adding-authentication` — Official Next.js auth tutorial; bcrypt usage; credentials provider pattern
- `https://ui.shadcn.com/docs/dark-mode/next` — shadcn/ui ThemeProvider setup, next-themes integration
- `https://ui.shadcn.com/docs/tailwind-v4` — Tailwind v4 + shadcn/ui compatibility, OKLCH tokens
- `https://nodejs.org/api/crypto.html` — AES-256-GCM via built-in crypto module
- `https://github.com/vercel/next.js/security/advisories/GHSA-f82v-jwr5-mffw` — CVE-2025-29927 advisory; middleware auth bypass

### Secondary (MEDIUM confidence)
- `https://nvd.nist.gov/vuln/detail/CVE-2025-29927` — CVE details; affected versions
- `https://authjs.dev/concepts/session-strategies` — JWT vs database session strategy comparison
- `https://reetesh.in/blog/authentication-using-auth.js-v5-and-drizzle-for-next.js-app-router` — Verified against Auth.js docs; Drizzle + Auth.js full integration example
- `https://softwaremill.com/modern-full-stack-application-architecture-using-next-js-15/` — Next.js 15 + Auth.js + Drizzle + Docker architecture overview
- `https://budivoogt.com/blog/drizzle-migrations` — Drizzle migration in production/Docker patterns

### Tertiary (LOW confidence)
- Multiple Medium/DEV articles on bcrypt vs bcryptjs — Consistent recommendation for bcrypt; mark for validation if Docker build issues arise
- Community guidance on `migrate` service pattern in Docker Compose — Consistent across multiple sources but no single authoritative doc

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all major libraries verified via official docs and Context7-equivalent sources
- Architecture patterns: HIGH — verified against official Next.js, Auth.js, Drizzle docs
- Encryption patterns: HIGH — Node.js built-in crypto, AES-256-GCM is well-documented; pattern is standard
- Docker Compose: MEDIUM — healthcheck and migration-service patterns verified across multiple sources; no single official Next.js + Drizzle + Docker guide
- Pitfalls: HIGH — CVE-2025-29927 is officially documented; other pitfalls are documented in official sources or strongly evidenced

**Research date:** 2026-02-25
**Valid until:** 2026-05-25 (90 days — Auth.js v5 beta may reach stable; Tailwind v4 API is stable)
