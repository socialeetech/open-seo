CREATE TABLE "seo_targets" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"metric" text NOT NULL,
	"target" integer NOT NULL,
	"start_value" integer,
	"due_date" text,
	"created_on" text NOT NULL,
	"created_at" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "seo_targets" ADD CONSTRAINT "seo_targets_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "seo_targets_project_idx" ON "seo_targets" USING btree ("project_id");