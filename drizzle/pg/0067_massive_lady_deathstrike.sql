CREATE TABLE "local_citations" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"tracker_id" text NOT NULL,
	"directory" text NOT NULL,
	"status" text NOT NULL,
	"listing_url" text,
	"name_shown" text,
	"address_shown" text,
	"phone_shown" text,
	"notes" text,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "local_intel_settings" (
	"tracker_id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"business_type" text,
	"phone" text,
	"website" text,
	"service_areas" text DEFAULT '[]' NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "local_citations" ADD CONSTRAINT "local_citations_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "local_citations" ADD CONSTRAINT "local_citations_tracker_id_local_rank_trackers_id_fk" FOREIGN KEY ("tracker_id") REFERENCES "public"."local_rank_trackers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "local_intel_settings" ADD CONSTRAINT "local_intel_settings_tracker_id_local_rank_trackers_id_fk" FOREIGN KEY ("tracker_id") REFERENCES "public"."local_rank_trackers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "local_intel_settings" ADD CONSTRAINT "local_intel_settings_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "local_citations_tracker_directory_idx" ON "local_citations" USING btree ("tracker_id","directory");--> statement-breakpoint
CREATE INDEX "local_citations_project_idx" ON "local_citations" USING btree ("project_id");