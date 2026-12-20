CREATE TABLE `gbp_score_snapshots` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`location_name` text NOT NULL,
	`title` text NOT NULL,
	`day` text NOT NULL,
	`score` integer NOT NULL,
	`checks` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `gbp_score_snapshots_location_day_idx` ON `gbp_score_snapshots` (`project_id`,`location_name`,`day`);