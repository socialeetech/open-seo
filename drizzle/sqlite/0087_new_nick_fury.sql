CREATE TABLE `seo_plan_settings` (
	`project_id` text PRIMARY KEY NOT NULL,
	`priority_terms` text DEFAULT '[]' NOT NULL,
	`ignore_terms` text DEFAULT '[]' NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
