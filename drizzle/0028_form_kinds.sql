-- Form builder: address, money and text block fields; forms can be reusable templates. Idempotent.
ALTER TYPE "public"."form_field_type" ADD VALUE IF NOT EXISTS 'address';--> statement-breakpoint
ALTER TYPE "public"."form_field_type" ADD VALUE IF NOT EXISTS 'money';--> statement-breakpoint
ALTER TYPE "public"."form_field_type" ADD VALUE IF NOT EXISTS 'note';--> statement-breakpoint
ALTER TABLE "forms" ADD COLUMN IF NOT EXISTS "template" boolean DEFAULT false NOT NULL;
