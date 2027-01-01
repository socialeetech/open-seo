CREATE TABLE "cro_clarity_days" (
	"project_id" text NOT NULL,
	"day" text NOT NULL,
	"page" text NOT NULL,
	"device" text NOT NULL,
	"sessions" integer NOT NULL,
	"dead" double precision NOT NULL,
	"rage" double precision NOT NULL,
	"quick_back" double precision NOT NULL,
	"script_error" double precision NOT NULL,
	"scroll_depth" double precision,
	CONSTRAINT "cro_clarity_days_project_id_day_page_device_pk" PRIMARY KEY("project_id","day","page","device")
);
--> statement-breakpoint
CREATE TABLE "cro_rival_pages" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"own_page" text NOT NULL,
	"url" text NOT NULL,
	"offer" text,
	"error" text,
	"read_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cro_settings" (
	"project_id" text PRIMARY KEY NOT NULL,
	"site_type" text,
	"goal_event" text,
	"measurement_id" text,
	"clarity_token" text,
	"clarity_synced_day" text,
	"clarity_error" text
);
--> statement-breakpoint
ALTER TABLE "cro_clarity_days" ADD CONSTRAINT "cro_clarity_days_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cro_rival_pages" ADD CONSTRAINT "cro_rival_pages_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cro_settings" ADD CONSTRAINT "cro_settings_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cro_rival_pages_uq" ON "cro_rival_pages" USING btree ("project_id","own_page","url");