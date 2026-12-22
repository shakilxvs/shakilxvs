-- Home content refresh (data only, forward-only). Every statement changes only rows that still
-- hold the old value, so it is safe on a fresh database (no rows match) and never undoes an
-- admin edit. Nothing is deleted. New rows (concept projects, sample logo marks) come from the
-- insert-missing seed that runs after migrations.

-- 1. Selected work: client projects leave the home page and stay in the Work archive. The
--    concept projects the seed adds next are featured instead.
UPDATE "projects" SET "featured" = false, "updated_at" = now()
WHERE "featured" = true AND "slug" NOT LIKE 'concept-%';
--> statement-breakpoint

-- 2. Home testimonial: feature one real imported review (quote unchanged), only if it is published.
UPDATE "testimonials" SET "featured" = ("source" = 'legacy:reviews/4z1uK8zHUcbNqqvGM7Ue'), "updated_at" = now()
WHERE ("featured" = true) <> ("source" = 'legacy:reviews/4z1uK8zHUcbNqqvGM7Ue')
  AND EXISTS (
    SELECT 1 FROM "testimonials" t
    WHERE t."source" = 'legacy:reviews/4z1uK8zHUcbNqqvGM7Ue' AND t."status" = 'published'
  );
--> statement-breakpoint

-- 3. "Worked with": hide the text-only placeholder marks seeded from case-study clients. The
--    sample logo marks the seed adds next take their place. Rows are kept (visible = false).
UPDATE "client_logos" SET "visible" = false, "updated_at" = now()
WHERE "visible" = true AND "logo" IS NULL AND "name" IN (
  'Waypoint Dentistry', 'Rosalia Boutique', 'GA Luxury', 'No Escape', 'Bella Essense', 'LuxeElevate',
  'TakeHOT DE', 'YahooWeme', 'ShoppyLight', 'LouLou', 'Pelli', 'Emily B.', 'Tongue Press', 'Dahabe',
  'Saeed Jewellery', 'Amy’s Pet Supplies', 'Glamour Garden', 'Ferrachi', 'Dazi Jewellery'
);
--> statement-breakpoint

-- 4. Home "Selected work" section: six projects and a lead that no longer says "live for real
--    clients". Draft sections first, then the published snapshot; each key only where it still
--    has the old seed value.
UPDATE "page_sections" SET "props" = jsonb_set("props", '{count}', '6'::jsonb), "updated_at" = now()
WHERE "type" = 'home.work' AND "props" -> 'count' = '3'::jsonb;
--> statement-breakpoint
UPDATE "page_sections"
SET "props" = jsonb_set("props", '{lead}', to_jsonb('Concept builds, one for each of our practices. Client sites and stores are in the full archive.'::text)), "updated_at" = now()
WHERE "type" = 'home.work' AND "props" ->> 'lead' = 'Recent sites and stores, live for real clients.';
--> statement-breakpoint
UPDATE "pages" p
SET "published" = jsonb_set(p."published", '{sections}', (
  SELECT jsonb_agg(
    CASE
      WHEN e ->> 'type' = 'home.work' AND jsonb_typeof(e -> 'props') = 'object' THEN
        jsonb_set(e, '{props}', (e -> 'props')
          || CASE WHEN e #> '{props,count}' = '3'::jsonb THEN '{"count": 6}'::jsonb ELSE '{}'::jsonb END
          || CASE
               WHEN e #>> '{props,lead}' = 'Recent sites and stores, live for real clients.'
                 THEN jsonb_build_object('lead', 'Concept builds, one for each of our practices. Client sites and stores are in the full archive.')
               ELSE '{}'::jsonb
             END)
      ELSE e
    END
    ORDER BY i
  )
  FROM jsonb_array_elements(p."published" -> 'sections') WITH ORDINALITY AS x(e, i)
)), "updated_at" = now()
WHERE jsonb_typeof(p."published" -> 'sections') = 'array'
  AND EXISTS (
    SELECT 1 FROM jsonb_array_elements(p."published" -> 'sections') e
    WHERE e ->> 'type' = 'home.work'
      AND jsonb_typeof(e -> 'props') = 'object'
      AND (e #> '{props,count}' = '3'::jsonb OR e #>> '{props,lead}' = 'Recent sites and stores, live for real clients.')
  );
