# Phase 5: Docker Self-Host Packaging and Deployment - Research

**Researched:** 2026-03-01
**Domain:** Docker Compose production packaging, Traefik reverse proxy, HTTPS/ACME, Next.js standalone builds, bootstrap scripting, pg_dump backup sidecars
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

#### First-run experience
- Bootstrap script auto-generates infrastructure secrets (DB password, encryption key, NextAuth secret) and writes a .env file
- User only provides their domain name — LLM API keys configured later through settings UI
- App shows a first-run setup page with service health checks (DB connected, Redis connected, worker running)
- Setup page is gated — app is locked until an admin account is created, no other routes accessible
- Prevents accidental open access on fresh deployments

#### Network & HTTPS
- Traefik reverse proxy with automatic Let's Encrypt ACME certificate provisioning
- User provides their domain name; Traefik handles TLS cert issuance and renewal automatically
- Dual compose files: `docker-compose.self-host.yml` for production (Traefik/TLS), existing `docker-compose.yml` for local dev
- Everything behind Traefik — only ports 80 and 443 exposed. App, Redis, Postgres on internal Docker network
- Health endpoint at `/api/health` returns service status (DB, Redis, worker). No external monitoring dashboard

#### SaaS/self-host parity
- Same auth providers available: Google, GitHub OAuth configurable via env vars. Falls back to email/password if OAuth not configured
- Optional SMTP configuration — if SMTP env vars set, email verification and password reset work. If not, those features disabled gracefully (no email verification required)
- No telemetry — but app checks for new versions on startup and shows a banner if outdated (version check only)
- UI-based workflow export/import: export button produces JSON file, import button accepts JSON. Works across SaaS and self-host deployments
- Same Docker image for both targets, only env configuration differs

#### Operational lifecycle
- Updates via `docker compose pull && docker compose up -d` — new versions published as Docker images. DB migrations run automatically on startup
- Separate worker container: same image, different entrypoint (`node worker.js`). Can scale independently from the web server
- Built-in cron backup sidecar container runs pg_dump on configurable schedule (daily default) to a mounted volume with configurable retention
- BullMQ worker as dedicated container ensures long-running workflow executions don't block the web server

### Claude's Discretion
- Horizontal scaling approach (single instance vs built-in replicas config) for initial release
- Exact bootstrap script implementation (shell script vs Node.js CLI)
- Traefik configuration details (labels vs file provider)
- Backup retention policy defaults
- Health endpoint response format

### Deferred Ideas (OUT OF SCOPE)

None — discussion stayed within phase scope
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| DEPL-01 | Platform deploys as hosted SaaS | Same Docker image built in CI, env vars differ — standalone output mode enables this |
| DEPL-02 | Platform deploys via Docker Compose for self-hosting (single `docker compose up`) | `docker-compose.self-host.yml` with Traefik + app + worker + postgres + redis + backup sidecar |
| DEPL-03 | Self-host generates random secrets on first run — refuses to start with defaults | Bootstrap shell script + entrypoint guard pattern; openssl rand for secret generation |
| DEPL-04 | Environment parity maintained between SaaS and self-host deployments | Same image, same env var names; only values differ; standalone output mode supports this |
</phase_requirements>

---

## Summary

Phase 5 is a purely infrastructure/DevOps phase. No new application features are built — existing application code is packaged for production deployment. The two primary deliverables are: (1) a production-ready `docker-compose.self-host.yml` that orchestrates the full stack behind Traefik with automatic HTTPS, and (2) a bootstrap script (`setup.sh`) that generates secrets and writes a `.env` file before first launch.

The existing Dockerfile uses a basic multi-stage build but does NOT use `output: "standalone"` mode. Switching to standalone is the single most impactful build change for Phase 5 — it reduces the production image size by ~60-75% and is the standard pattern for containerized Next.js. The current Dockerfile copies the entire source and node_modules into the runner stage, which is wrong for production.

The first-run setup page (gated route) is the most complex application-layer addition. It requires extending the existing middleware to detect "not-yet-initialized" state (no admin user exists), redirecting all routes to `/setup` until admin creation is complete, then unlocking normally. The `/api/health` endpoint, workflow export/import, and version check banner are smaller self-contained additions.

**Primary recommendation:** Upgrade the Dockerfile to standalone output first, then build `docker-compose.self-host.yml` around Traefik v3 with ACME TLS challenge, then add the application-layer features (setup page, health endpoint, export/import, version banner) as separate tasks.

---

## Standard Stack

