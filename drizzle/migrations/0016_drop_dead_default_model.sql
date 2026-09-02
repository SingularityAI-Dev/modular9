-- 2026-09-02: users.default_model carried a column default of
-- 'nvidia/llama-3.3-nemotron-super-49b-v1', which NIM retired on 2026-08-26
-- (HTTP 410 "end of life"). Every tenant who never chose a model was therefore
-- executing against a corpse. Drop the default so NULL means "resolve from the
-- tenant's live catalog" (src/lib/execution/agent-runner.ts, resolveNodeModel),
-- and clear rows still holding the dead value so they take that path too.
ALTER TABLE "users" ALTER COLUMN "default_model" DROP DEFAULT;--> statement-breakpoint
UPDATE "users" SET "default_model" = NULL WHERE "default_model" = 'nvidia/llama-3.3-nemotron-super-49b-v1';
