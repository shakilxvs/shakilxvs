-- Sample parity: "Published" in the admin means "on the live site", and sample content is ordinary
-- published content with a `sample` marker that Settings → "Show sample content" switches as a
-- whole (default on). Forward-only and idempotent: each statement changes only rows that still hold
-- the old value, so it is safe on a fresh database (no rows match) and on a re-run. Nothing is
-- deleted. The five sample team members come from the insert-missing seed that runs after this.

-- 1. People get the same `sample` marker as roles, LogBook posts and shop items.
ALTER TABLE "people" ADD COLUMN IF NOT EXISTS "sample" boolean DEFAULT false NOT NULL;
--> statement-breakpoint

-- 2. Retire the old "[Team member]" slots: hidden, never listed or counted. Rows are kept.
UPDATE "people" SET "visibility" = 'hidden', "updated_at" = now()
WHERE "placeholder" = true AND "visibility" <> 'hidden';
--> statement-breakpoint

-- 3. The switch now governs sample content on every deployment (production used to ignore it).
--    The owner asked for samples on the live site, so it starts on; it can be turned off in Settings.
UPDATE "site_settings" SET "show_placeholders" = true, "updated_at" = now()
WHERE "show_placeholders" = false;
--> statement-breakpoint

-- 4. Careers team-hub mock card: "Welcome, [name]" showed bracket text on the live site.
UPDATE "page_sections" SET "props" = jsonb_set("props", '{hubWelcome}', to_jsonb('Welcome back'::text)), "updated_at" = now()
WHERE "type" = 'careers.hero' AND "props" ->> 'hubWelcome' = 'Welcome, [name]';
--> statement-breakpoint
UPDATE "pages" p
SET "published" = jsonb_set(p."published", '{sections}', (
  SELECT jsonb_agg(
    CASE
      WHEN e ->> 'type' = 'careers.hero' AND e #>> '{props,hubWelcome}' = 'Welcome, [name]'
        THEN jsonb_set(e, '{props,hubWelcome}', to_jsonb('Welcome back'::text))
      ELSE e
    END
    ORDER BY i
  )
  FROM jsonb_array_elements(p."published" -> 'sections') WITH ORDINALITY AS x(e, i)
)), "updated_at" = now()
WHERE jsonb_typeof(p."published" -> 'sections') = 'array'
  AND EXISTS (
    SELECT 1 FROM jsonb_array_elements(p."published" -> 'sections') e
    WHERE e ->> 'type' = 'careers.hero' AND e #>> '{props,hubWelcome}' = 'Welcome, [name]'
  );
--> statement-breakpoint

-- 5. About: a "Team" section after the founder note, listing the team members (draft + live),
--    only where the page has none yet. A fixed id keeps the draft and the live copy in step.
UPDATE "page_sections" s SET "sort_order" = s."sort_order" + 1, "updated_at" = now()
FROM "pages" p
WHERE p."slug" = 'about' AND s."page_id" = p."id"
  AND s."sort_order" > COALESCE(
    (SELECT max(f."sort_order") FROM "page_sections" f WHERE f."page_id" = p."id" AND f."type" = 'about.founder'),
    (SELECT max(a."sort_order") FROM "page_sections" a WHERE a."page_id" = p."id")
  )
  AND NOT EXISTS (SELECT 1 FROM "page_sections" t WHERE t."page_id" = p."id" AND t."type" = 'about.team');
--> statement-breakpoint
INSERT INTO "page_sections" ("id", "page_id", "sort_order", "type", "props", "visible")
SELECT 'a1170017-0000-4000-8000-000000000001'::uuid, p."id",
  COALESCE(
    (SELECT max(f."sort_order") FROM "page_sections" f WHERE f."page_id" = p."id" AND f."type" = 'about.founder'),
    (SELECT max(a."sort_order") FROM "page_sections" a WHERE a."page_id" = p."id"),
    0
  ) + 1,
  'about.team',
  '{"title": "The team", "lead": "The people who build and run your project.", "action": {"label": "Meet the team", "href": "/team"}}'::jsonb,
  true
