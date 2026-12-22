-- Email composer: signatures, drafts and saved templates, scheduled/cancelled log statuses, recipient counts.
-- Idempotent (IF NOT EXISTS and guarded DO blocks), so it is safe on a preview DB that already ran it.
DO $$ BEGIN CREATE TYPE "public"."email_composition_kind" AS ENUM('draft', 'template'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN CREATE TYPE "public"."email_composition_state" AS ENUM('open', 'scheduled', 'cancelled'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
ALTER TYPE "public"."email_status" ADD VALUE IF NOT EXISTS 'scheduled';--> statement-breakpoint
ALTER TYPE "public"."email_status" ADD VALUE IF NOT EXISTS 'cancelled';--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "email_compositions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "email_composition_kind" NOT NULL,
	"state" "email_composition_state" DEFAULT 'open' NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"subject" text DEFAULT '' NOT NULL,
	"preheader" text DEFAULT '' NOT NULL,
	"to_list" text[] DEFAULT '{}'::text[] NOT NULL,
	"cc_list" text[] DEFAULT '{}'::text[] NOT NULL,
	"bcc_list" text[] DEFAULT '{}'::text[] NOT NULL,
	"body" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"signature_id" uuid,
	"attachments" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"scheduled_for" timestamp with time zone,
	"provider_message_id" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "email_signatures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"label" text NOT NULL,
	"full_name" text NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"company" text DEFAULT '' NOT NULL,
	"image_url" text DEFAULT '' NOT NULL,
	"image_shape" text DEFAULT 'round' NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"website" text DEFAULT '' NOT NULL,
	"links" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"socials" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "email_log" ADD COLUMN IF NOT EXISTS "recipient_count" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "email_compositions" ADD CONSTRAINT "email_compositions_signature_id_email_signatures_id_fk" FOREIGN KEY ("signature_id") REFERENCES "public"."email_signatures"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "email_compositions" ADD CONSTRAINT "email_compositions_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "auth"."user"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "email_signatures" ADD CONSTRAINT "email_signatures_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "auth"."user"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "email_compositions_kind_idx" ON "email_compositions" USING btree ("kind","state","updated_at");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "email_signatures_one_default" ON "email_signatures" USING btree ("is_default") WHERE "email_signatures"."is_default";