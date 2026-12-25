CREATE TABLE `project_branches` (
	`project_id` text PRIMARY KEY NOT NULL,
	`parent_project_id` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`parent_project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `project_branches_parent_idx` ON `project_branches` (`parent_project_id`);--> statement-breakpoint
ALTER TABLE `seo_tasks` ADD `assignee` text;--> statement-breakpoint
ALTER TABLE `seo_tasks` ADD `due_date` text;--> statement-breakpoint
ALTER TABLE `seo_tasks` ADD `proposal` text;--> statement-breakpoint
ALTER TABLE `seo_tasks` ADD `approval` text;--> statement-breakpoint
ALTER TABLE `seo_tasks` ADD `draft_url` text;