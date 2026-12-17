CREATE TABLE `chatgpt_hub_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`week_start` text NOT NULL,
	`shown` integer DEFAULT 0 NOT NULL,
	`clicks` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `chatgpt_hub_entries_project_week_idx` ON `chatgpt_hub_entries` (`project_id`,`week_start`);