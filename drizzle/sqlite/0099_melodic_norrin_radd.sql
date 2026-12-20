CREATE TABLE `gbp_score_schedules` (
	`project_id` text PRIMARY KEY NOT NULL,
	`frequency` text NOT NULL,
	`cycle_key` text,
	`cursor` integer DEFAULT 0 NOT NULL,
	`done` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
