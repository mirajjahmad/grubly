CREATE TABLE `menus` (
	`place_id` text PRIMARY KEY NOT NULL,
	`dishes` text NOT NULL,
	`checked_at` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `visits` ADD `dishes` text;