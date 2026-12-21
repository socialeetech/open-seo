CREATE TABLE "page_score_schedules" (
	"project_id" text PRIMARY KEY NOT NULL,
	"frequency" text NOT NULL,
	"cycle_key" text,
	"done" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "page_score_snapshots" (
	"project_id" text NOT NULL,
	"day" text NOT NULL,
	"page" text NOT NULL,
	"url" text NOT NULL,
	"title" text NOT NULL,
	"score" integer NOT NULL,
	"checks" text NOT NULL,
	CONSTRAINT "page_score_snapshots_project_id_day_page_pk" PRIMARY KEY("project_id","day","page")
);
--> statement-breakpoint
ALTER TABLE "page_score_schedules" ADD CONSTRAINT "page_score_schedules_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "page_score_snapshots" ADD CONSTRAINT "page_score_snapshots_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "page_score_snapshots_page_idx" ON "page_score_snapshots" USING btree ("project_id","page","day");