### Core
| Component | Version | Purpose | Why Standard |
|-----------|---------|---------|--------------|
| Traefik | v3.3+ (latest) | Reverse proxy + automatic Let's Encrypt TLS | Native Docker label integration, zero-config ACME, widely used for self-host Docker stacks |
| prodrigestivill/postgres-backup-local | latest | pg_dump sidecar with cron schedule and retention | Purpose-built image, independent retention for daily/weekly/monthly, handles gzip compression |
| Next.js `output: "standalone"` | Already on Next.js 16 | Minimal production image (copies only traced files) | Official Next.js recommendation; 60-75% smaller images; no node_modules install in runner |
| openssl | system (Alpine) | Secret generation in bootstrap script | Available everywhere, no dependencies, crypto-grade randomness |

### Supporting
| Component | Version | Purpose | When to Use |
|-----------|---------|---------|-------------|
| acme.json | n/a (file) | Traefik ACME certificate storage | Required by Traefik for Let's Encrypt cert persistence across restarts |
| `.env.self-host.example` | n/a | Template env file for operators | Documents all required env vars with safe placeholder defaults |
| `setup.sh` | shell | Bootstrap script for first-run secret generation | Runs once before `docker compose up` |
| Next.js `instrumentation.ts` | Next.js 14+ (stable) | Server startup hook for version check fetch | Runs once per server start; appropriate for version check against npm/GitHub registry |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Traefik ACME | nginx + certbot sidecar | Certbot requires separate renewal cronjob; Traefik is fully automatic; locked decision is Traefik |
| prodrigestivill/postgres-backup-local | Custom shell cron in alpine container | Pre-built image handles edge cases (concurrent write safety, gzip, retention math); discretion area — recommend pre-built |
| Shell `setup.sh` | Node.js CLI script | Shell has zero dependencies and is available everywhere; Node CLI would require tsx or compiled binary; shell recommended |
| Standalone output | Full source copy (current) | Current Dockerfile is development-mode — copies all source + node_modules. Standalone is production standard |

**Installation (no new npm packages needed):** All additions are infrastructure configuration files, not application dependencies.

---

## Architecture Patterns

### Recommended Project Structure

```
/ (project root)
├── Dockerfile                    # Updated: standalone output + production-correct runner
├── docker-compose.yml            # Unchanged: local dev (ports exposed, volumes mounted)
├── docker-compose.self-host.yml  # NEW: production self-host (Traefik, internal network only)
├── setup.sh                      # NEW: bootstrap script (generates secrets, writes .env)
├── .env.self-host.example        # NEW: documented template with placeholder values
├── letsencrypt/                  # Created by setup.sh: Traefik ACME cert storage (gitignored)
├── backups/                      # Created by compose: pg_dump output volume (gitignored)
└── src/
    ├── app/
    │   ├── (setup)/              # NEW: gated first-run setup route group
    │   │   └── setup/
    │   │       └── page.tsx      # First-run admin account creation + service health display
    │   └── api/
    │       └── health/
    │           └── route.ts      # NEW: /api/health — DB + Redis + worker connectivity check
    ├── actions/
    │   └── setup.ts              # NEW: server actions for setup page (check initialized, create admin)
    └── instrumentation.ts        # NEW: startup hook for version check
```

### Pattern 1: Next.js Standalone Dockerfile (Production)

**What:** Multi-stage build that produces a minimal runner image using only `.next/standalone` output
**When to use:** All production Docker builds; mandatory for this phase

```dockerfile
FROM node:20-alpine AS base

# Stage 1: Install deps
FROM base AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci

# Stage 2: Build with standalone output
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# Stage 3: Minimal production runner
FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs

# Copy ONLY standalone output (not full node_modules or source)
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

# Copy migration script and drizzle migrations
COPY --from=builder /app/scripts ./scripts
COPY --from=builder /app/drizzle ./drizzle
COPY --from=builder /app/node_modules ./node_modules

USER nextjs
EXPOSE 3000
# server.js is the standalone entry point — NOT npm start
CMD ["node", "server.js"]
```

**Critical:** `next.config.ts` must include `output: "standalone"`. The runner uses `node server.js` NOT `npm start`. Static files must be copied from `.next/static` separately — standalone does not include them.

**Note on worker entrypoint:** The existing `docker-compose.yml` overrides `command` to `npm run worker:dev`. For production, the worker container uses `command: ["node", "src/workers/execution.worker.js"]` (compiled) or keeps tsx at runtime. Since the worker script uses `tsx`, the production worker command needs tsx available in the standalone output. Simplest approach: keep tsx as a production dependency or compile the worker separately. See Open Questions.

### Pattern 2: Traefik v3 with ACME TLS Challenge (docker-compose.self-host.yml)

**What:** Traefik as the sole internet-facing container; all others on internal Docker network
**When to use:** Production self-host deployment

