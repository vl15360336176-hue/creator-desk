CREATE TABLE `workspace_directory` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
INSERT INTO workspace_directory (id,name,created_at)
VALUES ('main','默认工作区',strftime('%Y-%m-%dT%H:%M:%fZ','now'));
