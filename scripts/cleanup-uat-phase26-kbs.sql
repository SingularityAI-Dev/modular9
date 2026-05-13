-- Phase 28.1 T4: delete stale UAT-Phase26-* knowledge bases from production
--
-- Cascade chain (verified via 28.1-RESEARCH.md and drizzle/migrations/0003, 0009, 0010):
--   DELETE FROM knowledge_bases WHERE name LIKE 'UAT-Phase26-%'
--     -> cascades to kb_documents (kb_id FK ON DELETE CASCADE, migration 0009)
--     -> cascades to knowledge_chunks via knowledge_base_id FK (migration 0003)
--        AND via document_id FK (migration 0010, transitive through kb_documents)
--
-- Idempotent: a second run shows BEFORE: 0 and AFTER: 0.
--
-- Execute manually against prod via psql or the Neon console.
-- Capture stdout and paste into .planning/phases/28.1-.../28.1-SUMMARY.md.

BEGIN;

-- Pre-delete audit: confirm exactly the expected number of target rows.
-- Per CONTEXT.md the user has confirmed 10 such rows in prod.
SELECT count(*) AS before_count FROM knowledge_bases WHERE name LIKE 'UAT-Phase26-%';

-- Show the exact names being deleted so SUMMARY captures the removed set.
SELECT name, created_at FROM knowledge_bases WHERE name LIKE 'UAT-Phase26-%' ORDER BY created_at;

-- Delete — cascades to kb_documents AND knowledge_chunks automatically.
DELETE FROM knowledge_bases WHERE name LIKE 'UAT-Phase26-%';

-- Post-delete confirmation.
SELECT count(*) AS after_count FROM knowledge_bases WHERE name LIKE 'UAT-Phase26-%';

COMMIT;
