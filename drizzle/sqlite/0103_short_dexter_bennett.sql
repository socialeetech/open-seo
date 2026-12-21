CREATE TABLE `merchant_connections` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`organization_id` text NOT NULL,
	`merchant_id` text NOT NULL,
	`display_name` text,
	`connected_by_user_id` text NOT NULL,
	`google_account_id` text NOT NULL,
	`connected_account_email` text,
	`last_synced_at` text,
	`last_error` text,
	`created_at` text DEFAULT (current_timestamp) NOT NULL,
	`updated_at` text DEFAULT (current_timestamp) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`organization_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `merchant_connections_project_idx` ON `merchant_connections` (`project_id`);--> statement-breakpoint
CREATE INDEX `merchant_connections_organization_idx` ON `merchant_connections` (`organization_id`);--> statement-breakpoint
CREATE INDEX `merchant_connections_synced_idx` ON `merchant_connections` (`last_synced_at`);