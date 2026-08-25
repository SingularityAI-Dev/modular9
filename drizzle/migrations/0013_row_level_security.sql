-- Row-Level Security, Phase 1 (2026-08-24)
-- Adds a database-level backstop for multi-tenant isolation, on top of the
-- existing application-level userId filters (kept in place — RLS here is
-- defense-in-depth, not a replacement).
--
-- Session scoping: app code calls set_config('app.user_id', <uuid>, true)
-- inside a transaction before querying (see src/lib/db/scoped.ts). Policies
-- read that value via current_setting('app.user_id', true), which returns
-- NULL when unset — user_id = NULL evaluates to NULL, so an unscoped query
-- (or a call site not yet migrated to the scoping helper) is denied by
-- filtering, i.e. it sees zero rows, never someone else's rows.
--
-- FORCE ROW LEVEL SECURITY is mandatory, not optional: the app's Postgres
-- role (modular9) owns every table below, and table owners bypass RLS by
-- default even when policies exist. Without FORCE, this migration is a
-- no-op.
--
-- Excluded from this migration: users, accounts, sessions,
-- verification_tokens. These are Auth.js-managed tables queried by the
-- DrizzleAdapter during login/account-linking, before any session exists —
-- there is no app.user_id to set at that point. They are never queried by
-- an attacker-controlled second user's id (adapter queries are always by
-- PK or provider-tuple), and src/__tests__/security/access-control.test.ts
-- already statically verifies every route has an auth gate.

ALTER TABLE "workflows" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "workflows" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "workflows_isolation" ON "workflows"
  USING ("user_id" = current_setting('app.user_id', true)::uuid)
  WITH CHECK ("user_id" = current_setting('app.user_id', true)::uuid);--> statement-breakpoint

ALTER TABLE "execution_history" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "execution_history" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "execution_history_isolation" ON "execution_history"
  USING ("user_id" = current_setting('app.user_id', true)::uuid)
  WITH CHECK ("user_id" = current_setting('app.user_id', true)::uuid);--> statement-breakpoint

ALTER TABLE "encrypted_credentials" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "encrypted_credentials" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "encrypted_credentials_isolation" ON "encrypted_credentials"
  USING ("user_id" = current_setting('app.user_id', true)::uuid)
  WITH CHECK ("user_id" = current_setting('app.user_id', true)::uuid);--> statement-breakpoint

ALTER TABLE "knowledge_bases" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "knowledge_bases" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "knowledge_bases_isolation" ON "knowledge_bases"
  USING ("user_id" = current_setting('app.user_id', true)::uuid)
  WITH CHECK ("user_id" = current_setting('app.user_id', true)::uuid);--> statement-breakpoint

ALTER TABLE "kb_documents" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "kb_documents" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "kb_documents_isolation" ON "kb_documents"
  USING ("user_id" = current_setting('app.user_id', true)::uuid)
  WITH CHECK ("user_id" = current_setting('app.user_id', true)::uuid);--> statement-breakpoint

ALTER TABLE "workflow_triggers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "workflow_triggers" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "workflow_triggers_isolation" ON "workflow_triggers"
  USING ("user_id" = current_setting('app.user_id', true)::uuid)
  WITH CHECK ("user_id" = current_setting('app.user_id', true)::uuid);--> statement-breakpoint

ALTER TABLE "api_keys" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "api_keys" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "api_keys_isolation" ON "api_keys"
  USING ("user_id" = current_setting('app.user_id', true)::uuid)
  WITH CHECK ("user_id" = current_setting('app.user_id', true)::uuid);--> statement-breakpoint

-- knowledge_chunks has no user_id column of its own — ownership is only
-- reachable via knowledge_base_id -> knowledge_bases.user_id.
ALTER TABLE "knowledge_chunks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "knowledge_chunks" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "knowledge_chunks_isolation" ON "knowledge_chunks"
  USING ("knowledge_base_id" IN (
    SELECT "id" FROM "knowledge_bases" WHERE "user_id" = current_setting('app.user_id', true)::uuid
  ))
  WITH CHECK ("knowledge_base_id" IN (
    SELECT "id" FROM "knowledge_bases" WHERE "user_id" = current_setting('app.user_id', true)::uuid
  ));
