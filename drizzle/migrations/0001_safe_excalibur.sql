CREATE TABLE "workflow_triggers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workflow_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"type" text NOT NULL,
	"config" jsonb NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "execution_history" ADD COLUMN "source" text DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE "execution_history" ADD COLUMN "token_ceiling" integer;--> statement-breakpoint
ALTER TABLE "execution_history" ADD COLUMN "token_used" integer DEFAULT 0;--> statement-breakpoint
ALTER TABLE "execution_history" ADD COLUMN "node_logs" jsonb;--> statement-breakpoint
ALTER TABLE "execution_history" ADD COLUMN "error_message" text;--> statement-breakpoint
ALTER TABLE "workflows" ADD COLUMN "token_ceiling" integer DEFAULT 100000;--> statement-breakpoint
ALTER TABLE "workflows" ADD COLUMN "timeout_minutes" integer DEFAULT 5;--> statement-breakpoint
ALTER TABLE "workflow_triggers" ADD CONSTRAINT "workflow_triggers_workflow_id_workflows_id_fk" FOREIGN KEY ("workflow_id") REFERENCES "public"."workflows"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflow_triggers" ADD CONSTRAINT "workflow_triggers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;