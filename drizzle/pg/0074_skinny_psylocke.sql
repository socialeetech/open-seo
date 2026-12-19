CREATE TABLE "ga4_history_pages" (
	"project_id" text NOT NULL,
	"day" text NOT NULL,
	"page" text NOT NULL,
	"sessions" integer NOT NULL,
	"engaged_sessions" integer NOT NULL,
	"key_events" integer NOT NULL,
	"engagement_seconds" double precision NOT NULL,
	CONSTRAINT "ga4_history_pages_project_id_day_page_pk" PRIMARY KEY("project_id","day","page")
);
--> statement-breakpoint
CREATE TABLE "gsc_history_pages" (
	"project_id" text NOT NULL,
	"day" text NOT NULL,
	"page" text NOT NULL,
	"clicks" integer NOT NULL,
	"impressions" integer NOT NULL,
	"position" double precision NOT NULL,
	CONSTRAINT "gsc_history_pages_project_id_day_page_pk" PRIMARY KEY("project_id","day","page")
);
--> statement-breakpoint
CREATE TABLE "gsc_history_queries" (
	"project_id" text NOT NULL,
	"day" text NOT NULL,
	"query" text NOT NULL,
	"clicks" integer NOT NULL,
	"impressions" integer NOT NULL,
	"position" double precision NOT NULL,
	CONSTRAINT "gsc_history_queries_project_id_day_query_pk" PRIMARY KEY("project_id","day","query")
);
--> statement-breakpoint
CREATE TABLE "history_sync_state" (
	"project_id" text NOT NULL,
	"source" text NOT NULL,
	"oldest_day" text,
	"newest_day" text,
	"last_run_at" text,
	"last_error" text,
	CONSTRAINT "history_sync_state_project_id_source_pk" PRIMARY KEY("project_id","source")
);
--> statement-breakpoint
ALTER TABLE "project_experiments" ADD COLUMN "target_effect" double precision;--> statement-breakpoint
ALTER TABLE "project_experiments" ADD COLUMN "value_per_conversion" double precision;--> statement-breakpoint
ALTER TABLE "project_experiments" ADD COLUMN "baseline_json" text;--> statement-breakpoint
ALTER TABLE "project_experiments" ADD COLUMN "readout_json" text;--> statement-breakpoint
ALTER TABLE "project_experiments" ADD COLUMN "readout_at" text;--> statement-breakpoint
ALTER TABLE "ga4_history_pages" ADD CONSTRAINT "ga4_history_pages_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gsc_history_pages" ADD CONSTRAINT "gsc_history_pages_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gsc_history_queries" ADD CONSTRAINT "gsc_history_queries_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "history_sync_state" ADD CONSTRAINT "history_sync_state_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ga4_history_pages_page_idx" ON "ga4_history_pages" USING btree ("project_id","page","day");--> statement-breakpoint
CREATE INDEX "gsc_history_pages_page_idx" ON "gsc_history_pages" USING btree ("project_id","page","day");