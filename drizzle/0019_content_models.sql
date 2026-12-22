-- Content models (audit E5, D3) and the legacy store case studies (C16, D4). Forward-only.
--
-- 1. New columns. All have empty defaults (or are nullable), so existing rows stay valid and no
--    client fact is invented: the owner fills them in the admin.
CREATE TYPE "public"."project_state" AS ENUM('concept', 'in_progress', 'live', 'maintained', 'archived');--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "role" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "challenges" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "solutions" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "gallery" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "repo_url" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "project_state" "project_state";--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "related_services" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "category" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "image" jsonb;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "faqs" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "related_projects" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint

-- 2. Retire the legacy "… Shopify Store" case studies (plus the one Shopify store titled
--    "E-commerce Store") from the public site: archived, never deleted, so the owner can rewrite
--    and republish any of them. Only rows still published are touched, so re-running changes
--    nothing and an owner's later republish is never undone. Concept projects are never touched.
--    Same rule as src/modules/projects/retired.ts.
UPDATE "projects" SET "status" = 'archived', "updated_at" = now()
WHERE "status" = 'published'
  AND (rtrim("title") LIKE '%Shopify Store' OR "slug" = 'emily-b-dermacosmetics-e-commerce-store')
  AND NOT EXISTS (SELECT 1 FROM unnest("tags") AS t(tag) WHERE lower(btrim(t.tag)) = 'concept');
