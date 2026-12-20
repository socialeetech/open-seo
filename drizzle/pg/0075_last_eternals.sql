CREATE TABLE "ga4_extra_properties" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"property_id" text NOT NULL,
	"property_display_name" text NOT NULL,
	"connected_by_user_id" text NOT NULL,
	"ga4_account_id" text NOT NULL,
	"created_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gbp_extra_locations" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"connected_by_user_id" text NOT NULL,
	"google_account_id" text NOT NULL,
	"account_name" text NOT NULL,
	"location_name" text NOT NULL,
	"title" text NOT NULL,
	"created_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ga4_extra_properties" ADD CONSTRAINT "ga4_extra_properties_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ga4_extra_properties" ADD CONSTRAINT "ga4_extra_properties_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gbp_extra_locations" ADD CONSTRAINT "gbp_extra_locations_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ga4_extra_properties_project_property_idx" ON "ga4_extra_properties" USING btree ("project_id","property_id");--> statement-breakpoint
CREATE INDEX "ga4_extra_properties_organization_idx" ON "ga4_extra_properties" USING btree ("organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "gbp_extra_locations_project_location_idx" ON "gbp_extra_locations" USING btree ("project_id","location_name");