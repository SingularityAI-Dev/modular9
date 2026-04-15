---
plan: 22-01
phase: 22-operational-foundation
status: complete
requirements:
  - OPS-01
completed: 2026-04-16
---

# Plan 22-01 Summary — Migration 0004 Applied to Prod

## What was done

Applied the deferred v1.3 migration `drizzle/migrations/0004_elite_xorn.sql` to production Postgres. This creates the `api_keys` table with its `hashed_key` btree index and `user_id → users.id ON DELETE CASCADE` foreign key — all prerequisites for Phase 24 UAT-01/02/03.

## How

Path A (preferred per D-01):

```bash
vercel env pull .env.local --environment=production
DATABASE_URL=$(grep '^DATABASE_URL=' .env.local | cut -d '=' -f2- | tr -d '"') npx drizzle-kit migrate
# ... verify ...
rm .env.local
```

Executed via `/gsd:quick` on 2026-04-16. `.env.local` was pulled, used, and deleted within the same shell session. Never committed.

## Evidence

See `22-01-MIGRATION-EVIDENCE.md`:
- Table `public.api_keys` with columns `id, user_id, name, hashed_key, created_at, last_used_at`
- Indexes `api_keys_pkey`, `api_keys_hashed_key_idx`
- Foreign key `api_keys_user_id_users_id_fk`

## OPS-01 success criterion mapping

> ROADMAP.md Phase 22 success criterion #1: `api_keys` table with `api_keys_hashed_key_idx` exists in production Postgres (OPS-01)

**Satisfied.** Both the table and the index are verified live.

## Unblocks

- UAT-01 (/modular9:list against deployed prod with real API key)
- UAT-02 (/settings/api-keys UI flow — create/revoke)
- UAT-03 (dual-auth regression on session + Bearer)

All three move from `blocked` to `ready` for Phase 24.

## Notes

- `drizzle` schema and `__drizzle_migrations` table were already present from migrations 0001–0003 (hence the benign NOTICE lines in migrate output).
- Migration 0005 (failureReason column, from Plan 22-02) was NOT applied to prod in this step — it will land on the next prod migrate run. Plan 22-02's changes are already on dev and merged to main, but the prod migrate applied only the previously-deferred 0004 per this plan's scope.
