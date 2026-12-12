CREATE TABLE "seo_task_snapshots" (
	"project_id" text NOT NULL,
	"day" text NOT NULL,
	"open" integer NOT NULL,
	"doing" integer NOT NULL,
	"done" integer NOT NULL,
	"potential_clicks" integer DEFAULT 0 NOT NULL,
	"by_category" text DEFAULT '{}' NOT NULL,
	"gsc_clicks" integer,
	"gsc_impressions" integer,
	"gsc_position" text
);
--> statement-breakpoint
CREATE TABLE "seo_tasks" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"key" text NOT NULL,
	"category" text NOT NULL,
	"type" text NOT NULL,
	"source" text NOT NULL,
	"title" text NOT NULL,
	"detail" text NOT NULL,
	"steps" text DEFAULT '[]' NOT NULL,
	"evidence" text DEFAULT '[]' NOT NULL,
	"expect" text DEFAULT '' NOT NULL,
	"url" text,
	"query" text,
	"priority" integer DEFAULT 0 NOT NULL,
	"est_clicks" integer,
	"status" text DEFAULT 'open' NOT NULL,
	"auto_resolved" integer DEFAULT 0 NOT NULL,
	"baseline" text,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL,
	"last_seen_at" text NOT NULL,
	"done_at" text
);
--> statement-breakpoint
ALTER TABLE "seo_task_snapshots" ADD CONSTRAINT "seo_task_snapshots_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo_tasks" ADD CONSTRAINT "seo_tasks_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "seo_task_snapshots_project_day_uq" ON "seo_task_snapshots" USING btree ("project_id","day");--> statement-breakpoint
CREATE UNIQUE INDEX "seo_tasks_project_key_uq" ON "seo_tasks" USING btree ("project_id","key");--> statement-breakpoint
CREATE INDEX "seo_tasks_project_status_idx" ON "seo_tasks" USING btree ("project_id","status");