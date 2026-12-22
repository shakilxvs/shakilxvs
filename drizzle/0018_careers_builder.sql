ALTER TYPE "public"."form_field_type" ADD VALUE IF NOT EXISTS 'dropdown';--> statement-breakpoint
ALTER TYPE "public"."form_field_type" ADD VALUE IF NOT EXISTS 'yesno';--> statement-breakpoint
ALTER TYPE "public"."form_field_type" ADD VALUE IF NOT EXISTS 'rating';--> statement-breakpoint
ALTER TYPE "public"."form_field_type" ADD VALUE IF NOT EXISTS 'section';--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN IF NOT EXISTS "description" text DEFAULT '' NOT NULL;--> statement-breakpoint
-- The CV question repeated the file hint ("PDF or Word, up to 10 MB.") that the upload box already shows.
UPDATE "form_fields" SET "help" = 'Only the hiring team can open it.' WHERE "key" = 'cv' AND "type" = 'file' AND "help" = 'PDF or Word, up to 10 MB. Only the hiring team can open it.';
