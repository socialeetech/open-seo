CREATE TABLE `project_change_log` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`change_date` text NOT NULL,
	`url` text,
	`category` text NOT NULL,
	`summary` text NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `project_change_log_project_date_idx` ON `project_change_log` (`project_id`,`change_date`);--> statement-breakpoint
CREATE TABLE `project_experiment_pages` (
	`id` text PRIMARY KEY NOT NULL,
	`experiment_id` text NOT NULL,
	`url` text NOT NULL,
	`role` text NOT NULL,
	FOREIGN KEY (`experiment_id`) REFERENCES `project_experiments`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `project_experiment_pages_experiment_url_idx` ON `project_experiment_pages` (`experiment_id`,`url`);--> statement-breakpoint
CREATE TABLE `project_experiments` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`code` text NOT NULL,
	`hypothesis` text NOT NULL,
	`change` text NOT NULL,
	`metric` text NOT NULL,
	`window_days` integer NOT NULL,
	`decision_rule` text NOT NULL,
	`start_date` text,
	`status` text NOT NULL,
	`result` text,
	`created_by` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `project_experiments_project_code_idx` ON `project_experiments` (`project_id`,`code`);