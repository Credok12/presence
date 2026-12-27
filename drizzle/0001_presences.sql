CREATE TABLE `attendance_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`course_id` text NOT NULL,
	`day` text NOT NULL,
	`opened_at` integer NOT NULL,
	`opened_by` text,
	`closed_at` integer,
	`closed_by` text,
	`closed_auto` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`opened_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`closed_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `attendance_sessions_course_day` ON `attendance_sessions` (`course_id`,`day`);--> statement-breakpoint
CREATE INDEX `attendance_sessions_day` ON `attendance_sessions` (`day`);--> statement-breakpoint
CREATE TABLE `attendances` (
	`session_id` text NOT NULL,
	`student_id` text NOT NULL,
	`present` integer NOT NULL,
	`at` integer NOT NULL,
	`method` text NOT NULL,
	`user_id` text,
	`received_at` integer NOT NULL,
	PRIMARY KEY(`session_id`, `student_id`),
	FOREIGN KEY (`session_id`) REFERENCES `attendance_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `attendances_student` ON `attendances` (`student_id`);--> statement-breakpoint
CREATE TABLE `student_photos` (
	`student_id` text PRIMARY KEY NOT NULL,
	`jpeg` blob NOT NULL,
	`version` integer NOT NULL,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade
);
