CREATE TABLE `order_links` (
	`place_id` text NOT NULL,
	`provider` text NOT NULL,
	`url` text,
	`checked_at` text NOT NULL,
	PRIMARY KEY(`place_id`, `provider`)
);
