CREATE TABLE "project_change_log" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"change_date" text NOT NULL,
	"url" text,
	"category" text NOT NULL,
	"summary" text NOT NULL,
	"created_by" text NOT NULL,
	"created_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project_experiment_pages" (
	"id" text PRIMARY KEY NOT NULL,
	"experiment_id" text NOT NULL,
	"url" text NOT NULL,
	"role" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project_experiments" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"code" text NOT NULL,
	"hypothesis" text NOT NULL,
	"change" text NOT NULL,
	"metric" text NOT NULL,
	"window_days" integer NOT NULL,
	"decision_rule" text NOT NULL,
	"start_date" text,
	"status" text NOT NULL,
	"result" text,
	"created_by" text NOT NULL,
	"created_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL,
	"updated_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL
);
--> statement-breakpoint
ALTER TABLE "project_change_log" ADD CONSTRAINT "project_change_log_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_experiment_pages" ADD CONSTRAINT "project_experiment_pages_experiment_id_project_experiments_id_fk" FOREIGN KEY ("experiment_id") REFERENCES "public"."project_experiments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_experiments" ADD CONSTRAINT "project_experiments_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "project_change_log_project_date_idx" ON "project_change_log" USING btree ("project_id","change_date");--> statement-breakpoint
CREATE UNIQUE INDEX "project_experiment_pages_experiment_url_idx" ON "project_experiment_pages" USING btree ("experiment_id","url");--> statement-breakpoint
CREATE UNIQUE INDEX "project_experiments_project_code_idx" ON "project_experiments" USING btree ("project_id","code");