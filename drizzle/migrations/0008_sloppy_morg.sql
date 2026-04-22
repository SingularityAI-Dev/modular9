ALTER TABLE "execution_history" ADD COLUMN "summary" text;--> statement-breakpoint
ALTER TABLE "execution_history" ADD COLUMN "summary_generated_at" timestamp;--> statement-breakpoint
ALTER TABLE "execution_history" ADD COLUMN "summary_tokens" integer;