CREATE TABLE `local_citations` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`tracker_id` text NOT NULL,
	`directory` text NOT NULL,
	`status` text NOT NULL,
	`listing_url` text,
	`name_shown` text,
	`address_shown` text,
	`phone_shown` text,
	`notes` text,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`tracker_id`) REFERENCES `local_rank_trackers`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `local_citations_tracker_directory_idx` ON `local_citations` (`tracker_id`,`directory`);--> statement-breakpoint
CREATE INDEX `local_citations_project_idx` ON `local_citations` (`project_id`);--> statement-breakpoint
CREATE TABLE `local_intel_settings` (
	`tracker_id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`business_type` text,
	`phone` text,
	`website` text,
	`service_areas` text DEFAULT '[]' NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`tracker_id`) REFERENCES `local_rank_trackers`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
