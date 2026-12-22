-- No sample mark on public pages (owner, 2026-12-22). The `sample` flag stays admin-only (badge,
-- Replace, "Remove all samples"); public slugs and copy must not say "sample". This renames the
-- seeded sample LogBook posts and shop items to plain slugs, drops their "this is a sample"
-- copy, clears the "Sample" tag on the careers team-hub preview card, and swaps the home hero's
-- made-up example.com bar text for plain captions. Forward-only and idempotent: each statement changes only rows that still hold the old
-- value, never a row the owner has edited, and never takes a slug that is already in use.
-- Nothing is deleted. The insert-missing seed that runs after this finds the new slugs in place.

-- 1. LogBook: sample post slugs (/log/<slug>) and the two "slot" captions.
UPDATE "log_posts" SET "slug" = 'slow-mornings', "updated_at" = now()
WHERE "slug" = 'sample-note-1' AND "sample" = true
  AND NOT EXISTS (SELECT 1 FROM "log_posts" WHERE "slug" = 'slow-mornings');
--> statement-breakpoint
UPDATE "log_posts" SET "slug" = 'rain-on-the-tin-roof', "updated_at" = now()
WHERE "slug" = 'sample-audio-1' AND "sample" = true
  AND NOT EXISTS (SELECT 1 FROM "log_posts" WHERE "slug" = 'rain-on-the-tin-roof');
--> statement-breakpoint
UPDATE "log_posts" SET "slug" = 'ferry-ride-early-fog', "updated_at" = now()
WHERE "slug" = 'sample-video-1' AND "sample" = true
  AND NOT EXISTS (SELECT 1 FROM "log_posts" WHERE "slug" = 'ferry-ride-early-fog');
--> statement-breakpoint
UPDATE "log_posts" SET "caption" = 'Rain on the tin roof, a short voice memo.', "updated_at" = now()
WHERE "sample" = true AND "caption" = 'A voice memo slot. Audio posts play here once uploaded.';
--> statement-breakpoint
UPDATE "log_posts" SET "caption" = 'Ferry ride in the early fog, a short clip.', "updated_at" = now()
WHERE "sample" = true AND "caption" = 'A video slot. Clips play here once uploaded.';
--> statement-breakpoint

-- 2. Shop: the sample drop's slug, name and story.
UPDATE "drops" SET "slug" = 'studio-basics', "updated_at" = now()
WHERE "slug" = 'sample-drop' AND "sample" = true
  AND NOT EXISTS (SELECT 1 FROM "drops" WHERE "slug" = 'studio-basics');
--> statement-breakpoint
UPDATE "drops" SET "name" = 'Studio basics', "updated_at" = now()
WHERE "sample" = true AND "name" = 'Sample drop';
--> statement-breakpoint
UPDATE "drops"
SET "story" = 'The everyday pieces we wear and use in the studio: a heavy tee, a light runner and a free field-notes PDF.',
    "updated_at" = now()
WHERE "sample" = true
  AND "story" = E'A sample drop so the shop has something to show while it is being set up. Replace it with the first real drop, then archive this one.\n\nEvery product here is a labelled sample.';
--> statement-breakpoint

-- 3. Shop: sample product slugs (/shop/<slug>) and the closing "This is a sample product" note.
UPDATE "products" SET "slug" = 'studio-tee', "updated_at" = now()
WHERE "slug" = 'sample-studio-tee' AND "sample" = true
  AND NOT EXISTS (SELECT 1 FROM "products" WHERE "slug" = 'studio-tee');
--> statement-breakpoint
UPDATE "products" SET "slug" = 'everyday-runner', "updated_at" = now()
WHERE "slug" = 'sample-everyday-runner' AND "sample" = true
  AND NOT EXISTS (SELECT 1 FROM "products" WHERE "slug" = 'everyday-runner');
--> statement-breakpoint
UPDATE "products" SET "slug" = 'field-notes-pdf', "updated_at" = now()
WHERE "slug" = 'sample-field-notes-pdf' AND "sample" = true
  AND NOT EXISTS (SELECT 1 FROM "products" WHERE "slug" = 'field-notes-pdf');
--> statement-breakpoint
UPDATE "products"
SET "description" = replace("description", E'\n\nThis is a sample product. Replace it or archive it before the shop opens.', ''),
    "updated_at" = now()
WHERE "sample" = true
  AND strpos("description", E'\n\nThis is a sample product. Replace it or archive it before the shop opens.') > 0;
--> statement-breakpoint

