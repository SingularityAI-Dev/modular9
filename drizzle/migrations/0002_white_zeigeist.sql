ALTER TABLE "users" ALTER COLUMN "default_model" SET DEFAULT 'meta/llama-3.3-70b-instruct';--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "jurisdiction" text;