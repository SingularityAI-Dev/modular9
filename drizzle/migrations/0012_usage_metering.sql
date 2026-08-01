-- Usage metering foundation (P4, 2026-08-01)
-- 1. Plan id per account. Values are resolved through src/lib/billing/plans.ts;
--    an unknown or null value falls back to the default plan, so this column
--    can never lock an account out by itself.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "plan" text NOT NULL DEFAULT 'beta';--> statement-breakpoint
-- 2. Period usage aggregates SUM(token_used) for one user over a date range.
--    Without this index that query is a full scan of execution_history, and it
--    runs at every execution start.
CREATE INDEX IF NOT EXISTS "execution_history_user_id_created_at_idx" ON "execution_history" ("user_id","created_at");
