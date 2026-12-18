CREATE TABLE `seo_targets` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`metric` text NOT NULL,
	`target` integer NOT NULL,
	`start_value` integer,
	`due_date` text,
	`created_on` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `seo_targets_project_idx` ON `seo_targets` (`project_id`);