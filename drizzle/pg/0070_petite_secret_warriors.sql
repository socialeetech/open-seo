CREATE TABLE "pagespeed_runs" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"url" text NOT NULL,
	"strategy" text NOT NULL,
	"score" integer,
	"lcp_ms" integer,
	"fcp_ms" integer,
	"tbt_ms" integer,
	"cls_milli" integer,
	"field_lcp_ms" integer,
	"field_inp_ms" integer,
	"field_cls_milli" integer,
	"opportunities" text DEFAULT '[]' NOT NULL,
	"checked_at" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "pagespeed_runs" ADD CONSTRAINT "pagespeed_runs_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pagespeed_runs_project_url_idx" ON "pagespeed_runs" USING btree ("project_id","url","strategy","checked_at");