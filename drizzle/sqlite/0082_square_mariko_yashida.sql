CREATE TABLE `project_wordpress_pages` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`wp_type` text NOT NULL,
	`wp_id` integer NOT NULL,
	`url` text NOT NULL,
	`title` text NOT NULL,
	`word_count` integer NOT NULL,
	`content_hash` text NOT NULL,
	`meta_title` text,
	`meta_description` text,
	`modified_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `project_wordpress_pages_item_uq` ON `project_wordpress_pages` (`project_id`,`wp_type`,`wp_id`);--> statement-breakpoint
CREATE TABLE `project_wordpress_sources` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`site_url` text NOT NULL,
	`last_synced_at` text,
	`last_error` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `project_wordpress_sources_project_uq` ON `project_wordpress_sources` (`project_id`);--> statement-breakpoint
ALTER TABLE `project_change_log` ADD `external_id` text;--> statement-breakpoint
CREATE UNIQUE INDEX `project_change_log_external_uq` ON `project_change_log` (`project_id`,`external_id`);