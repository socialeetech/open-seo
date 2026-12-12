CREATE TABLE "seo_plan_settings" (
	"project_id" text PRIMARY KEY NOT NULL,
	"priority_terms" text DEFAULT '[]' NOT NULL,
	"ignore_terms" text DEFAULT '[]' NOT NULL,
	"updated_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL
);
--> statement-breakpoint
ALTER TABLE "seo_plan_settings" ADD CONSTRAINT "seo_plan_settings_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;