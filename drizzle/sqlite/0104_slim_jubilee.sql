CREATE TABLE `bing_merchant_connections` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`organization_id` text NOT NULL,
	`store_id` text NOT NULL,
	`customer_id` text,
	`account_id` text,
	`refresh_token` text NOT NULL,
	`connected_by_user_id` text NOT NULL,
	`approved` integer,
	`pending` integer,
	`expiring` integer,
	`rejected` integer,
	`last_synced_at` text,
	`last_error` text,
	`created_at` text DEFAULT (current_timestamp) NOT NULL,
	`updated_at` text DEFAULT (current_timestamp) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`organization_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bing_merchant_connections_project_idx` ON `bing_merchant_connections` (`project_id`);--> statement-breakpoint
CREATE INDEX `bing_merchant_connections_organization_idx` ON `bing_merchant_connections` (`organization_id`);--> statement-breakpoint
CREATE INDEX `bing_merchant_connections_synced_idx` ON `bing_merchant_connections` (`last_synced_at`);