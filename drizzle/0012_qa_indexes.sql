CREATE INDEX "email_log_broadcast_idx" ON "email_log" USING btree (("tags"->>'broadcast'));--> statement-breakpoint
CREATE INDEX "work_activity_entity_idx" ON "work"."activity_log" USING btree ("entity_id");--> statement-breakpoint
CREATE INDEX "work_activity_task_idx" ON "work"."activity_log" USING btree (("details"->>'taskId'));--> statement-breakpoint
CREATE INDEX "work_activity_actor_idx" ON "work"."activity_log" USING btree ("actor_id","created_at");