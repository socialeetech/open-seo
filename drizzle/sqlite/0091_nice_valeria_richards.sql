CREATE TABLE `content_idea_signals` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`keyword` text NOT NULL,
	`source` text NOT NULL,
	`task_id` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`payload` text DEFAULT '{}' NOT NULL,
	`requested_at` text NOT NULL,
	`collected_at` text,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `content_idea_signals_project_keyword_source_idx` ON `content_idea_signals` (`project_id`,`keyword`,`source`);--> statement-breakpoint
CREATE INDEX `content_idea_signals_project_status_idx` ON `content_idea_signals` (`project_id`,`status`);