-- 4. Careers team-hub preview card (draft and live): no "Sample" tag or label, unless the owner
--    already changed them.
UPDATE "page_sections" SET "props" = jsonb_set("props", '{hubTag}', to_jsonb(''::text)), "updated_at" = now()
WHERE "type" = 'careers.hero' AND "props" ->> 'hubTag' = 'Sample';
--> statement-breakpoint
UPDATE "pages" p
SET "published" = jsonb_set(p."published", '{sections}', (
  SELECT jsonb_agg(
    CASE
      WHEN e ->> 'type' = 'careers.hero' AND e #>> '{props,hubTag}' = 'Sample'
        THEN jsonb_set(e, '{props,hubTag}', to_jsonb(''::text))
      ELSE e
    END
    ORDER BY i
  )
  FROM jsonb_array_elements(p."published" -> 'sections') WITH ORDINALITY AS x(e, i)
)), "updated_at" = now()
WHERE jsonb_typeof(p."published" -> 'sections') = 'array'
  AND EXISTS (
    SELECT 1 FROM jsonb_array_elements(p."published" -> 'sections') e
    WHERE e ->> 'type' = 'careers.hero' AND e #>> '{props,hubTag}' = 'Sample'
  );
--> statement-breakpoint
UPDATE "page_sections" SET "props" = jsonb_set("props", '{hubLabel}', to_jsonb('Preview of the team hub: a first-week checklist'::text)), "updated_at" = now()
WHERE "type" = 'careers.hero' AND "props" ->> 'hubLabel' = 'Sample preview of the team hub: a first-week checklist';
--> statement-breakpoint
UPDATE "pages" p
SET "published" = jsonb_set(p."published", '{sections}', (
  SELECT jsonb_agg(
    CASE
      WHEN e ->> 'type' = 'careers.hero' AND e #>> '{props,hubLabel}' = 'Sample preview of the team hub: a first-week checklist'
        THEN jsonb_set(e, '{props,hubLabel}', to_jsonb('Preview of the team hub: a first-week checklist'::text))
      ELSE e
    END
    ORDER BY i
  )
  FROM jsonb_array_elements(p."published" -> 'sections') WITH ORDINALITY AS x(e, i)
)), "updated_at" = now()
WHERE jsonb_typeof(p."published" -> 'sections') = 'array'
  AND EXISTS (
    SELECT 1 FROM jsonb_array_elements(p."published" -> 'sections') e
    WHERE e ->> 'type' = 'careers.hero' AND e #>> '{props,hubLabel}' = 'Sample preview of the team hub: a first-week checklist'
  );
--> statement-breakpoint

-- 5. Home hero product tabs (draft and live): plain captions, not example.com addresses. Only
--    tabs that still hold the old default change.
UPDATE "page_sections" SET "props" = jsonb_set("props", '{tabs}', (
  SELECT jsonb_agg(
      CASE t ->> 'url'
        WHEN 'ops.example.com/today' THEN jsonb_set(t, '{url}', to_jsonb('Ops console, today'::text))
        WHEN 'store.example.com/bag' THEN jsonb_set(t, '{url}', to_jsonb('Storefront, your bag'::text))
        WHEN 'support.example.com/inbox' THEN jsonb_set(t, '{url}', to_jsonb('Support inbox'::text))
        ELSE t
      END
    ORDER BY i)
  FROM jsonb_array_elements("props" -> 'tabs') WITH ORDINALITY AS x(t, i)
)), "updated_at" = now()
WHERE "type" = 'home.hero' AND jsonb_typeof("props" -> 'tabs') = 'array'
  AND EXISTS (SELECT 1 FROM jsonb_array_elements("props" -> 'tabs') t WHERE t ->> 'url' IN ('ops.example.com/today', 'store.example.com/bag', 'support.example.com/inbox'));
--> statement-breakpoint
UPDATE "pages" p
SET "published" = jsonb_set(p."published", '{sections}', (
  SELECT jsonb_agg(
    CASE
      WHEN e ->> 'type' = 'home.hero' AND jsonb_typeof(e #> '{props,tabs}') = 'array' AND jsonb_array_length(e #> '{props,tabs}') > 0
        THEN jsonb_set(e, '{props,tabs}', (
          SELECT jsonb_agg(
      CASE t ->> 'url'
        WHEN 'ops.example.com/today' THEN jsonb_set(t, '{url}', to_jsonb('Ops console, today'::text))
        WHEN 'store.example.com/bag' THEN jsonb_set(t, '{url}', to_jsonb('Storefront, your bag'::text))
        WHEN 'support.example.com/inbox' THEN jsonb_set(t, '{url}', to_jsonb('Support inbox'::text))
        ELSE t
      END
          ORDER BY j)
          FROM jsonb_array_elements(e #> '{props,tabs}') WITH ORDINALITY AS y(t, j)
        ))
      ELSE e
    END
    ORDER BY i
  )
  FROM jsonb_array_elements(p."published" -> 'sections') WITH ORDINALITY AS x(e, i)
)), "updated_at" = now()
WHERE jsonb_typeof(p."published" -> 'sections') = 'array'
  AND EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p."published" -> 'sections') e,
      jsonb_array_elements(CASE WHEN jsonb_typeof(e #> '{props,tabs}') = 'array' THEN e #> '{props,tabs}' ELSE '[]'::jsonb END) t
    WHERE e ->> 'type' = 'home.hero' AND t ->> 'url' IN ('ops.example.com/today', 'store.example.com/bag', 'support.example.com/inbox')
  );
