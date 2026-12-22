ALTER TABLE "site_settings" ALTER COLUMN "show_client_logos" SET DEFAULT false;--> statement-breakpoint
-- Honesty fixes from the audit (2026-12-23). Forward-only and idempotent: each statement only
-- changes rows still as they were seeded, so a second run, or a row the owner touched, is a no-op.
--
-- 1. The six fictional sample roles move to drafts. They were seeded as published, so real people
--    could apply to jobs that do not exist. Only rows still exactly as seeded (slug, title and
--    summary) and never saved in the admin (updated_by is null) move. The real roles (sample =
--    false) and any role the owner touched stay as they are, and applications already sent stay
--    in Admin → Applications. The owner can publish a sample role again in Admin → Roles.
UPDATE "jobs" SET "status" = 'draft', "published_at" = NULL, "updated_at" = now()
WHERE "sample" = true AND "status" = 'published' AND "updated_by" IS NULL
  AND ("slug", "title", "summary") IN (VALUES
  ('senior-full-stack-engineer', 'Senior Full-stack Engineer', 'Build client products end to end, from the database to the screen.'),
  ('mobile-engineer', 'Mobile Engineer', 'Build the mobile apps our clients'' customers and teams use every day.'),
  ('product-designer', 'Product Designer', 'Design products and sites from first sketch to shipped screen.'),
  ('ai-engineer', 'AI Engineer', 'Build assistants and automations that do real work for our clients.'),
  ('growth-marketer', 'Growth Marketer', 'Plan and run search, ads and social for our clients.'),
  ('motion-designer', 'Motion Designer', 'Make motion, video and visuals for brands and products.')
);
--> statement-breakpoint
-- 2. "Worked with": the wall showed 12 invented brand logos with no label, which reads as a false
--    client claim. Switch the wall off where it still shows the seeded sample logos and nothing the
--    owner added; a wall with a real mark on it stays on. Runs before step 3, which hides the marks.
UPDATE "site_settings" SET "show_client_logos" = false, "updated_at" = now()
WHERE "show_client_logos" = true
  AND EXISTS (
    SELECT 1 FROM "client_logos" c
    WHERE c."visible" = true AND c."logo" ->> 'path' ~ '^(v[0-9]+/)?samples/logos/'
  )
  AND NOT EXISTS (
    SELECT 1 FROM "client_logos" c
    WHERE c."visible" = true AND coalesce(c."logo" ->> 'path', '') !~ '^(v[0-9]+/)?samples/'
  );
--> statement-breakpoint
-- 3. Hide the seeded sample marks that were never edited. The rows stay; Admin → Logos labels them
--    "Sample, never shown", and the public wall skips any sample logo even if one is shown.
UPDATE "client_logos" SET "visible" = false, "updated_at" = now()
WHERE "visible" = true AND "updated_by" IS NULL
  AND "logo" ->> 'path' ~ '^(v[0-9]+/)?samples/logos/'
  AND "name" IN ('Tidewell Freight', 'Fernhollow', 'Orbitline', 'Kestrel & Vale', 'Halcyra', 'Quillmark', 'Brightloom', 'Marrow & Pine', 'Ondra Health', 'Cinderbox', 'Paperkite', 'Lumora');
