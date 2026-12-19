CREATE TABLE `ga4_history_pages` (
	`project_id` text NOT NULL,
	`day` text NOT NULL,
	`page` text NOT NULL,
	`sessions` integer NOT NULL,
	`engaged_sessions` integer NOT NULL,
	`key_events` integer NOT NULL,
	`engagement_seconds` real NOT NULL,
	PRIMARY KEY(`project_id`, `day`, `page`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `ga4_history_pages_page_idx` ON `ga4_history_pages` (`project_id`,`page`,`day`);--> statement-breakpoint
CREATE TABLE `gsc_history_pages` (
	`project_id` text NOT NULL,
	`day` text NOT NULL,
	`page` text NOT NULL,
	`clicks` integer NOT NULL,
	`impressions` integer NOT NULL,
	`position` real NOT NULL,
	PRIMARY KEY(`project_id`, `day`, `page`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `gsc_history_pages_page_idx` ON `gsc_history_pages` (`project_id`,`page`,`day`);--> statement-breakpoint
CREATE TABLE `gsc_history_queries` (
	`project_id` text NOT NULL,
	`day` text NOT NULL,
	`query` text NOT NULL,
	`clicks` integer NOT NULL,
	`impressions` integer NOT NULL,
	`position` real NOT NULL,
	PRIMARY KEY(`project_id`, `day`, `query`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `history_sync_state` (
	`project_id` text NOT NULL,
	`source` text NOT NULL,
	`oldest_day` text,
	`newest_day` text,
	`last_run_at` text,
	`last_error` text,
	PRIMARY KEY(`project_id`, `source`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `project_experiments` ADD `target_effect` real;--> statement-breakpoint
ALTER TABLE `project_experiments` ADD `value_per_conversion` real;--> statement-breakpoint
ALTER TABLE `project_experiments` ADD `baseline_json` text;--> statement-breakpoint
ALTER TABLE `project_experiments` ADD `readout_json` text;--> statement-breakpoint
ALTER TABLE `project_experiments` ADD `readout_at` text;