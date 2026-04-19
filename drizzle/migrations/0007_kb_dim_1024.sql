DELETE FROM "knowledge_chunks";
--> statement-breakpoint
ALTER TABLE "knowledge_chunks" DROP COLUMN "embedding";
--> statement-breakpoint
ALTER TABLE "knowledge_chunks" ADD COLUMN "embedding" vector(1024) NOT NULL;
--> statement-breakpoint
ALTER TABLE "knowledge_bases" ADD COLUMN "document_count" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "knowledge_bases" ADD COLUMN "last_ingested_at" timestamp;
