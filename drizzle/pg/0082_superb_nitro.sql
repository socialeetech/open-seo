CREATE TABLE "bing_merchant_connections" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"store_id" text NOT NULL,
	"customer_id" text,
	"account_id" text,
	"refresh_token" text NOT NULL,
	"connected_by_user_id" text NOT NULL,
	"approved" integer,
	"pending" integer,
	"expiring" integer,
	"rejected" integer,
	"last_synced_at" text,
	"last_error" text,
	"created_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL,
	"updated_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL
);
--> statement-breakpoint
ALTER TABLE "bing_merchant_connections" ADD CONSTRAINT "bing_merchant_connections_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bing_merchant_connections" ADD CONSTRAINT "bing_merchant_connections_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "bing_merchant_connections_project_idx" ON "bing_merchant_connections" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "bing_merchant_connections_organization_idx" ON "bing_merchant_connections" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "bing_merchant_connections_synced_idx" ON "bing_merchant_connections" USING btree ("last_synced_at");