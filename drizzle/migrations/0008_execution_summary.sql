-- Phase 31: Workflow-level summary columns (WFS-01). Additive, nullable, no backfill.
ALTER TABLE "execution_history" ADD COLUMN "summary" text;
--> statement-breakpoint
ALTER TABLE "execution_history" ADD COLUMN "summary_generated_at" timestamp;
--> statement-breakpoint
ALTER TABLE "execution_history" ADD COLUMN "summary_tokens" integer;
