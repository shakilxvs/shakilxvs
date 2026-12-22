ALTER TABLE "people" ADD COLUMN "skills" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "technologies" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "experience" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "projects" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
-- Data: the home page's "Team" section, right after the founder note, in the working copy and in
-- the live snapshot (same section id, so the page does not show as changed). Only when the home
-- page has no such section yet; on a fresh database no page exists and the seed (which already
-- lists the section) adds it. It shows the people listed on the Team page, so no content here.
UPDATE "page_sections" s
SET "sort_order" = s."sort_order" + 1
FROM "pages" p
WHERE s."page_id" = p."id"
  AND p."slug" = 'home'
  AND NOT EXISTS (SELECT 1 FROM "page_sections" x WHERE x."page_id" = p."id" AND x."type" = 'home.team')
  AND s."sort_order" > COALESCE(
    (SELECT max(f."sort_order") FROM "page_sections" f WHERE f."page_id" = p."id" AND f."type" = 'home.founder'),
    2147483646
  );--> statement-breakpoint
WITH page AS (
  SELECT p."id" FROM "pages" p
  WHERE p."slug" = 'home'
    AND NOT EXISTS (SELECT 1 FROM "page_sections" s WHERE s."page_id" = p."id" AND s."type" = 'home.team')
), ins AS (
  INSERT INTO "page_sections" ("page_id", "sort_order", "type", "props", "visible")
  SELECT page."id",
    COALESCE(
      (SELECT max(f."sort_order") FROM "page_sections" f WHERE f."page_id" = page."id" AND f."type" = 'home.founder'),
      (SELECT max(s."sort_order") FROM "page_sections" s WHERE s."page_id" = page."id"),
      -1
    ) + 1,
    'home.team',
    '{"title": "The team", "lead": "The people who design, build and look after what we make.", "action": {"label": "Meet the team", "href": "/team"}, "members": [], "count": 6, "showFounder": true}'::jsonb,
    true
  FROM page
  RETURNING "id", "page_id", "props"
)
UPDATE "pages" p
SET "published" = jsonb_set(
    p."published",
    '{sections}',
    (
      SELECT jsonb_agg(x.e ORDER BY x.ord)
      FROM (
        SELECT t.e, t.n * 2 AS ord
        FROM jsonb_array_elements(p."published" -> 'sections') WITH ORDINALITY AS t(e, n)
        UNION ALL
        SELECT jsonb_build_object('id', ins."id"::text, 'type', 'home.team', 'props', ins."props", 'visible', true),
          COALESCE(
            (SELECT f.n * 2 + 1 FROM jsonb_array_elements(p."published" -> 'sections') WITH ORDINALITY AS f(e, n) WHERE f.e ->> 'type' = 'home.founder' LIMIT 1),
            2147483646
          )
      ) x
    )
  ),
  "updated_at" = now()
FROM ins
WHERE p."id" = ins."page_id"
  AND jsonb_typeof(p."published" -> 'sections') = 'array'
  AND NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(p."published" -> 'sections') e WHERE e ->> 'type' = 'home.team'
  );
