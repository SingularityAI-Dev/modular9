CREATE TABLE "kb_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kb_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"source_ref" text NOT NULL,
	"source_type" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"chunk_count" integer,
	"error_message" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"indexed_at" timestamp
);
--> statement-breakpoint
ALTER TABLE "kb_documents" ADD CONSTRAINT "kb_documents_status_check" CHECK ("status" IN ('queued', 'processing', 'indexed', 'failed'));--> statement-breakpoint
ALTER TABLE "kb_documents" ADD CONSTRAINT "kb_documents_kb_id_knowledge_bases_id_fk" FOREIGN KEY ("kb_id") REFERENCES "public"."knowledge_bases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kb_documents" ADD CONSTRAINT "kb_documents_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "kb_documents_kb_id_status_idx" ON "kb_documents" USING btree ("kb_id","status");--> statement-breakpoint
CREATE INDEX "kb_documents_user_id_created_at_idx" ON "kb_documents" USING btree ("user_id","created_at");