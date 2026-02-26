---
phase: 01-foundation
plan: 02
subsystem: data-layer
tags: [drizzle, postgres, docker, schema, migrations]
dependency_graph:
  requires: []
  provides: [db-schema, db-instance, migration-runner, docker-compose-dev]
  affects: [01-03-auth, 01-04-byok, 01-05-auth-screens, 01-06-platform-shell]
tech_stack:
  added:
    - drizzle-orm (postgres.js driver)
    - drizzle-kit (migration generation)
    - tsx (TypeScript execution for migration scripts)
    - postgres.js (PG client)
  patterns:
    - Drizzle schema-first ORM with pgTable definitions
    - Multi-stage Dockerfile (deps, builder, runner targets)
    - Docker Compose service ordering with service_completed_successfully condition
    - Programmatic migration runner (scripts/migrate.ts)
key_files:
  created:
    - src/lib/db/schema.ts
    - src/lib/db/index.ts
    - drizzle.config.ts
    - scripts/migrate.ts
    - docker-compose.yml
    - Dockerfile
    - .dockerignore
    - tsconfig.json
    - drizzle/migrations/0000_bored_rage.sql
  modified:
    - package.json
decisions:
  - "Added unique constraint on (userId, provider) in encryptedCredentials — enforces one key per provider per user at DB level, not just application level"
  - "Used integer type for accounts.expires_at — matches @auth/drizzle-adapter expectations for OAuth token expiry (not timestamp)"
  - "drizzle-kit and tsx added as devDependencies in package.json since they were already present in node_modules but absent from package.json manifest"
  - "tsconfig.json created with Next.js App Router settings including @/* path alias — required for TypeScript compilation of schema imports"
  - "Docker runner target used for both migrate and app services in Compose — shares the same image, no separate dev target needed for Phase 1"
metrics:
  duration: 15 minutes
  completed: 2026-02-26
  tasks_completed: 2
  files_created: 9
  files_modified: 1
---

# Phase 1 Plan 2: Drizzle Schema, Docker Compose Dev Environment Summary

**One-liner:** Drizzle ORM schema with 7 tables (4 Auth.js + 3 app), postgres.js db instance, and Docker Compose with migrate-before-app service ordering using service_completed_successfully.

## What Was Built

### Schema Tables

| Table | Purpose | Key Constraints |
|-------|---------|-----------------|
| `users` | Auth.js user accounts | uuid pk, email unique not null, password nullable (OAuth users) |
| `accounts` | OAuth provider accounts | pk: (provider, providerAccountId), cascade delete |
| `sessions` | Auth.js sessions | sessionToken pk, cascade delete |
| `verification_tokens` | Email verification | pk: (identifier, token) |
| `encrypted_credentials` | BYOK API keys at rest | unique (userId, provider), index (userId, provider) |
| `workflows` | Canvas workflows | jsonb canvas column (null until Phase 2) |
| `execution_history` | Workflow run records | status default 'pending', cascade from workflows and users |

### Migration Generated

File: `drizzle/migrations/0000_bored_rage.sql`

Contains:
- 7 CREATE TABLE statements
- 6 ALTER TABLE ... ADD CONSTRAINT ... FOREIGN KEY statements (all with ON DELETE cascade)
- 1 CREATE INDEX statement (user_provider_idx on encrypted_credentials)
- 1 UNIQUE CONSTRAINT on encrypted_credentials (user_id, provider)

### Docker Compose Service Graph

```
postgres (healthcheck: pg_isready)
    |
    | service_healthy
    v
migrate (npm run db:migrate) ---> exits 0
    |
    | service_completed_successfully
    v
app (npm run dev)

redis (healthcheck: redis-cli ping)
    |
    | service_healthy
    v
app (npm run dev)
```

The `migrate` service runs `npm run db:migrate` which calls `scripts/migrate.ts` via `tsx`. After migrations complete, the migrate service exits 0. The app service only starts after both `migrate: service_completed_successfully` and `redis: service_healthy` conditions are met. This prevents "relation does not exist" errors on first `docker compose up`.

## Package.json Scripts Added

```json
"db:generate": "drizzle-kit generate",
"db:migrate": "tsx scripts/migrate.ts",
"db:studio": "drizzle-kit studio"
```

## Verification Results

- `npx tsc --noEmit`: PASS (0 errors)
- `npm run db:generate`: Generated `drizzle/migrations/0000_bored_rage.sql` with all 7 tables
- `docker-compose.yml`: Contains `condition: service_completed_successfully` on migrate dependency
- All 4 Auth.js required tables present: users, accounts, sessions, verificationTokens
- All 4 application tables present: encryptedCredentials, workflows, executionHistory (note: 3 app tables, 4 Auth.js = 7 total)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing Critical Functionality] Added unique constraint on encryptedCredentials (userId, provider)**
- **Found during:** Task 1 — schema creation
- **Issue:** Plan specified "unique constraint on (userId, provider)" in the description but the RESEARCH.md pattern example omitted the unique constraint (only had the index). Without a DB-level unique constraint, the application-level `onConflictDoUpdate` in the credentials server action would silently fail to enforce one-key-per-provider correctly.
- **Fix:** Added `unique("user_provider_unique").on(table.userId, table.provider)` alongside the index in the schema
- **Files modified:** `src/lib/db/schema.ts`
- **Impact:** Migration SQL contains both `INDEX user_provider_idx` and `UNIQUE user_provider_unique` on encrypted_credentials

**2. [Rule 3 - Blocking] Created tsconfig.json**
- **Found during:** Task 1 — TypeScript compilation check
- **Issue:** No tsconfig.json existed in the project. Without it, `npx tsc --noEmit` fails and drizzle-kit cannot resolve TypeScript schema imports.
- **Fix:** Created standard Next.js App Router tsconfig.json with `@/*` path alias, `bundler` module resolution, strict mode
- **Files modified:** `tsconfig.json` (created)

**3. [Rule 2 - Missing] Added drizzle-kit and tsx to package.json devDependencies**
- **Found during:** Task 1 — package.json review
- **Issue:** Both `drizzle-kit` and `tsx` were present in `node_modules` (installed previously) but missing from `package.json` devDependencies manifest. `db:migrate` script uses `tsx`; `db:generate` uses `drizzle-kit`. Missing from manifest means `npm ci` in Docker would not install them, breaking the migrate service.
- **Fix:** Added both to devDependencies with version pins matching installed versions
- **Files modified:** `package.json`

## Auth Gates

None encountered.

## Self-Check: PASSED

- [x] `src/lib/db/schema.ts` exists
- [x] `src/lib/db/index.ts` exists
- [x] `drizzle.config.ts` exists
- [x] `scripts/migrate.ts` exists
- [x] `docker-compose.yml` exists with `condition: service_completed_successfully`
- [x] `Dockerfile` exists with multi-stage build
- [x] `.dockerignore` exists
- [x] `drizzle/migrations/0000_bored_rage.sql` exists with CREATE TABLE statements
- [x] Task 1 commit: `aa8d6f4`
- [x] Task 2 commit: `f732f49`
