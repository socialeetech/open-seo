CREATE TABLE "gsc_extra_properties" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"site_url" text NOT NULL,
	"platform" text,
	"platform_handle" text,
	"connected_by_user_id" text NOT NULL,
	"gsc_account_id" text,
	"connected_account_email" text,
	"created_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL
);
--> statement-breakpoint
ALTER TABLE "gsc_extra_properties" ADD CONSTRAINT "gsc_extra_properties_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gsc_extra_properties" ADD CONSTRAINT "gsc_extra_properties_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "gsc_extra_properties_project_site_idx" ON "gsc_extra_properties" USING btree ("project_id","site_url");--> statement-breakpoint
CREATE INDEX "gsc_extra_properties_organization_idx" ON "gsc_extra_properties" USING btree ("organization_id");