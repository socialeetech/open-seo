CREATE TABLE "merchant_connections" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"merchant_id" text NOT NULL,
	"display_name" text,
	"connected_by_user_id" text NOT NULL,
	"google_account_id" text NOT NULL,
	"connected_account_email" text,
	"last_synced_at" text,
	"last_error" text,
	"created_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL,
	"updated_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL
);
--> statement-breakpoint
ALTER TABLE "merchant_connections" ADD CONSTRAINT "merchant_connections_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "merchant_connections" ADD CONSTRAINT "merchant_connections_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "merchant_connections_project_idx" ON "merchant_connections" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "merchant_connections_organization_idx" ON "merchant_connections" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "merchant_connections_synced_idx" ON "merchant_connections" USING btree ("last_synced_at");