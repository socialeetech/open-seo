CREATE TABLE "gbp_score_schedules" (
	"project_id" text PRIMARY KEY NOT NULL,
	"frequency" text NOT NULL,
	"cycle_key" text,
	"cursor" integer DEFAULT 0 NOT NULL,
	"done" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "gbp_score_schedules" ADD CONSTRAINT "gbp_score_schedules_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;