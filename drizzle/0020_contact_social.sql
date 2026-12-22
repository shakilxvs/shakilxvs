-- Contact routes and social presence (0020). Forward-only and idempotent.

-- 1. Two new inquiry types for the contact routes. `support` stays for older rows. Nothing in this
--    migration uses the new values (Postgres can't use a value added in the same transaction).
ALTER TYPE "public"."inquiry_type" ADD VALUE IF NOT EXISTS 'client_support';--> statement-breakpoint
ALTER TYPE "public"."inquiry_type" ADD VALUE IF NOT EXISTS 'project_support';--> statement-breakpoint

-- 2. Data: the "Social presence" block at the end of the contact page, in the working copy and in
--    the live snapshot (same section id, so the page does not show as changed). Only when the
--    contact page has no such block yet; on a fresh database no page exists and the seed (which
--    already lists the block) adds it. Its links come from Settings, not from these props.
WITH page AS (
  SELECT p."id" FROM "pages" p
  WHERE p."slug" = 'contact'
    AND NOT EXISTS (SELECT 1 FROM "page_sections" s WHERE s."page_id" = p."id" AND s."type" = 'social_presence')
), ins AS (
  INSERT INTO "page_sections" ("page_id", "sort_order", "type", "props", "visible")
  SELECT page."id",
    COALESCE((SELECT max(s."sort_order") FROM "page_sections" s WHERE s."page_id" = page."id"), -1) + 1,
    'social_presence',
    '{"title": "Find us elsewhere", "lead": "Work in progress, notes and news from the studio.", "layout": "grid"}'::jsonb,
    true
  FROM page
  RETURNING "id", "page_id", "props"
)
UPDATE "pages" p
SET "published" = jsonb_set(
    p."published",
    '{sections}',
    (p."published" -> 'sections') || jsonb_build_array(
      jsonb_build_object('id', ins."id"::text, 'type', 'social_presence', 'props', ins."props", 'visible', true)
    )
  ),
  "updated_at" = now()
FROM ins
WHERE p."id" = ins."page_id"
  AND jsonb_typeof(p."published" -> 'sections') = 'array'
  AND NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(p."published" -> 'sections') e WHERE e ->> 'type' = 'social_presence'
  );
