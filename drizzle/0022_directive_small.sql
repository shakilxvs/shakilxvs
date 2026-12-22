-- Brand casing (data only, forward-only): the brand is always lowercase "shakilxvs".
-- LogBook rows seeded or imported before this fix carry "ShakilXVS" in their image alt text.
-- Only that exact, case-sensitive substring is replaced, and only in rows that still hold it,
-- so this is idempotent, safe on a fresh database (no rows match) and never touches other edits.

-- 1. LogBook image alt text (log_posts.media->>'alt').
UPDATE "log_posts"
SET "media" = jsonb_set("media", '{alt}', to_jsonb(replace("media"->>'alt', 'ShakilXVS', 'shakilxvs'))), "updated_at" = now()
WHERE "media" IS NOT NULL AND jsonb_typeof("media") = 'object' AND strpos("media"->>'alt', 'ShakilXVS') > 0;
--> statement-breakpoint

-- 2. LogBook titles, captions and places.
UPDATE "log_posts"
SET
  "title" = replace("title", 'ShakilXVS', 'shakilxvs'),
  "caption" = replace("caption", 'ShakilXVS', 'shakilxvs'),
  "place" = replace("place", 'ShakilXVS', 'shakilxvs'),
  "updated_at" = now()
WHERE strpos("title", 'ShakilXVS') > 0 OR strpos("caption", 'ShakilXVS') > 0 OR strpos(coalesce("place", ''), 'ShakilXVS') > 0;
--> statement-breakpoint

-- 3. Media library alt text (the same pictures may be listed there).
UPDATE "media"
SET "alt" = replace("alt", 'ShakilXVS', 'shakilxvs'), "updated_at" = now()
WHERE strpos("alt", 'ShakilXVS') > 0;