```yaml
# Source: https://doc.traefik.io/traefik/v3.3/user-guides/docker-compose/acme-tls/
services:
  traefik:
    image: traefik:v3.3
    command:
      - "--providers.docker=true"
      - "--providers.docker.exposedbydefault=false"
      - "--entrypoints.web.address=:80"
      - "--entrypoints.websecure.address=:443"
      # Global HTTP -> HTTPS redirect
      - "--entrypoints.web.http.redirections.entrypoint.to=websecure"
      - "--entrypoints.web.http.redirections.entrypoint.scheme=https"
      # ACME Let's Encrypt
      - "--certificatesresolvers.letsencrypt.acme.tlschallenge=true"
      - "--certificatesresolvers.letsencrypt.acme.email=${ACME_EMAIL}"
      - "--certificatesresolvers.letsencrypt.acme.storage=/letsencrypt/acme.json"
      # Dashboard disabled in production
      - "--api=false"
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - "/var/run/docker.sock:/var/run/docker.sock:ro"
      - "./letsencrypt:/letsencrypt"
    networks:
      - proxy
    restart: unless-stopped

  app:
    image: ghcr.io/your-org/vulpin-modular:${VERSION:-latest}
    environment:
      DATABASE_URL: postgresql://${DB_USER}:${DB_PASSWORD}@postgres:5432/${DB_NAME}
      REDIS_URL: redis://redis:6379
      NEXTAUTH_SECRET: ${NEXTAUTH_SECRET}
      NEXTAUTH_URL: https://${DOMAIN}
      ENCRYPTION_KEY: ${ENCRYPTION_KEY}
      NODE_ENV: production
    env_file:
      - .env
    depends_on:
      migrate:
        condition: service_completed_successfully
      redis:
        condition: service_healthy
    labels:
      - "traefik.enable=true"
      - "traefik.http.routers.app.rule=Host(`${DOMAIN}`)"
      - "traefik.http.routers.app.entrypoints=websecure"
      - "traefik.http.routers.app.tls.certresolver=letsencrypt"
      - "traefik.http.services.app.loadbalancer.server.port=3000"
    networks:
      - proxy
      - internal
    restart: unless-stopped

  worker:
    image: ghcr.io/your-org/vulpin-modular:${VERSION:-latest}
    command: ["node", "src/workers/execution.worker.js"]
    environment:
      DATABASE_URL: postgresql://${DB_USER}:${DB_PASSWORD}@postgres:5432/${DB_NAME}
      REDIS_URL: redis://redis:6379
      ENCRYPTION_KEY: ${ENCRYPTION_KEY}
      NODE_ENV: production
    env_file:
      - .env
    depends_on:
      migrate:
        condition: service_completed_successfully
      redis:
        condition: service_healthy
    networks:
      - internal
    restart: unless-stopped

  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: ${DB_USER}
      POSTGRES_PASSWORD: ${DB_PASSWORD}
      POSTGRES_DB: ${DB_NAME}
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD", "pg_isready", "-U", "${DB_USER}"]
      interval: 5s
      timeout: 5s
      retries: 5
    networks:
      - internal
    restart: unless-stopped

  redis:
    image: redis:7-alpine
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 3s
      retries: 3
    networks:
      - internal
    restart: unless-stopped

  migrate:
    image: ghcr.io/your-org/vulpin-modular:${VERSION:-latest}
    command: ["npm", "run", "db:migrate"]
    environment:
      DATABASE_URL: postgresql://${DB_USER}:${DB_PASSWORD}@postgres:5432/${DB_NAME}
    depends_on:
      postgres:
        condition: service_healthy
    networks:
      - internal
    restart: "no"

  backup:
    image: prodrigestivill/postgres-backup-local:latest
    environment:
      POSTGRES_HOST: postgres
      POSTGRES_USER: ${DB_USER}
      POSTGRES_PASSWORD: ${DB_PASSWORD}
      POSTGRES_DB: ${DB_NAME}
      SCHEDULE: ${BACKUP_SCHEDULE:-@daily}
      BACKUP_KEEP_DAYS: ${BACKUP_KEEP_DAYS:-7}
      BACKUP_KEEP_WEEKS: 4
      BACKUP_KEEP_MONTHS: 6
    volumes:
      - ./backups:/backups
    depends_on:
      - postgres
    networks:
      - internal
    restart: unless-stopped

networks:
  proxy:
    external: false
  internal:
    external: false

volumes:
  postgres_data:
  redis_data:
```

**Key insight:** Postgres, Redis, and the app are on the `internal` network only. Only Traefik is on the `proxy` network AND exposes ports 80/443. The app also joins `proxy` so Traefik can reach it, but its port 3000 is NOT exposed to the host.

### Pattern 3: Bootstrap Script (`setup.sh`)

**What:** Shell script that generates secrets and creates `.env` before first `docker compose up`
**When to use:** Operator runs this once on a fresh server before launching

