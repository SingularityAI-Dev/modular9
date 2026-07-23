-- Hot-path indexes (audit 2026-07-22, Phase 9 hygiene)
-- 1. workflows listed by user on every canvas sidebar load
CREATE INDEX IF NOT EXISTS "workflows_user_id_idx" ON "workflows" ("user_id");--> statement-breakpoint
-- 2. reaper scans execution_history by (status, started_at) for stale runs
CREATE INDEX IF NOT EXISTS "execution_history_status_started_at_idx" ON "execution_history" ("status","started_at");--> statement-breakpoint
-- 3. KB retrieval orders by cosine distance (<=>); without an ANN index every
--    query is an exact scan over all chunks. HNSW matches the retriever's
--    vector_cosine_ops usage and needs no list tuning as data grows.
CREATE INDEX IF NOT EXISTS "knowledge_chunks_embedding_hnsw_idx" ON "knowledge_chunks" USING hnsw ("embedding" vector_cosine_ops);
