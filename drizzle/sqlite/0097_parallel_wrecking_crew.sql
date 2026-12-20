CREATE TABLE `ga4_extra_properties` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`organization_id` text NOT NULL,
	`property_id` text NOT NULL,
	`property_display_name` text NOT NULL,
	`connected_by_user_id` text NOT NULL,
	`ga4_account_id` text NOT NULL,
	`created_at` text DEFAULT (current_timestamp) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`organization_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ga4_extra_properties_project_property_idx` ON `ga4_extra_properties` (`project_id`,`property_id`);--> statement-breakpoint
CREATE INDEX `ga4_extra_properties_organization_idx` ON `ga4_extra_properties` (`organization_id`);--> statement-breakpoint
CREATE TABLE `gbp_extra_locations` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`connected_by_user_id` text NOT NULL,
	`google_account_id` text NOT NULL,
	`account_name` text NOT NULL,
	`location_name` text NOT NULL,
	`title` text NOT NULL,
	`created_at` text DEFAULT (current_timestamp) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `gbp_extra_locations_project_location_idx` ON `gbp_extra_locations` (`project_id`,`location_name`);