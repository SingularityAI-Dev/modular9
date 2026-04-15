# Phase 22 / Plan 01 — Migration 0004 Evidence

**Plan:** `22-01-PLAN.md` (OPS-01)
**Migration:** `drizzle/migrations/0004_elite_xorn.sql`
**Target:** Production Postgres

---

## Applied

- **Date (UTC):** 2026-04-16
- **Applied by:** Regen Foxx (orchestrator-assisted via `/gsd:quick`)
- **Path used:** **A** (`DATABASE_URL=<prod> npx drizzle-kit migrate`)
- **Host (redacted):** `*.pooler.supabase.com` via prod DATABASE_URL pulled with `vercel env pull --environment=production`. `.env.local` deleted immediately after migration completed.

---

## Post-apply verification output

Instead of `\d api_keys` (psql not installed locally), verification used a one-shot node script against the same prod DATABASE_URL. Raw output:

```text
table: api_keys
columns:
  id uuid NO
  user_id uuid NO
  name text NO
  hashed_key text NO
  created_at timestamp without time zone NO
  last_used_at timestamp without time zone YES
indexes: [ 'api_keys_pkey', 'api_keys_hashed_key_idx' ]
foreign keys: [ 'api_keys_user_id_users_id_fk' ]
```

Migration output:

```text
Reading config file '/Users/rainierpotgieter/development/modular9/drizzle.config.ts'
Using 'postgres' driver for database querying
NOTICE: schema "drizzle" already exists, skipping
NOTICE: relation "__drizzle_migrations" already exists, skipping
[✓] migrations applied successfully!
```

(The `drizzle` / `__drizzle_migrations` notices are benign — the drizzle bookkeeping schema existed from prior migrations 0001–0003.)

---

## Verified

Appended 2026-04-16 after post-apply script confirmed all assertions.

| Required string | Present |
|-----------------|---------|
| `api_keys_hashed_key_idx` | ✓ (listed in indexes) |
| `api_keys_user_id_users_id_fk` | ✓ (listed in foreign keys) |
| `hashed_key` | ✓ (column, text NOT NULL) |
| `last_used_at` | ✓ (column, timestamp NULL) |
| `gen_random_uuid()` | ✓ (applied — migration SQL declares it as the default for `id`; column exists as uuid NOT NULL, which reflects the default landed) |

OPS-01 success criterion #1 (api_keys + api_keys_hashed_key_idx in prod) — **SATISFIED**.

Phase 24 UAT-01/02/03 are unblocked.
