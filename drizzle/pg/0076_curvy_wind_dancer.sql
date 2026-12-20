CREATE TABLE "gbp_score_snapshots" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"location_name" text NOT NULL,
	"title" text NOT NULL,
	"day" text NOT NULL,
	"score" integer NOT NULL,
	"checks" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "gbp_score_snapshots" ADD CONSTRAINT "gbp_score_snapshots_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "gbp_score_snapshots_location_day_idx" ON "gbp_score_snapshots" USING btree ("project_id","location_name","day");