```bash
#!/bin/bash
set -e

ENV_FILE=".env"

if [ -f "$ENV_FILE" ]; then
  echo "WARNING: $ENV_FILE already exists. Delete it to regenerate secrets."
  exit 1
fi

echo "Generating secrets for Vulpin Modular self-host..."

# Prompt for required operator input
read -p "Enter your domain (e.g., vulpin.yourdomain.com): " DOMAIN
read -p "Enter email for Let's Encrypt notifications: " ACME_EMAIL

# Generate crypto-grade secrets
DB_PASSWORD=$(openssl rand -base64 32 | tr -d '/+=\n' | head -c 32)
DB_USER="vulpin"
DB_NAME="vulpin_modular"
NEXTAUTH_SECRET=$(openssl rand -base64 48 | tr -d '/+=\n' | head -c 48)
# AES-256-GCM key must be 32 bytes -> 64 hex chars
ENCRYPTION_KEY=$(openssl rand -hex 32)

# Create letsencrypt dir with correct permissions
mkdir -p letsencrypt
touch letsencrypt/acme.json
chmod 600 letsencrypt/acme.json

# Write .env
cat > "$ENV_FILE" <<EOF
# Generated by setup.sh on $(date -u +"%Y-%m-%dT%H:%M:%SZ")
# DO NOT commit this file to version control

DOMAIN=${DOMAIN}
ACME_EMAIL=${ACME_EMAIL}

# Database
DB_USER=${DB_USER}
DB_PASSWORD=${DB_PASSWORD}
DB_NAME=${DB_NAME}

# NextAuth
NEXTAUTH_SECRET=${NEXTAUTH_SECRET}
NEXTAUTH_URL=https://${DOMAIN}

# Encryption (AES-256-GCM for BYOK keys)
ENCRYPTION_KEY=${ENCRYPTION_KEY}

# OAuth (optional — remove to use email/password only)
# GOOGLE_CLIENT_ID=
# GOOGLE_CLIENT_SECRET=
# GITHUB_ID=
# GITHUB_SECRET=

# SMTP (optional — remove to disable email features)
# SMTP_HOST=
# SMTP_PORT=587
# SMTP_USER=
# SMTP_PASS=
# SMTP_FROM=

# Backup (optional — defaults shown)
# BACKUP_SCHEDULE=@daily
# BACKUP_KEEP_DAYS=7

# Version
VERSION=latest
EOF

echo ""
echo "Setup complete! .env has been created."
echo "Run: docker compose -f docker-compose.self-host.yml up -d"
```

### Pattern 4: Default-Secret Guard (DEPL-03)

**What:** Application startup check that refuses to run if secrets match known default/insecure values
**When to use:** App startup (instrumentation.ts register hook or top-level lib init)
**Pattern source:** Superset, Authentik — widely used pattern in self-host apps

The guard runs at server startup. It checks `ENCRYPTION_KEY` and `NEXTAUTH_SECRET` against known sentinel values that would appear if the operator forgot to run `setup.sh` and is using `.env.self-host.example` defaults directly.

```typescript
// src/lib/startup-guard.ts
const KNOWN_DEFAULTS = [
  "CHANGE_ME",
  "changeme",
  "your-secret-here",
  "example",
  "",
]

export function assertSecureSecrets(): void {
  const encKey = process.env.ENCRYPTION_KEY ?? ""
  const nextAuthSecret = process.env.NEXTAUTH_SECRET ?? ""

  for (const val of [encKey, nextAuthSecret]) {
    if (KNOWN_DEFAULTS.some(d => val.toLowerCase().includes(d)) || val.length < 32) {
      console.error(
        "\n[VULPIN] FATAL: Insecure or missing secrets detected.\n" +
        "Run setup.sh to generate secure secrets before starting.\n" +
        "See .env.self-host.example for required variables.\n"
      )
      process.exit(1)
    }
  }
}
```

Called from `instrumentation.ts`:
```typescript
// src/instrumentation.ts
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { assertSecureSecrets } = await import("./lib/startup-guard")
    assertSecureSecrets()
  }
}
```

### Pattern 5: First-Run Setup Gate (middleware extension)

**What:** Block all routes (except `/setup` and `/api/health`) until admin account created
**When to use:** Fresh self-host deployment with no users in DB
**Implementation approach:** Add a check in middleware for "setup mode"; read from DB or a file flag

The existing `middleware.ts` uses NextAuth. The setup gate must be added BEFORE the NextAuth check, since the DB might not have any users yet.

```typescript
// middleware.ts approach
// Check: if SELF_HOST_MODE=true and no admin exists -> redirect to /setup
// This check must be lightweight (not a DB call in middleware Edge runtime)
// Best approach: write a .setup-complete sentinel file (or DB flag) after admin creation
// Middleware reads the flag (cookie or env check); actual DB validation is in /setup route handler
```

**Recommended sentinel:** After the operator creates the admin account through the `/setup` page, the server action sets a cookie `vulpin-setup-complete=1` (HttpOnly, Secure). Middleware checks for this cookie. If absent AND `SELF_HOST_MODE=true`, redirect to `/setup`. If `SELF_HOST_MODE` is unset (SaaS), skip gate entirely.

