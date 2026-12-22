-- Site editor drafts (header, footer, theme, texts…) kept apart from the live site_settings.
-- Additive, forward-only and idempotent: a new table only, safe on a DB that already ran it; no existing row is read or changed.
CREATE TABLE IF NOT EXISTS "site_drafts" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "site_drafts" ADD CONSTRAINT "site_drafts_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "auth"."user"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
