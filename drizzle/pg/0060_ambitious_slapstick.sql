CREATE TABLE "project_wordpress_pages" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"wp_type" text NOT NULL,
	"wp_id" integer NOT NULL,
	"url" text NOT NULL,
	"title" text NOT NULL,
	"word_count" integer NOT NULL,
	"content_hash" text NOT NULL,
	"meta_title" text,
	"meta_description" text,
	"modified_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project_wordpress_sources" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"site_url" text NOT NULL,
	"last_synced_at" text,
	"last_error" text,
	"created_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL
);
--> statement-breakpoint
ALTER TABLE "project_change_log" ADD COLUMN "external_id" text;--> statement-breakpoint
ALTER TABLE "project_wordpress_pages" ADD CONSTRAINT "project_wordpress_pages_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_wordpress_sources" ADD CONSTRAINT "project_wordpress_sources_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "project_wordpress_pages_item_uq" ON "project_wordpress_pages" USING btree ("project_id","wp_type","wp_id");--> statement-breakpoint
CREATE UNIQUE INDEX "project_wordpress_sources_project_uq" ON "project_wordpress_sources" USING btree ("project_id");--> statement-breakpoint
CREATE UNIQUE INDEX "project_change_log_external_uq" ON "project_change_log" USING btree ("project_id","external_id");