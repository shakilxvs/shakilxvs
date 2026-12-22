-- XVSTask legacy database fixture for the migration tests. Schema = db/schema.sql + the five
-- migrations on the production branch + the drift tables the live code writes (activity_log,
-- workspace_settings, owner_reminder_email_runs, whatsapp_notification_logs). Fictional data only.
-- The category seed trigger is left out on purpose: categories are inserted explicitly.

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text NOT NULL,
  display_name text NOT NULL,
  email text,
  password_salt text NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('member','owner')),
  active boolean NOT NULL DEFAULT true,
  token_version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  whatsapp_number text,
  whatsapp_notifications_enabled boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX users_username_lower_uq ON users (lower(username));
CREATE UNIQUE INDEX users_email_lower_uq ON users (lower(email)) WHERE email IS NOT NULL;

CREATE TABLE businesses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
  website_url text,
  position integer NOT NULL DEFAULT 0,
  archived boolean NOT NULL DEFAULT false,
  notification_email text,
  email_notifications boolean NOT NULL DEFAULT false,
  created_by_user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX businesses_name_uq ON businesses (lower(name));

CREATE TABLE business_assignments (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  permission text NOT NULL DEFAULT 'read' CHECK (permission IN ('read','write')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, business_id)
);

CREATE TABLE categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 40),
  icon text NOT NULL DEFAULT 'tag' CHECK (char_length(icon) <= 40),
  color text NOT NULL DEFAULT '#668575',
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, business_id)
);
CREATE UNIQUE INDEX categories_business_name_uq ON categories (business_id, lower(name));

CREATE TABLE tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  category_id uuid,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 200),
  description text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '' CHECK (char_length(notes) <= 5000),
  status text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','in_progress','done')),
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high','urgent')),
  created_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Dhaka')::date,
  start_date date,
  deadline date,
  completed_at timestamptz,
  completion_note text,
  delayed_notified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (category_id, business_id) REFERENCES categories(id, business_id) ON DELETE SET NULL (category_id),
  CHECK (start_date IS NULL OR deadline IS NULL OR deadline >= start_date)
);

