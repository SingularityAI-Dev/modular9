-- SECURITY DEFINER functions, RLS Phase 2/3 (2026-08-25)
--
-- Three operations legitimately need to see across tenants, or before a
-- tenant is known, and can't use the withUserScope(userId, ...) session-var
-- pattern the rest of the app uses:
--   - resolve_api_key: how an API-key Bearer token's owning userId is
--     discovered in the first place (api_keys lookup by hash, pre-userId).
--   - resolve_webhook_trigger: how a webhook trigger's owning userId is
--     discovered (workflow_triggers lookup by id, pre-userId, HMAC-verified
--     by the caller before the result is trusted).
--   - reap_stale_runs: a cron sweep across every user's stuck execution_history
--     rows, cross-tenant by design, no userId to scope with at all.
--
-- Each function is SECURITY DEFINER (executes with the owner's privileges
-- regardless of caller) so modular9_app gets EXECUTE on exactly these three
-- narrow, auditable operations instead of a second bypass role or a
-- broadly-privileged connection sitting in app code.

CREATE OR REPLACE FUNCTION resolve_webhook_trigger(p_webhook_id uuid)
RETURNS TABLE (id uuid, workflow_id uuid, user_id uuid, config jsonb, enabled boolean)
LANGUAGE sql SECURITY DEFINER SET search_path = public
AS $$
  SELECT id, workflow_id, user_id, config, enabled
  FROM workflow_triggers
  WHERE id = p_webhook_id AND type = 'webhook' AND enabled = true;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION resolve_webhook_trigger(uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION resolve_webhook_trigger(uuid) TO modular9_app;
--> statement-breakpoint

-- Folds the existing SELECT-by-hash and the fire-and-forget lastUsedAt
-- update into one atomic UPDATE ... RETURNING. Returns hashed_key so the
-- caller's existing timingSafeEqual defense-in-depth check (M9-AUTH T-21-01)
-- is untouched.
CREATE OR REPLACE FUNCTION resolve_api_key(p_hash text)
RETURNS TABLE (id uuid, user_id uuid, hashed_key text)
LANGUAGE sql SECURITY DEFINER SET search_path = public
AS $$
  UPDATE api_keys SET last_used_at = now()
  WHERE hashed_key = p_hash
  RETURNING id, user_id, hashed_key;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION resolve_api_key(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION resolve_api_key(text) TO modular9_app;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION reap_stale_runs(p_stale_minutes integer)
RETURNS TABLE (id uuid)
LANGUAGE sql SECURITY DEFINER SET search_path = public
AS $$
  UPDATE execution_history
  SET status = 'failed',
      failure_reason = 'stale',
      completed_at = now(),
      error_message = coalesce(error_message, 'Reaped by stale-run sweeper')
  WHERE status = 'running'
    AND started_at < (now() - (p_stale_minutes || ' minutes')::interval)
  RETURNING id;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION reap_stale_runs(integer) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION reap_stale_runs(integer) TO modular9_app;
