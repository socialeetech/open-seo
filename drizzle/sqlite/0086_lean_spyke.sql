CREATE TABLE `gbp_links` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`tracker_id` text NOT NULL,
	`connected_by_user_id` text NOT NULL,
	`google_account_id` text NOT NULL,
	`account_name` text NOT NULL,
	`location_name` text NOT NULL,
	`title` text NOT NULL,
	`created_at` text DEFAULT (current_timestamp) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`tracker_id`) REFERENCES `local_rank_trackers`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `gbp_links_tracker_idx` ON `gbp_links` (`tracker_id`);--> statement-breakpoint
CREATE INDEX `gbp_links_project_idx` ON `gbp_links` (`project_id`);--> statement-breakpoint
DROP INDEX `account_google_grant_owner_idx`;--> statement-breakpoint
CREATE UNIQUE INDEX `account_google_grant_owner_idx` ON `account` (`user_id`,`provider_id`,`account_id`) WHERE "account"."provider_id" in ('google-search-console', 'google-analytics', 'google-business-profile');