This avoids any DB call in the Edge-runtime middleware (same constraint as existing auth.config.ts pattern).

### Pattern 6: `/api/health` Endpoint

**What:** Returns JSON with connectivity status for DB, Redis, and worker
**When to use:** Docker healthcheck, first-run setup page polling, ops monitoring

```typescript
// src/app/api/health/route.ts
export const runtime = "nodejs" // ioredis requires Node.js runtime

export async function GET() {
  const checks = await Promise.allSettled([
    checkDatabase(),
    checkRedis(),
    checkWorker(), // Check: is there a recent heartbeat key in Redis from the worker?
  ])

  const [db, redis, worker] = checks.map(r =>
    r.status === "fulfilled" ? { ok: true } : { ok: false, error: String(r.reason) }
  )

  const allOk = db.ok && redis.ok && worker.ok
  return Response.json({ ok: allOk, db, redis, worker }, {
    status: allOk ? 200 : 503,
  })
}
```

**Worker heartbeat pattern:** Worker writes `HSET vulpin:worker:heartbeat last_seen <timestamp>` to Redis every 30s. Health check reads this key and considers worker healthy if last_seen < 60s ago.

### Pattern 7: Workflow Export/Import

**What:** Serialize workflow (nodes, edges, node configs) to JSON; import parses and creates new workflow
**When to use:** Cross-deployment portability, backup

The export JSON schema:
```typescript
interface WorkflowExport {
  version: 1        // schema version for future compatibility
  exportedAt: string
  workflow: {
    name: string
    canvas: {       // same JSONB structure already stored in DB
      nodes: ReactFlowNode[]
      edges: ReactFlowEdge[]
      viewport: Viewport
    }
  }
}
```

**What is NOT included in export:** User IDs, workflow IDs, API keys, run history. Export is self-contained and portable.

**Import:** Parse JSON, validate `version: 1`, create new workflow record via existing `createWorkflow` server action (or new `importWorkflow` action that wraps it).

### Pattern 8: Version Check Banner

**What:** On startup, fetch latest version tag from npm registry; if newer than current, log warning
**When to use:** Self-host mode only (`SELF_HOST_MODE=true`)
**Implementation:** `instrumentation.ts` `register()` hook, Node.js runtime only

```typescript
// In instrumentation.ts register():
if (process.env.SELF_HOST_MODE === "true" && process.env.NEXT_RUNTIME === "nodejs") {
  const { checkVersion } = await import("./lib/version-check")
  await checkVersion() // fires-and-forgets, non-fatal
}
```

Fetch from `https://registry.npmjs.org/vulpin-modular/latest` (or a GitHub releases API endpoint). Parse version, compare with `process.env.npm_package_version`. If newer, write to a module-level variable. Frontend polls `/api/version` route which returns this variable. UI reads it and shows banner.

**Non-fatal design:** Version check errors (no network, registry down) are caught and ignored. Self-host still starts normally.

### Anti-Patterns to Avoid

- **Exposing Postgres or Redis ports in self-host compose:** The `docker-compose.self-host.yml` must NOT expose 5432 or 6379 on host. The existing `docker-compose.yml` (dev) does — that's acceptable only for dev.
- **Mounting source code in production:** Current `docker-compose.yml` mounts `- .:/app`. The self-host compose MUST NOT do this — use the built image only.
- **Using `npm start` in the standalone runner:** Standalone output uses `node server.js`, not `npm start` (which doesn't exist in the standalone bundle's package.json in the same way).
- **Setting acme.json permissions wrong:** Traefik requires `chmod 600` on `letsencrypt/acme.json`. If permissions are too open (644), Traefik refuses to start. `setup.sh` must handle this.
- **DB calls in Edge-runtime middleware:** The setup gate check must be cookie/env-based, not a DB query — same constraint as existing auth.config.ts. NextAuth middleware already demonstrates this pattern correctly.
- **Including credentials in workflow export:** Export JSON must contain only structural data (nodes/edges/config shape), never `ENCRYPTION_KEY`, API key values, or user IDs.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| pg_dump scheduling + retention | Custom cron + shell scripts in Alpine container | `prodrigestivill/postgres-backup-local` | Handles concurrent-write safety, gzip compression, daily/weekly/monthly retention tiers, tested at scale |
| TLS certificate lifecycle | Custom certbot + renewal scripts | Traefik v3 with ACME | Traefik renews automatically, stores in acme.json, handles challenge + renewal transparently |
| Secret generation cryptography | JavaScript crypto.randomBytes in Node | `openssl rand -base64 N` in shell | openssl is available in every Linux environment before Node is installed; zero dependencies for setup script |
| Next.js production bundling | Custom webpack config | `output: "standalone"` in next.config.ts | Official Next.js mechanism; automatically traces all imports; handles plugin files via `outputFileTracingIncludes` (already configured) |

