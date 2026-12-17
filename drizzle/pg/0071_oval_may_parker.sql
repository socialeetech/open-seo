CREATE TABLE "chatgpt_hub_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"week_start" text NOT NULL,
	"shown" integer DEFAULT 0 NOT NULL,
	"clicks" integer DEFAULT 0 NOT NULL,
	"created_at" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "chatgpt_hub_entries" ADD CONSTRAINT "chatgpt_hub_entries_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "chatgpt_hub_entries_project_week_idx" ON "chatgpt_hub_entries" USING btree ("project_id","week_start");