-- D-024, D-025 (2026-12-22, the owner's choice): remove the XVSTask data copied into this app.
-- The owner has every task table in a spreadsheet export, and the source data stays in the
-- XVSTask Neon project (blue-forest-29308991), which this migration never touches.
-- Every statement is IF EXISTS / guarded, so it is a no-op on databases that never had the copy.
--
-- 1. Rows the import wrote into shared tables, removed while work.legacy_user_map still says which.
--    Member accounts the import created (their id is the old XVSTask user id) are deleted only
--    while nothing outside Tasks uses them: no password or Google login, no role other than
--    `team`, and no team profile, portfolio, client, client invite or team invite linked. Deleting
--    the account also removes its `team` role and sessions (ON DELETE CASCADE). The owner's account
--    and any member account that matched an existing user are never deleted.
DO $$
BEGIN
  IF to_regclass('"work"."legacy_user_map"') IS NOT NULL THEN
    DELETE FROM "auth"."user" u
    USING "work"."legacy_user_map" m
    WHERE m."legacy_role" = 'member'
      AND m."user_id" = m."legacy_user_id"
      AND u."id" = m."user_id"
      AND NOT EXISTS (SELECT 1 FROM "auth"."account" a WHERE a."user_id" = u."id")
      AND NOT EXISTS (SELECT 1 FROM "public"."roles" r WHERE r."user_id" = u."id" AND r."role" <> 'team')
      AND NOT EXISTS (SELECT 1 FROM "public"."people" p WHERE p."user_id" = u."id")
      AND NOT EXISTS (SELECT 1 FROM "public"."portfolios" pf WHERE pf."user_id" = u."id")
      AND NOT EXISTS (SELECT 1 FROM "public"."clients" c WHERE c."user_id" = u."id")
      AND NOT EXISTS (SELECT 1 FROM "public"."client_invites" ci WHERE ci."user_id" = u."id")
      AND NOT EXISTS (SELECT 1 FROM "public"."invites" i WHERE i."user_id" = u."id");
  END IF;
END $$;--> statement-breakpoint
-- The owner's Tasks notification preferences.
DELETE FROM "public"."settings" WHERE "key" = 'work.owner_notifications';--> statement-breakpoint
-- Task emails still waiting in the queue: their templates are gone and their payloads hold task details.
UPDATE "public"."email_log" SET "status" = 'failed', "error" = 'tasks_removed'
WHERE "status" = 'queued' AND "id" IN (SELECT "log_id" FROM "public"."email_queue" WHERE "template" LIKE 'work-%');--> statement-breakpoint
DELETE FROM "public"."email_queue" WHERE "template" LIKE 'work-%';--> statement-breakpoint
-- 2. The copied task tables, their enums and the `work` schema. CASCADE only removes the
--    foreign keys between these tables; nothing outside `work` references them. Identity and
--    serial sequences belong to their tables and go with them.
DROP TABLE IF EXISTS "work"."task_comments" CASCADE;--> statement-breakpoint
DROP TABLE IF EXISTS "work"."task_assignees" CASCADE;--> statement-breakpoint
DROP TABLE IF EXISTS "work"."task_attachments" CASCADE;--> statement-breakpoint
DROP TABLE IF EXISTS "work"."activity_log" CASCADE;--> statement-breakpoint
DROP TABLE IF EXISTS "work"."tasks" CASCADE;--> statement-breakpoint
DROP TABLE IF EXISTS "work"."business_members" CASCADE;--> statement-breakpoint
DROP TABLE IF EXISTS "work"."categories" CASCADE;--> statement-breakpoint
DROP TABLE IF EXISTS "work"."businesses" CASCADE;--> statement-breakpoint
DROP TABLE IF EXISTS "work"."members" CASCADE;--> statement-breakpoint
DROP TABLE IF EXISTS "work"."reminder_runs" CASCADE;--> statement-breakpoint
DROP TABLE IF EXISTS "work"."legacy_whatsapp_log" CASCADE;--> statement-breakpoint
DROP TABLE IF EXISTS "work"."legacy_user_map" CASCADE;--> statement-breakpoint
DROP TYPE IF EXISTS "work"."member_permission";--> statement-breakpoint
DROP TYPE IF EXISTS "work"."task_priority";--> statement-breakpoint
DROP TYPE IF EXISTS "work"."task_status";--> statement-breakpoint
-- No CASCADE: if anything unexpected is still in `work`, this fails (and the deploy stops) instead of deleting it.
DROP SCHEMA IF EXISTS "work";