**Key insight:** This phase is 80% configuration files and 20% small application additions. The heavy lifting (reverse proxy, cert management, backup scheduling) is all handled by existing well-tested Docker images.

---

## Common Pitfalls

### Pitfall 1: acme.json Permissions Cause Traefik Startup Failure
**What goes wrong:** Traefik exits immediately with "file permissions are too open" error for acme.json
**Why it happens:** Let's Encrypt requires the acme.json storage file to be readable only by owner (600) for security
**How to avoid:** `setup.sh` creates the file with `touch letsencrypt/acme.json && chmod 600 letsencrypt/acme.json`
**Warning signs:** Traefik container exits within seconds of starting; "file permissions" in logs

### Pitfall 2: Next.js Standalone Runner Missing Static Files
**What goes wrong:** CSS/JS assets 404 in production; images missing; font requests fail
**Why it happens:** `output: "standalone"` creates `.next/standalone` which does NOT include `.next/static` or `public/`. These must be copied explicitly in the Dockerfile
**How to avoid:** Dockerfile runner stage copies `.next/static` and `public/` separately from the builder stage
**Warning signs:** App loads but is unstyled; browser console shows 404s for `/_next/static/...`

### Pitfall 3: Worker Container Can't Find the Worker Entry Point in Standalone Output
**What goes wrong:** Worker container exits with "Cannot find module" or "Cannot find file" error
**Why it happens:** `output: "standalone"` traces only files reachable from the Next.js entry point. The worker (`src/workers/execution.worker.ts`) is a separate process not imported by Next.js, so it may not be included in the trace
**How to avoid:** Either (a) keep `tsx` as a production dependency and run `npx tsx src/workers/execution.worker.ts`, or (b) add a separate build step (`tsc --outDir dist workers`) and run the compiled output. See Open Questions — Claude's discretion.
**Warning signs:** Worker container immediately exits; job queue fills without processing

### Pitfall 4: Plugin Files Missing from Standalone Output
**What goes wrong:** Plugin registry returns empty; `/api/plugins` 500s in production
**Why it happens:** `outputFileTracingIncludes` for `/api/plugins` is already configured in `next.config.ts` — but this must also work with standalone output mode
**How to avoid:** Verify `outputFileTracingIncludes` carries through to `.next/standalone` by checking that `src/plugins/**/*` is present in the standalone bundle after build
**Warning signs:** Plugin library panel empty; console shows plugins API 500

### Pitfall 5: SELF_HOST_MODE Flag Missing Breaks Gate Logic
**What goes wrong:** First-run setup gate either always fires (blocking SaaS) or never fires (open self-host deployments)
**Why it happens:** Gate logic depends on a `SELF_HOST_MODE=true` env var that doesn't exist in SaaS env
**How to avoid:** All gate conditions check `process.env.SELF_HOST_MODE === "true"` before engaging. SaaS deployment never sets this var.
**Warning signs:** SaaS users redirected to `/setup`; or fresh self-host is open without setup

### Pitfall 6: Drizzle Migrations Can't Run in Standalone Image
**What goes wrong:** `migrate` service exits with "Cannot find module drizzle-kit" or missing migration files
**Why it happens:** Standalone output may exclude `drizzle/migrations/` folder and `scripts/migrate.ts`; drizzle-kit is devDependency
**How to avoid:** Explicitly copy `drizzle/` and `scripts/` directories in Dockerfile runner stage; move `drizzle-kit` to production dependencies or handle migrations differently
**Note:** The migration script uses `tsx` (devDependency). In production, either keep tsx as prodDep or pre-compile the migrate script. Since migrate runs before app starts, the runner image must include both.
**Warning signs:** `migrate` container exits non-zero; app starts against unmigrated DB and crashes

### Pitfall 7: Domain-Specific Traefik Labels Must Match Operator's Domain
**What goes wrong:** Traefik routing fails; HTTPS cert not issued for wrong domain; 404 from Traefik
**Why it happens:** Traefik labels use `Host(\`${DOMAIN}\`)` which must exactly match the operator's DNS A record
**How to avoid:** `setup.sh` writes `DOMAIN` to `.env`; compose reads it via `${DOMAIN}` interpolation in labels
**Warning signs:** `curl https://yourdomain.com` times out or returns Traefik 404; Traefik logs show no matching router

### Pitfall 8: Let's Encrypt Rate Limits During Testing
**What goes wrong:** Certificate issuance fails with "too many requests"; can't test repeatedly
**Why it happens:** Let's Encrypt production CA has 5 duplicate certificate requests per week per domain
**How to avoid:** Add a `caserver` flag for staging during development/testing:
  `--certificatesresolvers.letsencrypt.acme.caserver=https://acme-staging-v02.api.letsencrypt.org/directory`
