ALTER TABLE `projects` ADD `share_enabled` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `projects` ADD `share_token_hash` text;--> statement-breakpoint
ALTER TABLE `projects` ADD `share_token_created_at` text;