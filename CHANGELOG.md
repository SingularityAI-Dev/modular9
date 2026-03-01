# Changelog

All notable changes to Vulpin Modular are documented here.

## [Unreleased]

### Phase 5: Docker Self-Host Packaging and Deployment (2026-03-01)

**Self-Host Infrastructure**
- Production 3-stage Dockerfile with Next.js standalone output (minimal image)
- `docker-compose.self-host.yml` with 7 services: Traefik, app, worker, postgres, redis, migrate, backup
- Traefik v3.3 reverse proxy with automatic Let's Encrypt HTTPS (ACME TLS challenge)
- Only ports 80/443 exposed; all other services on internal Docker network
- `setup.sh` bootstrap script generates crypto-grade secrets (openssl rand)
- `.env.self-host.example` template with documented variables

**Runtime Safety**
- Startup guard (`assertSecureSecrets`) blocks boot with default/insecure secrets in self-host mode
- `/api/health` endpoint with parallel DB, Redis, and worker heartbeat checks
- Worker heartbeat every 30s via Redis key for health monitoring
- Version check system with dismissable update banner (self-host only)

**First-Run Setup**
- Gated `/setup` page locks app until admin account is created (self-host mode)
- Health indicator polling (DB/Redis/Worker status with green/red indicators)
- Middleware-based redirect — SaaS deployments unaffected (zero overhead)

**Workflow Portability**
- Export workflow as self-contained JSON (v1 schema: name + canvas, no credentials or user IDs)
- Import workflow from JSON with "(imported)" suffix
- Export/Import buttons in canvas toolbar

**Backup**
- Built-in pg_dump backup sidecar (`prodrigestivill/postgres-backup-local`)
- Configurable retention: daily (7 days), weekly (4 weeks), monthly (6 months)

### Phase 4: AI Look-Ahead System (2026-03-01)

- LLM-powered inter-node filter with token ceiling and Redis caching
- Custom React Flow edge (`LookAheadEdge`) with filter status visualization
- Edge filter popover for configuring look-ahead behavior per connection
- `EdgeFilterCard` in execution monitor timeline showing filter activity
- Per-edge token cost visibility in execution monitor

### Phase 3: Execution Engine, LLM Gateway, and Triggers (2026-02-28)

- BullMQ-backed DAG execution worker with topological sort
- Unified LLM gateway (Vercel AI SDK) with BYOK key resolution and streaming
- SSE-streamed execution monitor with real-time node status updates
- Manual Run/Stop from canvas toolbar with graceful cancellation via Redis
- Cron trigger with BullMQ job schedulers (idempotent upsert)
- Webhook trigger with HMAC-SHA256 signature verification
- Chat trigger with Fuse.js fuzzy workflow matching
- Triggers popover UI for managing cron/webhook per workflow

### Phase 2: Canvas, Plugin System, and Workflow Manager (2026-02-27)

- Visual canvas with React Flow (XYFlow) and Zustand state management
- Plugin registry with 4 MVP specialist plugins (Marketing, Sales, Productivity, Data Analyst)
- Custom specialist node with Plugin/Skill/Model configuration tabs
- Plugin library sidebar with search and drag-to-canvas
- Workflow save/load/duplicate/delete/rename via server actions
- Workflow list sidebar with create/open/manage

### Phase 1: Foundation (2026-02-26)

- Next.js 15 with Tailwind v4 dark theme (OKLCH tokens) and shadcn/ui
- Drizzle ORM with PostgreSQL schema (users, workflows, credentials, execution history)
- Docker Compose dev environment with auto-migrations
- Auth.js v5 with Credentials, Google, and GitHub providers
- AES-256-GCM encrypted BYOK credential storage
- Platform shell with sidebar, top bar, and `/settings` page
