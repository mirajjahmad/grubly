CREATE TABLE `auth_attempts` (
	`id` text PRIMARY KEY NOT NULL,
	`key` text NOT NULL,
	`at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `auth_attempts_key_idx` ON `auth_attempts` (`key`,`at`);--> statement-breakpoint
CREATE TABLE `crew_members` (
	`crew_id` text NOT NULL,
	`profile_id` text NOT NULL,
	`added_by_user_id` text NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`crew_id`, `profile_id`)
);
--> statement-breakpoint
CREATE INDEX `crew_members_profile_idx` ON `crew_members` (`profile_id`);--> statement-breakpoint
CREATE TABLE `crews` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`emoji` text NOT NULL,
	`owner_user_id` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `email_tokens` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`kind` text NOT NULL,
	`expires_at` text NOT NULL,
	`used_at` text
);
--> statement-breakpoint
CREATE TABLE `feedback` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`spin_id` text,
	`place_id` text NOT NULL,
	`kind` text NOT NULL,
	`reason` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `friendships` (
	`user_a` text NOT NULL,
	`user_b` text NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`user_a`, `user_b`)
);
--> statement-breakpoint
CREATE INDEX `friendships_b_idx` ON `friendships` (`user_b`);--> statement-breakpoint
CREATE TABLE `group_participants` (
	`session_id` text NOT NULL,
	`user_id` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `group_participants_pk` ON `group_participants` (`session_id`,`user_id`);--> statement-breakpoint
CREATE INDEX `group_participants_user_idx` ON `group_participants` (`user_id`);--> statement-breakpoint
CREATE TABLE `group_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`host_user_id` text NOT NULL,
	`crew_id` text,
	`profile_ids` text NOT NULL,
	`input` text NOT NULL,
	`status` text NOT NULL,
	`round` integer DEFAULT 1 NOT NULL,
	`spin_id` text,
	`picks` text NOT NULL,
	`teaser` text,
	`votes` text NOT NULL,
	`shown_ids` text NOT NULL,
	`winner_place_id` text,
	`visit_id` text,
	`error` text,
	`updated_at` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `group_status_idx` ON `group_sessions` (`status`,`created_at`);--> statement-breakpoint
CREATE TABLE `invites` (
	`token` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`inviter_user_id` text NOT NULL,
	`crew_id` text,
	`expires_at` text NOT NULL,
	`max_uses` integer NOT NULL,
	`uses` integer DEFAULT 0 NOT NULL,
	`revoked_at` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `invites_inviter_idx` ON `invites` (`inviter_user_id`);--> statement-breakpoint
CREATE TABLE `moods` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_user_id` text NOT NULL,
	`name` text NOT NULL,
	`emoji` text NOT NULL,
	`description` text NOT NULL,
	`boosts` text NOT NULL,
	`built_in` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `moods_owner_idx` ON `moods` (`owner_user_id`);--> statement-breakpoint
CREATE TABLE `nudges` (
	`id` text PRIMARY KEY NOT NULL,
	`visit_id` text NOT NULL,
	`user_ids` text NOT NULL,
	`send_at` text NOT NULL,
	`sent_at` text
);
--> statement-breakpoint
CREATE INDEX `nudges_due_idx` ON `nudges` (`sent_at`,`send_at`);--> statement-breakpoint
CREATE TABLE `otp_codes` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`purpose` text NOT NULL,
	`channel` text NOT NULL,
	`target` text NOT NULL,
	`code_hash` text NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`expires_at` text NOT NULL,
	`consumed_at` text
);
--> statement-breakpoint
CREATE INDEX `otp_user_idx` ON `otp_codes` (`user_id`,`purpose`);--> statement-breakpoint
CREATE TABLE `place_cache` (
	`id` text PRIMARY KEY NOT NULL,
	`data` text NOT NULL,
	`fetched_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`owner_user_id` text NOT NULL,
	`name` text NOT NULL,
	`emoji` text NOT NULL,
	`color` text NOT NULL,
	`baseline` text NOT NULL,
	`weights` text NOT NULL,
	`notes` text NOT NULL,
	`onboarded` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `profiles_user_id_unique` ON `profiles` (`user_id`);--> statement-breakpoint
CREATE INDEX `profiles_owner_idx` ON `profiles` (`owner_user_id`);--> statement-breakpoint
CREATE TABLE `push_subscriptions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`endpoint` text NOT NULL,
	`p256dh` text NOT NULL,
	`auth` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `push_subscriptions_endpoint_unique` ON `push_subscriptions` (`endpoint`);--> statement-breakpoint
CREATE TABLE `spins` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`profile_ids` text NOT NULL,
	`context` text NOT NULL,
	`pick_ids` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `spins_user_idx` ON `spins` (`user_id`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`name` text NOT NULL,
	`password_hash` text NOT NULL,
	`email_verified_at` text,
	`mfa_method` text,
	`mfa_enabled_at` text,
	`totp_secret` text,
	`phone` text,
	`recovery_codes` text,
	`session_version` integer DEFAULT 1 NOT NULL,
	`settings` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);--> statement-breakpoint
CREATE TABLE `visit_profiles` (
	`visit_id` text NOT NULL,
	`profile_id` text NOT NULL,
	PRIMARY KEY(`visit_id`, `profile_id`)
);
--> statement-breakpoint
CREATE INDEX `visit_profiles_profile_idx` ON `visit_profiles` (`profile_id`);--> statement-breakpoint
CREATE TABLE `visits` (
	`id` text PRIMARY KEY NOT NULL,
	`created_by_user_id` text NOT NULL,
	`place_id` text NOT NULL,
	`place_name` text NOT NULL,
	`place_data` text NOT NULL,
	`profile_ids` text NOT NULL,
	`date` text NOT NULL,
	`mode` text NOT NULL,
	`ratings` text NOT NULL,
	`note` text,
	`status` text NOT NULL,
	`context` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `visits_date_idx` ON `visits` (`date`);