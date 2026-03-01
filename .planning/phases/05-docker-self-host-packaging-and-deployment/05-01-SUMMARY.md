---
phase: 05-docker-self-host-packaging-and-deployment
plan: 01
subsystem: infra
tags: [docker, next.js, standalone, traefik, acme, lets-encrypt, postgres, redis, bullmq, tsx, setup-script]

# Dependency graph
requires:
  - phase: 01-foundation
    provides: docker-compose.yml baseline, Dockerfile baseline, package.json with tsx, drizzle migrations
  - phase: 03-execution-engine-llm-gateway-and-triggers
    provides: execution.worker.ts that runs as separate container process
provides:
  - Dockerfile with 3-stage standalone build (deps, builder, runner) using node server.js
  - docker-compose.self-host.yml with Traefik v3.3 ACME TLS, 7 services, internal network isolation
  - setup.sh bootstrap script generating 3 crypto-grade secrets and letsencrypt/acme.json
  - .env.self-host.example documenting all required/optional env vars with CHANGE_ME placeholders
  - updated .gitignore excluding letsencrypt/, backups/, .env.self-host
affects:
  - 05-02
  - 05-03

# Tech tracking
tech-stack:
  added: [traefik:v3.3, prodrigestivill/postgres-backup-local, next.js output standalone]
  patterns:
    - Next.js standalone output (output: "standalone") for minimal production Docker images
    - Traefik v3 ACME TLS challenge for automatic Let's Encrypt certificate provisioning
    - tsx as production dependency for worker/migrate containers running outside Next.js
    - Internal Docker network isolation (proxy + internal) with only ports 80/443 on host

key-files:
  created:
    - docker-compose.self-host.yml
    - setup.sh
    - .env.self-host.example
  modified:
    - Dockerfile
    - next.config.ts
    - package.json
    - .gitignore

key-decisions:
  - "tsx moved from devDependencies to dependencies — worker and migrate containers run npx tsx at runtime outside Next.js standalone bundle"
  - "Runner stage copies full node_modules from deps stage — worker/migrate are separate processes needing full dep access; Next.js app uses standalone traced files only"
  - "docker-compose.self-host.yml uses ghcr.io/vulpin/vulpin-modular as image placeholder — same image for app/worker/migrate, only command differs"
  - "worker command is npx tsx src/workers/execution.worker.ts (not compiled) — tsx as prodDep is simplest reliable approach avoiding separate tsc worker build step"
  - "migrate command is npx tsx scripts/migrate.ts (not npm run db:migrate) — drizzle-kit stays devDep, migration only needs drizzle-orm + postgres + tsx"
  - "SELF_HOST_MODE=true set on app service only — worker/migrate/backup do not need it; setup gate reads it in middleware"

patterns-established:
  - "Traefik pattern: exposedbydefault=false + explicit traefik.enable=true labels on app service only"
  - "Network isolation pattern: proxy network for Traefik<->app only; internal network for all backend services"
  - "Standalone runner pattern: copy .next/standalone, then .next/static, then public separately (standalone omits static/public)"
  - "Bootstrap script pattern: check .env exists first (idempotent), prompt domain+email, generate secrets with openssl rand, chmod 600 acme.json"

requirements-completed: [DEPL-01, DEPL-02, DEPL-03, DEPL-04]

# Metrics
duration: 2min
completed: 2026-03-01
---

# Phase 5 Plan 01: Docker Self-Host Packaging Summary

**Next.js standalone Dockerfile with 3-stage build, Traefik v3.3 ACME TLS self-host compose with 7 services and internal network isolation, and openssl bootstrap script generating crypto-grade secrets**

## Performance

- **Duration:** 2 min
- **Started:** 2026-03-01T07:35:26Z
- **Completed:** 2026-03-01T07:37:47Z
- **Tasks:** 2
- **Files modified:** 7

## Accomplishments
- Rewrote Dockerfile from dev-mode full-source-copy to 3-stage standalone production build using `node server.js`
- Created docker-compose.self-host.yml with Traefik v3.3 ACME TLS, all 7 services (traefik, app, worker, postgres, redis, migrate, backup), and strict internal network isolation — only ports 80/443 exposed
- Created setup.sh bootstrap script that generates 3 unique crypto-grade secrets (DB_PASSWORD, NEXTAUTH_SECRET, ENCRYPTION_KEY), creates letsencrypt/acme.json with chmod 600, creates backups/ dir, and writes .env
- Created .env.self-host.example with full documentation and CHANGE_ME placeholders for all required secrets
- Moved tsx from devDependencies to dependencies so worker and migrate containers can run tsx scripts at runtime

## Task Commits

Each task was committed atomically:

1. **Task 1: Production standalone Dockerfile and next.config.ts** - `fa1ce1d` (feat)
2. **Task 2: Self-host Docker Compose, bootstrap script, and env template** - `7308143` (feat)

**Plan metadata:** (docs commit — in progress)

## Files Created/Modified
- `Dockerfile` - Rewritten: 3-stage build (deps, builder, runner) using next.js standalone output; runner uses `node server.js`
- `next.config.ts` - Added `output: "standalone"` alongside existing `outputFileTracingIncludes`
- `package.json` - Moved tsx from devDependencies to dependencies
- `docker-compose.self-host.yml` - New: full production self-host stack with Traefik v3.3 ACME TLS, 7 services, internal network isolation
- `setup.sh` - New: bootstrap script with openssl secret generation, chmod 600 acme.json, .env writer
- `.env.self-host.example` - New: documented template with CHANGE_ME placeholders for all required vars
- `.gitignore` - Added letsencrypt/, backups/, .env.self-host exclusions

## Decisions Made

- **tsx as production dependency:** Worker (`npx tsx src/workers/execution.worker.ts`) and migrate (`npx tsx scripts/migrate.ts`) run outside Next.js standalone bundle. Moving tsx to prodDeps is simpler and more reliable than a separate `tsc --outDir dist` worker build step. Image is slightly larger but worker works identically to dev.
- **Full node_modules in runner stage:** Copied from deps stage (not builder) so tsx and all dependencies are available for worker/migrate containers. Next.js standalone handles its own traced deps separately.
- **migrate uses `npx tsx scripts/migrate.ts` directly:** drizzle-kit stays in devDependencies — the migration script only needs `drizzle-orm`, `postgres`, and `tsx`. `npm run db:migrate` would work too but uses drizzle-kit indirectly.
- **SELF_HOST_MODE=true on app service only:** Other services (worker, migrate, backup) don't need the flag. Future middleware checks `process.env.SELF_HOST_MODE === "true"` to gate the setup flow.
- **Image placeholder `ghcr.io/vulpin/vulpin-modular`:** Same image used for app, worker, and migrate — command override distinguishes them. Registry path will be updated when CI/CD is set up.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required for this infrastructure plan. Operators run `setup.sh` before deploying.

## Next Phase Readiness

- Infrastructure backbone complete: Dockerfile, self-host compose, and bootstrap script ready
- Plans 02 and 03 can now add application-layer features (startup guard, setup page, health endpoint, workflow export/import, version banner) that depend on `SELF_HOST_MODE` env var being available in compose
- Operators can deploy by running: `chmod +x setup.sh && ./setup.sh` then `docker compose -f docker-compose.self-host.yml up -d`
- Existing `docker-compose.yml` (dev) is unchanged — dev workflow continues to work normally

---
*Phase: 05-docker-self-host-packaging-and-deployment*
*Completed: 2026-03-01*
