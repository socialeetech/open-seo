CREATE TABLE "channel_metrics" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"channel" text NOT NULL,
	"month" text NOT NULL,
	"views" integer,
	"clicks" integer,
	"items" integer,
	"issues" integer,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "channel_profiles" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"channel" text NOT NULL,
	"status" text NOT NULL,
	"account" text,
	"note" text,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "channel_metrics" ADD CONSTRAINT "channel_metrics_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "channel_profiles" ADD CONSTRAINT "channel_profiles_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "channel_metrics_project_channel_month_idx" ON "channel_metrics" USING btree ("project_id","channel","month");--> statement-breakpoint
CREATE UNIQUE INDEX "channel_profiles_project_channel_idx" ON "channel_profiles" USING btree ("project_id","channel");