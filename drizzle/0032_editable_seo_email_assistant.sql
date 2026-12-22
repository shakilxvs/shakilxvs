-- Editable everything, round 2: the owner's wording for system emails (email_copy), search and
-- sharing defaults (site_settings.seo_defaults) and what the assistant may answer from
-- (assistant_settings.exclude). Additive only: no existing row or value changes. Idempotent
-- (IF NOT EXISTS and guarded DO blocks), so it is safe on a preview DB that already ran it.
CREATE TABLE IF NOT EXISTS "email_copy" (
	"template" text PRIMARY KEY NOT NULL,
	"copy" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN IF NOT EXISTS "seo_defaults" jsonb;--> statement-breakpoint
ALTER TABLE "assistant_settings" ADD COLUMN IF NOT EXISTS "exclude" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "email_copy" ADD CONSTRAINT "email_copy_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "auth"."user"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
