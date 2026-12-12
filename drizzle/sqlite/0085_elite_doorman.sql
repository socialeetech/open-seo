CREATE TABLE `rank_serp_results` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`config_id` text NOT NULL,
	`tracking_keyword_id` text NOT NULL,
	`device` text NOT NULL,
	`rank` integer NOT NULL,
	`domain` text NOT NULL,
	`url` text NOT NULL,
	`title` text,
	`checked_at` text DEFAULT (current_timestamp) NOT NULL,
	FOREIGN KEY (`config_id`) REFERENCES `rank_tracking_configs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `rank_serp_results_keyword_device_rank_idx` ON `rank_serp_results` (`tracking_keyword_id`,`device`,`rank`);--> statement-breakpoint
CREATE INDEX `rank_serp_results_config_idx` ON `rank_serp_results` (`config_id`);