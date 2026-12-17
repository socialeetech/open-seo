CREATE TABLE `gsc_extra_properties` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`organization_id` text NOT NULL,
	`site_url` text NOT NULL,
	`platform` text,
	`platform_handle` text,
	`connected_by_user_id` text NOT NULL,
	`gsc_account_id` text,
	`connected_account_email` text,
	`created_at` text DEFAULT (current_timestamp) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`organization_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `gsc_extra_properties_project_site_idx` ON `gsc_extra_properties` (`project_id`,`site_url`);--> statement-breakpoint
CREATE INDEX `gsc_extra_properties_organization_idx` ON `gsc_extra_properties` (`organization_id`);