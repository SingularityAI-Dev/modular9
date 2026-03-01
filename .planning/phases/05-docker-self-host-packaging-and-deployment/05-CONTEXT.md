# Phase 5: Docker Self-Host Packaging and Deployment - Context

**Gathered:** 2026-03-01
**Status:** Ready for planning

<domain>
## Phase Boundary

Production Docker Compose for self-hosting Vulpin Modular on user-owned infrastructure. Includes first-run bootstrap, Traefik HTTPS, BullMQ worker container, automated backups, and workflow import/export for SaaS/self-host portability. The self-host deployment uses the same application image as SaaS — only environment configuration differs.

</domain>

<decisions>
## Implementation Decisions

### First-run experience
- Bootstrap script auto-generates infrastructure secrets (DB password, encryption key, NextAuth secret) and writes a .env file
- User only provides their domain name — LLM API keys configured later through settings UI
- App shows a first-run setup page with service health checks (DB connected, Redis connected, worker running)
- Setup page is gated — app is locked until an admin account is created, no other routes accessible
- Prevents accidental open access on fresh deployments

### Network & HTTPS
- Traefik reverse proxy with automatic Let's Encrypt ACME certificate provisioning
- User provides their domain name; Traefik handles TLS cert issuance and renewal automatically
- Dual compose files: `docker-compose.self-host.yml` for production (Traefik/TLS), existing `docker-compose.yml` for local dev
- Everything behind Traefik — only ports 80 and 443 exposed. App, Redis, Postgres on internal Docker network
- Health endpoint at `/api/health` returns service status (DB, Redis, worker). No external monitoring dashboard

### SaaS/self-host parity
- Same auth providers available: Google, GitHub OAuth configurable via env vars. Falls back to email/password if OAuth not configured
- Optional SMTP configuration — if SMTP env vars set, email verification and password reset work. If not, those features disabled gracefully (no email verification required)
- No telemetry — but app checks for new versions on startup and shows a banner if outdated (version check only)
- UI-based workflow export/import: export button produces JSON file, import button accepts JSON. Works across SaaS and self-host deployments
- Same Docker image for both targets, only env configuration differs

### Operational lifecycle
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

</decisions>

<specifics>
## Specific Ideas

- First-run setup page should show green checkmarks for each service as they come online — gives confidence the deployment is healthy
- Gated setup means the app can't be accidentally left open to the internet without an admin account
- Version update check on startup keeps self-host operators aware of security patches without any telemetry
- Workflow JSON export should be self-contained — no external references that would break on import

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope

</deferred>

---

*Phase: 05-docker-self-host-packaging-and-deployment*
*Context gathered: 2026-03-01*
