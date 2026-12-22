-- No "concept" mark on public pages (owner, 2026-12-22). The six studio explorations keep their
-- "Concept" tag as an admin-only marker, but public pages must not say "concept": this gives them
-- plain slugs (301s from the old ones live in src/lib/legacy-redirects.ts), clears a client field
-- that only says "concept" (no client name is invented; the case study hides an empty client
-- row), swaps the "Concept." opening of their copy for "A studio exploration." so it stays honest,
-- points stored links and related-project lists at the new slugs, and rewords the home "Selected
-- work" lead. Forward-only and idempotent: each statement changes only rows that still hold the
-- old value, and never takes a slug that is already in use. Nothing is deleted.

-- 1. Plain slugs for the seeded studio explorations (/work/<slug>).
UPDATE "projects" p SET "slug" = m.new_slug, "updated_at" = now()
FROM (VALUES
  ('concept-warehouse-operations-platform', 'warehouse-operations-platform'),
  ('concept-homeware-storefront', 'homeware-storefront'),
  ('concept-support-inbox-triage', 'support-inbox-triage'),
  ('concept-courier-delivery-app', 'courier-delivery-app'),
  ('concept-coffee-roaster-brand', 'coffee-roaster-brand'),
  ('concept-lifecycle-growth-program', 'lifecycle-growth-program')
) AS m(old_slug, new_slug)
WHERE p."slug" = m.old_slug
  AND NOT EXISTS (SELECT 1 FROM "projects" q WHERE q."slug" = m.new_slug);
--> statement-breakpoint
-- 2. Services that list a renamed project as related follow the new slug.
UPDATE "services" s SET "related_projects" = (
  SELECT array_agg(
    CASE x.slug
      WHEN 'concept-warehouse-operations-platform' THEN 'warehouse-operations-platform'
      WHEN 'concept-homeware-storefront' THEN 'homeware-storefront'
      WHEN 'concept-support-inbox-triage' THEN 'support-inbox-triage'
      WHEN 'concept-courier-delivery-app' THEN 'courier-delivery-app'
      WHEN 'concept-coffee-roaster-brand' THEN 'coffee-roaster-brand'
      WHEN 'concept-lifecycle-growth-program' THEN 'lifecycle-growth-program'
      ELSE x.slug
    END
    ORDER BY x.i)
  FROM unnest(s."related_projects") WITH ORDINALITY AS x(slug, i)
), "updated_at" = now()
WHERE s."related_projects" && ARRAY[
  'concept-warehouse-operations-platform', 'concept-homeware-storefront', 'concept-support-inbox-triage',
  'concept-courier-delivery-app', 'concept-coffee-roaster-brand', 'concept-lifecycle-growth-program'
]::text[];
--> statement-breakpoint
-- 3. Stored page links (draft sections and the live snapshot) to the old case-study URLs.
UPDATE "page_sections" SET "props" = replace(replace(replace(replace(replace(replace("props"::text,
    '/work/concept-warehouse-operations-platform', '/work/warehouse-operations-platform'),
    '/work/concept-homeware-storefront', '/work/homeware-storefront'),
    '/work/concept-support-inbox-triage', '/work/support-inbox-triage'),
    '/work/concept-courier-delivery-app', '/work/courier-delivery-app'),
    '/work/concept-coffee-roaster-brand', '/work/coffee-roaster-brand'),
    '/work/concept-lifecycle-growth-program', '/work/lifecycle-growth-program')::jsonb,
  "updated_at" = now()
WHERE "props"::text LIKE '%/work/concept-%';
--> statement-breakpoint
UPDATE "pages" SET "published" = replace(replace(replace(replace(replace(replace("published"::text,
    '/work/concept-warehouse-operations-platform', '/work/warehouse-operations-platform'),
    '/work/concept-homeware-storefront', '/work/homeware-storefront'),
    '/work/concept-support-inbox-triage', '/work/support-inbox-triage'),
    '/work/concept-courier-delivery-app', '/work/courier-delivery-app'),
    '/work/concept-coffee-roaster-brand', '/work/coffee-roaster-brand'),
    '/work/concept-lifecycle-growth-program', '/work/lifecycle-growth-program')::jsonb,
  "updated_at" = now()
WHERE "published" IS NOT NULL AND "published"::text LIKE '%/work/concept-%';
--> statement-breakpoint
-- 4. Studio explorations: a client field that says "concept" (e.g. "Studio concept") is cleared.
--    Any other client text is kept.
UPDATE "projects" SET "client" = '', "updated_at" = now()
WHERE (EXISTS (SELECT 1 FROM unnest("tags") t WHERE lower(btrim(t)) = 'concept')
    OR "slug" IN ('warehouse-operations-platform', 'homeware-storefront', 'support-inbox-triage',
                  'courier-delivery-app', 'coffee-roaster-brand', 'lifecycle-growth-program'))
  AND "client" ILIKE '%concept%';
--> statement-breakpoint
-- 5. Their copy opens with "A studio exploration." instead of "Concept.".
UPDATE "projects" SET "body" = 'A studio exploration. ' || substr("body", 10), "updated_at" = now()
WHERE (EXISTS (SELECT 1 FROM unnest("tags") t WHERE lower(btrim(t)) = 'concept')
    OR "slug" IN ('warehouse-operations-platform', 'homeware-storefront', 'support-inbox-triage',
                  'courier-delivery-app', 'coffee-roaster-brand', 'lifecycle-growth-program'))
  AND left("body", 9) = 'Concept. ';
--> statement-breakpoint
-- 6. Home "Selected work" lead (draft and live), only while it still holds the old default.
UPDATE "page_sections"
SET "props" = jsonb_set("props", '{lead}', to_jsonb('Studio builds, one for each of our practices. Client sites and stores are in the full archive.'::text)),
    "updated_at" = now()
WHERE "type" = 'home.work'
  AND "props" ->> 'lead' = 'Concept builds, one for each of our practices. Client sites and stores are in the full archive.';
--> statement-breakpoint
UPDATE "pages" p
SET "published" = jsonb_set(p."published", '{sections}', (
  SELECT jsonb_agg(
    CASE
      WHEN e ->> 'type' = 'home.work'
        AND e #>> '{props,lead}' = 'Concept builds, one for each of our practices. Client sites and stores are in the full archive.'
        THEN jsonb_set(e, '{props,lead}', to_jsonb('Studio builds, one for each of our practices. Client sites and stores are in the full archive.'::text))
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
      AND e #>> '{props,lead}' = 'Concept builds, one for each of our practices. Client sites and stores are in the full archive.'
  );
