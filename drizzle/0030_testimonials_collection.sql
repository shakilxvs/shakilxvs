-- Testimonials as a real collection (site editor): photo, logo, a link to the original, and a
-- "pending" flag for words sent in through the request link. The link's secret lives in
-- site_settings (empty = off). Additive only: no existing row or value changes.
ALTER TABLE "site_settings" ADD COLUMN IF NOT EXISTS "testimonial_link" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "testimonials" ADD COLUMN IF NOT EXISTS "photo" jsonb;--> statement-breakpoint
ALTER TABLE "testimonials" ADD COLUMN IF NOT EXISTS "logo" jsonb;--> statement-breakpoint
ALTER TABLE "testimonials" ADD COLUMN IF NOT EXISTS "source_url" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "testimonials" ADD COLUMN IF NOT EXISTS "pending" boolean DEFAULT false NOT NULL;