CREATE TABLE task_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  cloudinary_asset_id text NOT NULL UNIQUE,
  cloudinary_public_id text NOT NULL,
  resource_type text NOT NULL CHECK (resource_type IN ('image','raw')),
  delivery_type text NOT NULL DEFAULT 'authenticated' CHECK (delivery_type='authenticated'),
  format text,
  version bigint,
  file_name text NOT NULL CHECK (length(file_name) BETWEEN 1 AND 180),
  mime_type text NOT NULL,
  size_bytes bigint NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 10485760),
  uploaded_by_username text NOT NULL DEFAULT 'unknown',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE activity_log (
  id bigserial PRIMARY KEY,
  actor_id text,
  actor_username text NOT NULL,
  actor_display_name text NOT NULL,
  event_type text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  business_id text,
  title text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE workspace_settings (
  setting_key text PRIMARY KEY,
  setting_value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE owner_reminder_email_runs (
  run_key text PRIMARY KEY,
  local_date date NOT NULL,
  days_before integer NOT NULL,
  recipient_email text NOT NULL,
  status text NOT NULL,
  task_count integer NOT NULL DEFAULT 0,
  email_payload jsonb,
  provider_id text,
  error_message text,
  sent_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE whatsapp_notification_logs (
  id bigserial PRIMARY KEY,
  recipient_user_id uuid,
  business_id uuid,
  task_id uuid,
  event_type text NOT NULL,
  recipient_number text NOT NULL,
  status text NOT NULL,
  error_message text,
  wamid text,
  sent_at timestamptz,
  delivered_at timestamptz,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- data (fictional)

INSERT INTO users (id, username, display_name, email, password_salt, password_hash, role, active, created_at) VALUES
  ('10000000-0000-4000-8000-000000000001', 'owner', 'Owner', 'owner@example.com', 'x', 'x', 'owner', true, '2026-11-24T10:00:00Z'),
  ('10000000-0000-4000-8000-000000000002', 'alice', 'Alice Writer', 'Alice@Example.com', 'x', 'x', 'member', true, '2026-11-24T11:00:00Z'),
  ('10000000-0000-4000-8000-000000000003', 'bob', 'Bob Reader', 'bob@example.com', 'x', 'x', 'member', true, '2026-11-25T09:00:00Z'),
  ('10000000-0000-4000-8000-000000000004', 'carol', 'Carol Away', 'carol@example.com', 'x', 'x', 'member', false, '2026-11-26T09:00:00Z');

INSERT INTO businesses (id, name, website_url, position, archived, notification_email, email_notifications, created_by_user_id, created_at, updated_at) VALUES
  ('20000000-0000-4000-8000-000000000001', 'Acme Store', 'https://acme.example.com', 1, false, 'ops@example.com, not-an-email; Team@Example.com ops@example.com', true, NULL, '2026-11-24T10:05:00Z', '2026-12-01T08:00:00Z'),
  ('20000000-0000-4000-8000-000000000002', 'Beta Shop', NULL, 2, true, NULL, false, NULL, '2026-11-24T10:06:00Z', '2026-12-05T08:00:00Z'),
  ('20000000-0000-4000-8000-000000000003', 'Gamma Lab', NULL, 3, false, '', false, '10000000-0000-4000-8000-000000000002', '2026-11-28T10:00:00Z', '2026-11-28T10:00:00Z');

INSERT INTO business_assignments (user_id, business_id, permission, created_at) VALUES
  ('10000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', 'write', '2026-11-24T11:05:00Z'),
  ('10000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000003', 'write', '2026-11-28T10:00:00Z'),
  ('10000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000001', 'read', '2026-11-25T09:05:00Z'),
  ('10000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000002', 'read', '2026-11-26T09:05:00Z');

INSERT INTO categories (id, business_id, name, icon, color, position, created_at, updated_at) VALUES
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'Shopify', 'shopping-bag', '#4f7b65', 1, '2026-11-24T10:05:00Z', '2026-11-24T10:05:00Z'),
  ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', 'Design', 'palette', '#a8758b', 7, '2026-11-24T10:05:00Z', '2026-11-24T10:05:00Z'),
  ('30000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000002', 'Other', 'shapes', '#8a857e', 32, '2026-11-24T10:06:00Z', '2026-11-24T10:06:00Z'),
  ('30000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000003', 'Research', 'microscope', '#9278a7', 29, '2026-11-28T10:00:00Z', '2026-11-28T10:00:00Z');

INSERT INTO tasks (id, business_id, category_id, title, description, notes, status, priority, created_date, start_date, deadline, completed_at, completion_note, delayed_notified_at, created_at, updated_at) VALUES
  ('40000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'Set up the Shopify theme',
   '<p>Install the theme and configure the <strong>header</strong>, footer and collection pages. Check every template on mobile and desktop, then send the preview link. Keep the old theme unpublished as a backup. Make sure the cart drawer works with the discount app and the shipping banner.</p><ul><li>Header</li><li>Footer</li></ul>',
   'Private: client prefers dark header.', 'in_progress', 'high', '2026-12-01', '2026-12-01', '2026-12-20', NULL, NULL, '2026-12-21T03:00:00Z', '2026-12-01T08:00:00Z', '2026-12-10T08:00:00Z'),
  ('40000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', 'Design the sale banner', '<p>Banner for the winter sale.</p>', '', 'done', 'normal', '2026-12-02', NULL, '2026-12-05', '2026-12-04T12:00:00Z', 'Sent three sizes.', NULL, '2026-12-02T08:00:00Z', '2026-12-04T12:00:00Z'),
  ('40000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000002', NULL, 'Archive old products', '', '', 'todo', 'low', '2026-12-03', NULL, NULL, NULL, NULL, NULL, '2026-12-03T08:00:00Z', '2026-12-03T08:00:00Z'),
  ('40000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000004', 'Supplier research', '<p>Find three suppliers.</p>', '', 'todo', 'urgent', '2026-12-10', '2026-12-10', '2027-01-15', NULL, NULL, NULL, '2026-12-10T08:00:00Z', '2026-12-10T08:00:00Z');

INSERT INTO task_attachments (id, task_id, cloudinary_asset_id, cloudinary_public_id, resource_type, format, version, file_name, mime_type, size_bytes, uploaded_by_username, created_at) VALUES
  ('50000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 'asset-0001', 'XVSTASK/Task Attachments/header-mock', 'image', 'png', 1733000000, 'header-mock.png', 'image/png', 204800, 'alice', '2026-12-01T09:00:00Z'),
  ('50000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000002', 'asset-0002', 'XVSTASK/Task Attachments/brief.pdf', 'raw', NULL, 1733000001, 'brief.pdf', 'application/pdf', 512000, 'owner', '2026-12-02T09:00:00Z');

INSERT INTO activity_log (actor_id, actor_username, actor_display_name, event_type, entity_type, entity_id, business_id, title, details, created_at) VALUES
  ('10000000-0000-4000-8000-000000000002', 'alice', 'Alice Writer', 'task.created', 'task', '40000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'Created task "Set up the Shopify theme"', '{"status":"todo","priority":"high"}', '2026-12-01T08:00:00Z'),
  (NULL, 'taskxvs-system', 'XVSTASK system', 'task.delayed', 'task', '40000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'Task delayed: "Set up the Shopify theme"', '{"deadline":"2026-12-20"}', '2026-12-21T03:00:00Z'),
  ('owner', 'owner', 'Owner', 'business.deleted', 'business', 'gone', 'legacy-text-id', 'Deleted business "Old Co"', '{}', '2026-11-30T10:00:00Z');

INSERT INTO workspace_settings (setting_key, setting_value) VALUES
  ('owner_notification_preferences', '{"activity_email":"Owner@Example.com","activity_email_enabled":true,"deadline_reminders_enabled":true,"timezone":"America/New_York"}'),
  ('owner_whatsapp', '{"number":"+10000000000","enabled":false}');

INSERT INTO owner_reminder_email_runs (run_key, local_date, days_before, recipient_email, status, task_count, email_payload, provider_id, sent_at, updated_at) VALUES
  ('taskxvs-deadline-2026-12-18-2d', '2026-12-18', 2, 'owner@example.com', 'sent', 1, '{"tasks":["40000000-0000-4000-8000-000000000001"]}', 'msg_0001', '2026-12-18T14:05:00Z', '2026-12-18T14:05:00Z');

INSERT INTO whatsapp_notification_logs (recipient_user_id, business_id, task_id, event_type, recipient_number, status, created_at) VALUES
  ('10000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 'task.created', '+10000000001', 'sent', '2026-12-01T08:00:05Z'),
  (NULL, NULL, NULL, 'connection_test', '+10000000000', 'failed', '2026-12-02T08:00:00Z');