Document in `setup.sh` README that staging is for testing only
**Warning signs:** Traefik logs show "too many requests" from ACME; browser shows cert error

---

## Code Examples

Verified patterns from official sources:

### Traefik v3 ACME TLS Full Config
```yaml
# Source: https://doc.traefik.io/traefik/v3.3/user-guides/docker-compose/acme-tls/
traefik:
  image: traefik:v3.3
  command:
    - "--providers.docker=true"
    - "--providers.docker.exposedbydefault=false"
    - "--entrypoints.web.address=:80"
    - "--entrypoints.websecure.address=:443"
    - "--entrypoints.web.http.redirections.entrypoint.to=websecure"
    - "--entrypoints.web.http.redirections.entrypoint.scheme=https"
    - "--certificatesresolvers.letsencrypt.acme.tlschallenge=true"
    - "--certificatesresolvers.letsencrypt.acme.email=${ACME_EMAIL}"
    - "--certificatesresolvers.letsencrypt.acme.storage=/letsencrypt/acme.json"
  ports:
    - "80:80"
    - "443:443"
  volumes:
    - "/var/run/docker.sock:/var/run/docker.sock:ro"
    - "./letsencrypt:/letsencrypt"
```

### App Service Traefik Labels
```yaml
# Applied to the app service; Domain from .env
labels:
  - "traefik.enable=true"
  - "traefik.http.routers.app.rule=Host(`${DOMAIN}`)"
  - "traefik.http.routers.app.entrypoints=websecure"
  - "traefik.http.routers.app.tls.certresolver=letsencrypt"
  - "traefik.http.services.app.loadbalancer.server.port=3000"
```

### Backup Sidecar
```yaml
# Source: https://github.com/prodrigestivill/docker-postgres-backup-local
backup:
  image: prodrigestivill/postgres-backup-local:latest
  environment:
    POSTGRES_HOST: postgres
    POSTGRES_USER: ${DB_USER}
    POSTGRES_PASSWORD: ${DB_PASSWORD}
    POSTGRES_DB: ${DB_NAME}
    SCHEDULE: "@daily"
    BACKUP_KEEP_DAYS: 7
    BACKUP_KEEP_WEEKS: 4
    BACKUP_KEEP_MONTHS: 6
  volumes:
    - ./backups:/backups
```

### Next.js Standalone next.config.ts Addition
```typescript
// Source: https://nextjs.org/docs/app/getting-started/deploying
const nextConfig: NextConfig = {
  output: "standalone",  // ADD THIS
  outputFileTracingIncludes: {
    "/api/plugins": ["./src/plugins/**/*"],
  },
}
```

### Secret Generation in setup.sh
```bash
# Source: openssl man page; standard self-host pattern
DB_PASSWORD=$(openssl rand -base64 32 | tr -d '/+=\n' | head -c 32)
NEXTAUTH_SECRET=$(openssl rand -base64 48 | tr -d '/+=\n' | head -c 48)
ENCRYPTION_KEY=$(openssl rand -hex 32)  # 32 bytes -> 64 hex chars for AES-256
```

### Startup Guard via instrumentation.ts
```typescript
// src/instrumentation.ts — stable since Next.js 14
// Source: https://nextjs.org/docs/app/api-reference/file-conventions/instrumentation
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { assertSecureSecrets } = await import("./lib/startup-guard")
    assertSecureSecrets()
  }
}
```