FROM "pages" p
WHERE p."slug" = 'about'
  AND NOT EXISTS (SELECT 1 FROM "page_sections" t WHERE t."page_id" = p."id" AND t."type" = 'about.team');
--> statement-breakpoint
UPDATE "pages" p
SET "published" = jsonb_set(p."published", '{sections}', (
  SELECT jsonb_agg(elem ORDER BY ord)
  FROM (
    SELECT e AS elem, i::numeric AS ord
    FROM jsonb_array_elements(p."published" -> 'sections') WITH ORDINALITY AS x(e, i)
    UNION ALL
    SELECT
      '{"id": "a1170017-0000-4000-8000-000000000001", "type": "about.team", "visible": true, "props": {"title": "The team", "lead": "The people who build and run your project.", "action": {"label": "Meet the team", "href": "/team"}}}'::jsonb,
      COALESCE(
        (SELECT max(i) FROM jsonb_array_elements(p."published" -> 'sections') WITH ORDINALITY AS y(e, i) WHERE e ->> 'type' = 'about.founder'),
        jsonb_array_length(p."published" -> 'sections')
      ) + 0.5
  ) merged
)), "updated_at" = now()
WHERE p."slug" = 'about'
  AND jsonb_typeof(p."published" -> 'sections') = 'array'
  AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(p."published" -> 'sections') e WHERE e ->> 'type' = 'about.team');
--> statement-breakpoint

-- 6. Work: a testimonials grid after the case studies. With no quotes of its own it lists every
--    published testimonial from Admin → Testimonials, so the admin count is what the site shows.
UPDATE "page_sections" s SET "sort_order" = s."sort_order" + 1, "updated_at" = now()
FROM "pages" p
WHERE p."slug" = 'work' AND s."page_id" = p."id"
  AND s."sort_order" > COALESCE(
    (SELECT max(g."sort_order") FROM "page_sections" g WHERE g."page_id" = p."id" AND g."type" = 'work.grid'),
    (SELECT max(a."sort_order") FROM "page_sections" a WHERE a."page_id" = p."id")
  )
  AND NOT EXISTS (SELECT 1 FROM "page_sections" t WHERE t."page_id" = p."id" AND t."type" = 'testimonials');
--> statement-breakpoint
INSERT INTO "page_sections" ("id", "page_id", "sort_order", "type", "props", "visible")
SELECT 'a1170017-0000-4000-8000-000000000002'::uuid, p."id",
  COALESCE(
    (SELECT max(g."sort_order") FROM "page_sections" g WHERE g."page_id" = p."id" AND g."type" = 'work.grid'),
    (SELECT max(a."sort_order") FROM "page_sections" a WHERE a."page_id" = p."id"),
    0
  ) + 1,
  'testimonials',
  '{"title": "What clients say", "items": []}'::jsonb,
  true
FROM "pages" p
WHERE p."slug" = 'work'
  AND NOT EXISTS (SELECT 1 FROM "page_sections" t WHERE t."page_id" = p."id" AND t."type" = 'testimonials');
--> statement-breakpoint
UPDATE "pages" p
SET "published" = jsonb_set(p."published", '{sections}', (
  SELECT jsonb_agg(elem ORDER BY ord)
  FROM (
    SELECT e AS elem, i::numeric AS ord
    FROM jsonb_array_elements(p."published" -> 'sections') WITH ORDINALITY AS x(e, i)
    UNION ALL
    SELECT
      '{"id": "a1170017-0000-4000-8000-000000000002", "type": "testimonials", "visible": true, "props": {"title": "What clients say", "items": []}}'::jsonb,
      COALESCE(
        (SELECT max(i) FROM jsonb_array_elements(p."published" -> 'sections') WITH ORDINALITY AS y(e, i) WHERE e ->> 'type' = 'work.grid'),
        jsonb_array_length(p."published" -> 'sections')
      ) + 0.5
  ) merged
)), "updated_at" = now()
WHERE p."slug" = 'work'
  AND jsonb_typeof(p."published" -> 'sections') = 'array'
  AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(p."published" -> 'sections') e WHERE e ->> 'type' = 'testimonials');
