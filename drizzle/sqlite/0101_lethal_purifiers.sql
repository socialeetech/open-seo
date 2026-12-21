CREATE TABLE `page_score_schedules` (
	`project_id` text PRIMARY KEY NOT NULL,
	`frequency` text NOT NULL,
	`cycle_key` text,
	`done` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `page_score_snapshots` (
	`project_id` text NOT NULL,
	`day` text NOT NULL,
	`page` text NOT NULL,
	`url` text NOT NULL,
	`title` text NOT NULL,
	`score` integer NOT NULL,
	`checks` text NOT NULL,
	PRIMARY KEY(`project_id`, `day`, `page`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `page_score_snapshots_page_idx` ON `page_score_snapshots` (`project_id`,`page`,`day`);