-- RLS hardening (2026-09-02): make the session-scope read NULL-safe.
--
-- 0013 read the scope as current_setting('app.user_id', true)::uuid and its
-- header claimed an unscoped query "sees zero rows, never someone else's rows".
-- That is only true on a connection where the GUC was NEVER set. set_config(...,
-- true) is transaction-local, so after that transaction commits the parameter
-- still EXISTS on the connection with an empty-string value. postgres.js pools
-- connections, so the next unscoped query on a reused connection evaluates
-- ''::uuid and raises 22P02 "invalid input syntax for type uuid" instead of
-- filtering, a 500 where the design promised a silent zero-row result.
--
-- Reproduced 2026-09-02 on the local pgvector/pg16 instance:
--   BEGIN; SELECT set_config('app.user_id','<uuid>',true); COMMIT;
--   SELECT count(*) FROM encrypted_credentials;  -- ERROR: 22P02
--
-- NULLIF(..., '') restores the documented behaviour: unset OR reset both read
-- as NULL, `user_id = NULL` is NULL, and the row is filtered out. Isolation is
-- unchanged, this only converts a crash into the deny-by-filter it claimed.

DROP POLICY "workflows_isolation" ON "workflows";--> statement-breakpoint
CREATE POLICY "workflows_isolation" ON "workflows"
  USING ("user_id" = NULLIF(current_setting('app.user_id', true), '')::uuid)
  WITH CHECK ("user_id" = NULLIF(current_setting('app.user_id', true), '')::uuid);--> statement-breakpoint

DROP POLICY "execution_history_isolation" ON "execution_history";--> statement-breakpoint
CREATE POLICY "execution_history_isolation" ON "execution_history"
  USING ("user_id" = NULLIF(current_setting('app.user_id', true), '')::uuid)
  WITH CHECK ("user_id" = NULLIF(current_setting('app.user_id', true), '')::uuid);--> statement-breakpoint

DROP POLICY "encrypted_credentials_isolation" ON "encrypted_credentials";--> statement-breakpoint
CREATE POLICY "encrypted_credentials_isolation" ON "encrypted_credentials"
  USING ("user_id" = NULLIF(current_setting('app.user_id', true), '')::uuid)
  WITH CHECK ("user_id" = NULLIF(current_setting('app.user_id', true), '')::uuid);--> statement-breakpoint

DROP POLICY "knowledge_bases_isolation" ON "knowledge_bases";--> statement-breakpoint
CREATE POLICY "knowledge_bases_isolation" ON "knowledge_bases"
  USING ("user_id" = NULLIF(current_setting('app.user_id', true), '')::uuid)
  WITH CHECK ("user_id" = NULLIF(current_setting('app.user_id', true), '')::uuid);--> statement-breakpoint

DROP POLICY "kb_documents_isolation" ON "kb_documents";--> statement-breakpoint
CREATE POLICY "kb_documents_isolation" ON "kb_documents"
  USING ("user_id" = NULLIF(current_setting('app.user_id', true), '')::uuid)
  WITH CHECK ("user_id" = NULLIF(current_setting('app.user_id', true), '')::uuid);--> statement-breakpoint

DROP POLICY "workflow_triggers_isolation" ON "workflow_triggers";--> statement-breakpoint
CREATE POLICY "workflow_triggers_isolation" ON "workflow_triggers"
  USING ("user_id" = NULLIF(current_setting('app.user_id', true), '')::uuid)
  WITH CHECK ("user_id" = NULLIF(current_setting('app.user_id', true), '')::uuid);--> statement-breakpoint

DROP POLICY "api_keys_isolation" ON "api_keys";--> statement-breakpoint
CREATE POLICY "api_keys_isolation" ON "api_keys"
  USING ("user_id" = NULLIF(current_setting('app.user_id', true), '')::uuid)
  WITH CHECK ("user_id" = NULLIF(current_setting('app.user_id', true), '')::uuid);--> statement-breakpoint

DROP POLICY "knowledge_chunks_isolation" ON "knowledge_chunks";--> statement-breakpoint
CREATE POLICY "knowledge_chunks_isolation" ON "knowledge_chunks"
  USING ("knowledge_base_id" IN (
    SELECT "id" FROM "knowledge_bases" WHERE "user_id" = NULLIF(current_setting('app.user_id', true), '')::uuid
  ))
  WITH CHECK ("knowledge_base_id" IN (
    SELECT "id" FROM "knowledge_bases" WHERE "user_id" = NULLIF(current_setting('app.user_id', true), '')::uuid
  ));
