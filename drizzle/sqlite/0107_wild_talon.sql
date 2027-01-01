CREATE TABLE `cro_clarity_days` (
	`project_id` text NOT NULL,
	`day` text NOT NULL,
	`page` text NOT NULL,
	`device` text NOT NULL,
	`sessions` integer NOT NULL,
	`dead` real NOT NULL,
	`rage` real NOT NULL,
	`quick_back` real NOT NULL,
	`script_error` real NOT NULL,
	`scroll_depth` real,
	PRIMARY KEY(`project_id`, `day`, `page`, `device`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `cro_rival_pages` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`own_page` text NOT NULL,
	`url` text NOT NULL,
	`offer` text,
	`error` text,
	`read_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cro_rival_pages_uq` ON `cro_rival_pages` (`project_id`,`own_page`,`url`);--> statement-breakpoint
CREATE TABLE `cro_settings` (
	`project_id` text PRIMARY KEY NOT NULL,
	`site_type` text,
	`goal_event` text,
	`measurement_id` text,
	`clarity_token` text,
	`clarity_synced_day` text,
	`clarity_error` text,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
