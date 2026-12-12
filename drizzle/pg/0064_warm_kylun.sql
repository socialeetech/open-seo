CREATE TABLE "gbp_links" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"tracker_id" text NOT NULL,
	"connected_by_user_id" text NOT NULL,
	"google_account_id" text NOT NULL,
	"account_name" text NOT NULL,
	"location_name" text NOT NULL,
	"title" text NOT NULL,
	"created_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL
);
--> statement-breakpoint
DROP INDEX "account_google_grant_owner_idx";--> statement-breakpoint
ALTER TABLE "gbp_links" ADD CONSTRAINT "gbp_links_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gbp_links" ADD CONSTRAINT "gbp_links_tracker_id_local_rank_trackers_id_fk" FOREIGN KEY ("tracker_id") REFERENCES "public"."local_rank_trackers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "gbp_links_tracker_idx" ON "gbp_links" USING btree ("tracker_id");--> statement-breakpoint
CREATE INDEX "gbp_links_project_idx" ON "gbp_links" USING btree ("project_id");--> statement-breakpoint
CREATE UNIQUE INDEX "account_google_grant_owner_idx" ON "account" USING btree ("user_id","provider_id","account_id") WHERE "account"."provider_id" in ('google-search-console', 'google-analytics', 'google-business-profile');