ALTER TYPE "public"."people_status" ADD VALUE 'invited';--> statement-breakpoint
ALTER TYPE "public"."people_status" ADD VALUE 'on_leave';--> statement-breakpoint
ALTER TYPE "public"."people_status" ADD VALUE 'archived';--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "suspended_at" timestamp with time zone;