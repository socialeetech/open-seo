CREATE TABLE "project_branches" (
	"project_id" text PRIMARY KEY NOT NULL,
	"parent_project_id" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "seo_tasks" ADD COLUMN "assignee" text;--> statement-breakpoint
ALTER TABLE "seo_tasks" ADD COLUMN "due_date" text;--> statement-breakpoint
ALTER TABLE "seo_tasks" ADD COLUMN "proposal" text;--> statement-breakpoint
ALTER TABLE "seo_tasks" ADD COLUMN "approval" text;--> statement-breakpoint
ALTER TABLE "seo_tasks" ADD COLUMN "draft_url" text;--> statement-breakpoint
ALTER TABLE "project_branches" ADD CONSTRAINT "project_branches_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_branches" ADD CONSTRAINT "project_branches_parent_project_id_projects_id_fk" FOREIGN KEY ("parent_project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "project_branches_parent_idx" ON "project_branches" USING btree ("parent_project_id");