-- Data only: drop Team from a header menu saved in Admin → Site. Team stays in the footer and on /about.
-- A null nav already uses the built-in default, which no longer lists Team. Order of the other items is kept.
UPDATE "site_settings"
SET "nav" = jsonb_set(
  "nav",
  '{items}',
  COALESCE(
    (
      SELECT jsonb_agg(e.item ORDER BY e.pos)
      FROM jsonb_array_elements("nav"->'items') WITH ORDINALITY AS e(item, pos)
      WHERE rtrim(e.item->>'href', '/') IS DISTINCT FROM '/team'
    ),
    '[]'::jsonb
  )
)
WHERE "nav" IS NOT NULL
  AND jsonb_typeof("nav"->'items') = 'array'
  AND EXISTS (
    SELECT 1 FROM jsonb_array_elements("nav"->'items') AS t(item) WHERE rtrim(t.item->>'href', '/') = '/team'
  );
