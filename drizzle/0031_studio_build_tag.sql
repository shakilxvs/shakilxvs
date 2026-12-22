-- Honest /work (strict audit): a project without a client gets a quiet "Studio build" tag on its
-- card and case study (owner-editable wording, hideable per project), and the /work intro stops
-- saying every entry is live for real clients. Additive and idempotent: the columns default to
-- "tag shown, default wording"; copy moves only where it is still the old built-in text, so
-- anything the owner wrote stays.
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "studio_tag" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "show_studio_tag" boolean DEFAULT true NOT NULL;--> statement-breakpoint

-- The /work intro (page builder draft).
UPDATE "page_sections"
SET "props" = jsonb_set("props", '{lead}', to_jsonb('Client launches and studio builds.'::text)), "updated_at" = now()
WHERE "type" = 'work.grid'
  AND "props" ->> 'lead' = 'Sites, stores and software, live for real clients.';
--> statement-breakpoint

-- The /work intro (live snapshot).
UPDATE "pages" p
SET "published" = jsonb_set(p."published", '{sections}', (
  SELECT jsonb_agg(
    CASE
      WHEN e ->> 'type' = 'work.grid'
        AND e #>> '{props,lead}' = 'Sites, stores and software, live for real clients.'
        THEN jsonb_set(e, '{props,lead}', to_jsonb('Client launches and studio builds.'::text))
      ELSE e
    END
    ORDER BY i
  )
  FROM jsonb_array_elements(p."published" -> 'sections') WITH ORDINALITY AS x(e, i)
)), "updated_at" = now()
WHERE jsonb_typeof(p."published" -> 'sections') = 'array'
  AND EXISTS (
    SELECT 1 FROM jsonb_array_elements(p."published" -> 'sections') e
    WHERE e ->> 'type' = 'work.grid'
      AND e #>> '{props,lead}' = 'Sites, stores and software, live for real clients.'
  );
--> statement-breakpoint

-- The /work search description, in the page and in its live snapshot.
UPDATE "pages"
SET "seo" = jsonb_set("seo", '{description}', to_jsonb('Selected work: client launches and studio builds, from websites and Shopify stores to custom software.'::text)), "updated_at" = now()
WHERE "slug" = 'work'
  AND "seo" ->> 'description' = 'Selected work: websites, Shopify stores and custom software, live for real clients.';
--> statement-breakpoint
UPDATE "pages"
SET "published" = jsonb_set("published", '{seo,description}', to_jsonb('Selected work: client launches and studio builds, from websites and Shopify stores to custom software.'::text)), "updated_at" = now()
WHERE "slug" = 'work'
  AND jsonb_typeof("published" -> 'seo') = 'object'
  AND "published" #>> '{seo,description}' = 'Selected work: websites, Shopify stores and custom software, live for real clients.';
