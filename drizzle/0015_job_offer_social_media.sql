ALTER TABLE "jobs" ADD COLUMN IF NOT EXISTS "offer" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
-- Data: the "Social Media & Marketing Associate" role and its application form (owner request, 2026-12-22).
-- Forward-only and idempotent (IF NOT EXISTS, fixed form id, ON CONFLICT DO NOTHING), so it is safe on a DB that already ran it and admin edits are never overwritten.
INSERT INTO "forms" ("id", "name", "description", "status")
VALUES ('7f3c2a10-0d6e-4c51-9b8e-2d4f6a1c0014', 'Social Media & Marketing', 'Questions for the Social Media & Marketing Associate role.', 'active')
ON CONFLICT ("id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "form_fields" ("form_id", "key", "type", "label", "help", "required", "options", "config", "sort_order") VALUES
('7f3c2a10-0d6e-4c51-9b8e-2d4f6a1c0014', 'phone', 'phone', 'Phone number', 'Include the country code, for example +880 1712 345678.', true, '{}', '{}', 1),
('7f3c2a10-0d6e-4c51-9b8e-2d4f6a1c0014', 'gender', 'select', 'Gender', 'This role is open to female candidates only.', true, ARRAY['Female', 'Male', 'Other'], '{}', 2),
('7f3c2a10-0d6e-4c51-9b8e-2d4f6a1c0014', 'location', 'text', 'City and country', 'For example Dhaka, Bangladesh.', true, '{}', '{"maxLength":120}', 3),
('7f3c2a10-0d6e-4c51-9b8e-2d4f6a1c0014', 'english-level', 'select', 'Your English level', '', true, ARRAY['Basic', 'Conversational', 'Fluent', 'Native'], '{}', 4),
('7f3c2a10-0d6e-4c51-9b8e-2d4f6a1c0014', 'devices', 'multiselect', 'Which devices do you have?', 'Pick all that apply.', true, ARRAY['Laptop', 'Desktop', 'Tablet'], '{}', 5),
('7f3c2a10-0d6e-4c51-9b8e-2d4f6a1c0014', 'weekly-hours', 'number', 'Hours you can give each week', 'The role needs about 4 to 5 hours a week.', true, '{}', '{"min":1,"max":60}', 6),
('7f3c2a10-0d6e-4c51-9b8e-2d4f6a1c0014', 'start-date', 'date', 'Earliest start date', '', true, '{}', '{}', 7),
('7f3c2a10-0d6e-4c51-9b8e-2d4f6a1c0014', 'expected-salary', 'text', 'Expected salary', 'Per month, with the currency. For example 15,000 BDT.', true, '{}', '{"maxLength":80}', 8),
('7f3c2a10-0d6e-4c51-9b8e-2d4f6a1c0014', 'social-profile', 'url', 'Your social profile', 'Your Instagram or Facebook profile.', true, '{}', '{}', 9),
('7f3c2a10-0d6e-4c51-9b8e-2d4f6a1c0014', 'social-profile-2', 'url', 'Another social profile', 'TikTok, LinkedIn or a second account.', false, '{}', '{}', 10),
('7f3c2a10-0d6e-4c51-9b8e-2d4f6a1c0014', 'portfolio', 'url', 'Portfolio', 'Posts, Reels or designs you have made.', false, '{}', '{}', 11),
('7f3c2a10-0d6e-4c51-9b8e-2d4f6a1c0014', 'why-you', 'textarea', 'Why you?', 'A few lines on why you would be good at this.', true, '{}', '{"maxLength":2000}', 12),
('7f3c2a10-0d6e-4c51-9b8e-2d4f6a1c0014', 'cv', 'file', 'CV', 'PDF or Word, up to 10 MB. Only the hiring team can open it.', true, '{}', '{"accept":"documents","maxMb":10}', 13),
('7f3c2a10-0d6e-4c51-9b8e-2d4f6a1c0014', 'referrer-name', 'text', 'Who referred you?', 'Their name, if someone told you about this role.', false, '{}', '{"maxLength":120}', 14),
('7f3c2a10-0d6e-4c51-9b8e-2d4f6a1c0014', 'referrer-phone', 'phone', 'Their phone number', '', false, '{}', '{}', 15)
ON CONFLICT ("form_id", "key") DO NOTHING;
--> statement-breakpoint
INSERT INTO "jobs" (
  "slug", "title", "department", "location", "remote", "employment_type", "summary",
  "responsibilities", "offer", "requirements", "nice_to_have", "process", "pay",
  "posted_on", "sample", "form_id", "sort_order", "status", "published_at"
) VALUES (
  'social-media-marketing',
  'Social Media & Marketing Associate',
  'growth',
  'Remote',
  'remote',
  'PART_TIME',
  'Run our Instagram and Facebook day to day, send a weekly email campaign and make the images and Reels behind them. Remote and part-time: about 4 to 5 hours a week on average.',
  ARRAY[
    'Post on Instagram and Facebook every day.',
    'Schedule one email campaign each week, using the templates we provide.',
    'Make the images and Reels for our posts.'
  ],
  ARRAY[
    'Every tool and AI service the work needs, paid for by us.',
    'Ready-made email templates for the weekly campaign.',
    'Pay agreed with you, based on your expertise and what you expect.',
    'Fully remote work.'
  ],
  ARRAY[
    'Female candidates only.',
    'Strong written and spoken English.',
    'About 4 to 5 hours a week, every week.',
    'A laptop, desktop or tablet to work on.'
  ],
  ARRAY['Posts, Reels or designs you can show us.'],
  '[{"title":"Apply","text":"A short form and your CV."},{"title":"Screening","text":"We read every application."},{"title":"Interview","text":"A conversation about real work."},{"title":"Offer","text":"Then onboarding in the team hub."}]'::jsonb,
  'Negotiable',
  '2026-12-22',
  false,
  '7f3c2a10-0d6e-4c51-9b8e-2d4f6a1c0014',
  0,
  'published',
  now()
)
ON CONFLICT ("slug") DO NOTHING;
