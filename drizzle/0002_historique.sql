DROP INDEX `attendances_student`;--> statement-breakpoint
CREATE INDEX `attendances_session` ON `attendances` (`session_id`,`present`);--> statement-breakpoint
CREATE INDEX `attendances_student` ON `attendances` (`student_id`,`session_id`,`present`);