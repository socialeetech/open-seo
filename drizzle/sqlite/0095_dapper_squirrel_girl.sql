CREATE TABLE `channel_metrics` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`channel` text NOT NULL,
	`month` text NOT NULL,
	`views` integer,
	`clicks` integer,
	`items` integer,
	`issues` integer,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `channel_metrics_project_channel_month_idx` ON `channel_metrics` (`project_id`,`channel`,`month`);--> statement-breakpoint
CREATE TABLE `channel_profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`channel` text NOT NULL,
	`status` text NOT NULL,
	`account` text,
	`note` text,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `channel_profiles_project_channel_idx` ON `channel_profiles` (`project_id`,`channel`);