### Worker Heartbeat in Redis
```typescript
// In execution.worker.ts — run at startup and every 30s
const HEARTBEAT_KEY = "vulpin:worker:heartbeat"
const HEARTBEAT_INTERVAL = 30_000

setInterval(() => {
  redis.hset(HEARTBEAT_KEY, "last_seen", Date.now()).catch(() => {})
}, HEARTBEAT_INTERVAL)
// Also set immediately on startup
redis.hset(HEARTBEAT_KEY, "last_seen", Date.now()).catch(() => {})
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Full source copy in Docker runner | `output: "standalone"` — copies only traced production files | Next.js 12+ (2022); stable | 60-75% smaller images; no node_modules copy overhead |
| Traefik v2 with toml static config | Traefik v3 with CLI flags or YAML | 2024 (v3.0) | Minor syntax changes; v3 is current; same ACME pattern |
| `docker compose` as `docker-compose` (v1) | `docker compose` (v2, plugin) | 2022 | v2 is now default on Docker Desktop and most Linux distalls |
| `npm start` in production Docker | `node server.js` in standalone | Next.js standalone doc update (2023) | Faster startup; no npm overhead; standalone is the runtime |

**Deprecated/outdated:**
- `docker-compose` (hyphen, v1 Python binary): Replaced by `docker compose` (v2 Go plugin). Use `docker compose` in all docs and scripts.
- Traefik v2 `acme-http` challenge requiring port 80 open separately: v3 TLS challenge is cleaner — no need for separate HTTP challenge responder when using TLS challenge.

---

## Open Questions

1. **Worker entry point in standalone output**
   - What we know: `tsx` is currently a devDependency. Standalone output only traces Next.js app files. Worker is a separate process.
   - What's unclear: Does `output: "standalone"` include files referenced by `outputFileTracingIncludes` at paths outside the Next.js app? Can we add a custom tracing include for the worker?
   - Recommendation (Claude's discretion): Simplest reliable solution — move `tsx` to production dependencies. Worker command stays `npx tsx src/workers/execution.worker.ts`. This avoids a separate compilation step. The production image is slightly larger but the worker works identically to dev. Alternative: add a `worker:build` script that compiles with `tsc` to `dist/worker.js`.

2. **Drizzle-kit in production image (migration container)**
   - What we know: `drizzle-kit` is a devDependency. The `migrate` service uses `npm run db:migrate` which calls `tsx scripts/migrate.ts`. `tsx` is also devDep.
   - What's unclear: Whether to move both to prodDeps or create a pre-compiled migration binary.
   - Recommendation: Move `tsx` to production dependencies (already needed for worker). Keep `drizzle-kit` as devDep since migration only calls `drizzle-orm/postgres-js/migrator` — not `drizzle-kit`. The migrate script only needs `drizzle-orm`, `postgres`, and `tsx`. Confirm `tsx` is the only missing piece.

3. **Setup completion sentinel: cookie vs DB flag**
   - What we know: Edge-runtime middleware can't do DB queries. Must use cookie or env.
   - What's unclear: Cookie can be cleared by user accidentally; DB flag is more reliable but requires DB call.
   - Recommendation: Use a cookie set by the setup server action for immediate redirect behavior, AND store an `isInitialized` boolean in a `system_config` table (single-row config table). Health endpoint and `/setup` route handler read from DB. Middleware reads cookie only.

4. **Version check source: npm registry vs GitHub releases**
   - What we know: Package will be published to Docker Hub/GHCR, may or may not be on npm registry.
   - What's unclear: Whether `vulpin-modular` will be published to npm.
   - Recommendation: Use GitHub API (`https://api.github.com/repos/{owner}/{repo}/releases/latest`) — works regardless of npm publishing. Compare tag name against `VERSION` env var set at build time.

---

## Sources

### Primary (HIGH confidence)
- Official Traefik docs v3.3 — `https://doc.traefik.io/traefik/v3.3/user-guides/docker-compose/acme-tls/` — ACME TLS challenge Docker Compose config
- Official Traefik docs v3.3 — `https://doc.traefik.io/traefik/setup/docker/` — Standalone Docker setup patterns
- Next.js 16 official docs — `https://nextjs.org/docs/app/getting-started/deploying` — Docker deployment options
- Next.js 16 official docs — `https://nextjs.org/docs/app/guides/self-hosting` — Self-hosting guide (standalone, env vars, streaming, reverse proxy notes)
- Next.js 16 official docs — `https://nextjs.org/docs/app/api-reference/file-conventions/instrumentation` — instrumentation.ts hook
- GitHub: prodrigestivill/docker-postgres-backup-local — `https://github.com/prodrigestivill/docker-postgres-backup-local` — backup sidecar env vars and retention config
- Project codebase — `docker-compose.yml`, `Dockerfile`, `src/lib/auth.ts`, `middleware.ts`, `src/workers/execution.worker.ts`, `next.config.ts` — current infrastructure baseline

### Secondary (MEDIUM confidence)
- WebSearch results for Traefik HTTP→HTTPS redirect — confirmed by official Traefik community forum and multiple cross-verifiable blog posts
- Next.js standalone output documentation from multiple official Vercel examples (`with-docker` GitHub example)
- Supabase self-host Docker setup pattern (bootstrap script with openssl secret generation) — verified against documented Supabase setup flow

### Tertiary (LOW confidence)
- Version check banner implementation via `instrumentation.ts` — pattern is well-established but specific implementation (GitHub API vs npm registry) needs confirmation on publishing strategy
- Setup completion sentinel (cookie approach) — pattern inferred from middleware constraints; no single authoritative source, but aligns with how NextAuth already works in this codebase

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — Traefik v3 + standalone output are official, documented, widely deployed
- Architecture (docker-compose.self-host.yml): HIGH — direct from official Traefik docs + Next.js deploying guide
- Pitfalls: HIGH — acme.json permissions, standalone static files, migration script devDeps all verified from official sources or codebase inspection
- Worker standalone output: MEDIUM — TSX-as-prodDep approach is pragmatic but not explicitly documented for this case
- Setup gate / sentinel: MEDIUM — pattern derived from existing codebase constraints (Edge middleware) + NextAuth pattern already used

**Research date:** 2026-03-01
**Valid until:** 2026-04-01 (Traefik v3 is stable; Next.js standalone is stable; 30-day validity reasonable)
