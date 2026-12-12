CREATE TABLE "rank_serp_results" (
	"id" serial PRIMARY KEY NOT NULL,
	"config_id" text NOT NULL,
	"tracking_keyword_id" text NOT NULL,
	"device" text NOT NULL,
	"rank" integer NOT NULL,
	"domain" text NOT NULL,
	"url" text NOT NULL,
	"title" text,
	"checked_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL
);
--> statement-breakpoint
ALTER TABLE "rank_serp_results" ADD CONSTRAINT "rank_serp_results_config_id_rank_tracking_configs_id_fk" FOREIGN KEY ("config_id") REFERENCES "public"."rank_tracking_configs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "rank_serp_results_keyword_device_rank_idx" ON "rank_serp_results" USING btree ("tracking_keyword_id","device","rank");--> statement-breakpoint
CREATE INDEX "rank_serp_results_config_idx" ON "rank_serp_results" USING btree ("config_id");