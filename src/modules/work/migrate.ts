import { createHash } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { Db } from "@/lib/db";
import {
  roles,
  settings,
  users,
  workActivityLog,
  workBusinesses,
  workBusinessMembers,
  workCategories,
  workLegacyUserMap,
  workLegacyWhatsappLog,
  workMembers,
  workReminderRuns,
  workTaskAttachments,
  workTasks,
} from "@/lib/db/schema";
import { DEFAULT_OWNER_ZONE } from "./constants";
import { isValidZone } from "./dates";
import { OWNER_PREFS_KEY } from "./settings";
import { parseEmailList } from "./text";

/**
 * XVSTask → Work data migration (docs/XVSTASK-MIGRATION.md §4). The CLI is
 * scripts/xvstask-migrate.ts; this file is the testable core.
 *
 * - The source is only ever SELECTed from (the CLI also opens it read-only).
 * - Transform is pure: legacy rows + a snapshot of target users -> the rows to insert, plus
 *   rejects (any reject stops the run before a single write) and warnings (reported).
 * - Import is one transaction, `ON CONFLICT DO NOTHING` everywhere, so a rerun is a no-op.
 * - Verification reads every imported row back and compares a canonical hash per row with the
 *   hash of the planned row, table by table, plus counts and aggregates.
 * - No side effects: no emails, no Cloudinary calls, no Better Auth sign-up.
 */

export type Source = { query<T = Record<string, unknown>>(text: string): Promise<T[]> };
type Row = Record<string, unknown>;

// ------------------------------------------------------------------ helpers

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

/** Deterministic UUID (v5 layout, SHA-1) for legacy ids that aren't UUIDs (e.g. a bigserial activity id). */
export function stableUuid(namespace: string, value: string): string {
  const h = createHash("sha1").update(`${namespace}:${value}`).digest();
  h[6] = (h[6] & 0x0f) | 0x50;
  h[8] = (h[8] & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString("hex");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

export function toDate(v: unknown): Date | null {
  if (v === null || v === undefined || v === "") return null;
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d;
}

const str = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));
const dateStr = (v: unknown): string | null => {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).slice(0, 10);
};

/** Canonical JSON: sorted keys, dates as ISO, long text hashed. Same input -> same string. */
export function canonical(value: unknown): string {
  const norm = (v: unknown): unknown => {
    if (v instanceof Date) return v.toISOString();
    if (typeof v === "bigint") return v.toString();
    if (Array.isArray(v)) return v.map(norm);
    if (v && typeof v === "object") return Object.fromEntries(Object.keys(v as Row).sort().map((k) => [k, norm((v as Row)[k])]));
    if (typeof v === "string" && v.length > 256) return `sha256:${createHash("sha256").update(v).digest("hex")}`;
    return v ?? null;
  };
  return JSON.stringify(norm(value));
}

export const rowHash = (row: Row) => createHash("sha256").update(canonical(row)).digest("hex");

export function tableDigest(rows: Row[]): string {
  return createHash("sha256")
    .update(rows.map(rowHash).sort().join("\n"))
    .digest("hex");
}

// ------------------------------------------------------------------ extract

export type Legacy = {
  users: Row[];
  businesses: Row[];
  assignments: Row[];
  categories: Row[];
  tasks: Row[];
  attachments: Row[];
  activity: Row[];
  settings: Row[];
  reminderRuns: Row[];
  whatsapp: Row[];
  missing: string[];
};

async function columns(src: Source, table: string): Promise<Set<string> | null> {
  const rows = await src.query<{ column_name: string }>(
    `select column_name from information_schema.columns where table_schema = 'public' and table_name = '${table}'`,
  );
  return rows.length ? new Set(rows.map((r) => r.column_name)) : null;
}

/** `col` when the column exists in the live table, else a typed NULL/default (schema drift). */
const pick = (cols: Set<string>, name: string, fallback: string, cast = "") => (cols.has(name) ? `${name}${cast} as ${name}` : `${fallback} as ${name}`);

/** Reads every table the migration needs. SELECT only. Missing drift tables read as empty. */
export async function extract(src: Source): Promise<Legacy> {
  const missing: string[] = [];
  const read = async (table: string, build: (c: Set<string>) => string) => {
    const c = await columns(src, table);
    if (!c) {
      missing.push(table);
      return [];
    }
    return src.query<Row>(build(c));
  };
  return {
    users: await read("users", (c) => `select id::text as id, username, display_name, email, role, ${pick(c, "active", "true")}, created_at from users order by id`),
    businesses: await read(
      "businesses",
      (c) =>
        `select id::text as id, name, ${pick(c, "website_url", "null::text")}, position, archived, ${pick(c, "notification_email", "null::text")}, ${pick(c, "email_notifications", "false")}, ${pick(c, "created_by_user_id", "null::text", "::text")}, created_at, updated_at from businesses order by id`,
    ),
    assignments: await read("business_assignments", () => `select user_id::text as user_id, business_id::text as business_id, permission, created_at from business_assignments order by user_id, business_id`),
    categories: await read("categories", () => `select id::text as id, business_id::text as business_id, name, icon, color, position, created_at, updated_at from categories order by id`),
    tasks: await read(
      "tasks",
      (c) =>
        `select id::text as id, business_id::text as business_id, category_id::text as category_id, title, description, notes, status, priority, created_date::text as created_date, start_date::text as start_date, deadline::text as deadline, completed_at, ${pick(c, "completion_note", "null::text")}, ${pick(c, "delayed_notified_at", "null::timestamptz")}, created_at, updated_at from tasks order by id`,
    ),
    attachments: await read(
      "task_attachments",
      () =>
        `select id::text as id, task_id::text as task_id, cloudinary_asset_id, cloudinary_public_id, resource_type, delivery_type, format, version::text as version, file_name, mime_type, size_bytes::text as size_bytes, uploaded_by_username, created_at from task_attachments order by id`,
    ),
    activity: await read(
      "activity_log",
      () =>
        `select id::text as id, actor_id::text as actor_id, actor_username, actor_display_name, event_type, entity_type, entity_id::text as entity_id, business_id::text as business_id, title, details, created_at from activity_log order by created_at, id`,
    ),
    settings: await read("workspace_settings", () => `select setting_key, setting_value from workspace_settings order by setting_key`),
    reminderRuns: await read(
      "owner_reminder_email_runs",
      (c) =>
        `select run_key, local_date::text as local_date, days_before, recipient_email, status, task_count, email_payload, provider_id, error_message, sent_at, ${pick(c, "updated_at", "now()")} from owner_reminder_email_runs order by run_key`,
    ),
    whatsapp: await read("whatsapp_notification_logs", () => `select id::text as id, to_jsonb(w) as row from whatsapp_notification_logs w order by id`),
    missing,
  };
}

// ------------------------------------------------------------------ transform

export type TargetUser = { id: string; email: string; admin: boolean };
export type TransformContext = { targetUsers: TargetUser[]; adminEmails: readonly string[]; ownerEmail?: string };
export type Reject = { table: string; id: string; reason: string };

export type Plan = {
  newUsers: Array<typeof users.$inferInsert>;
  userMap: Array<typeof workLegacyUserMap.$inferInsert>;
  roles: Array<typeof roles.$inferInsert>;
  members: Array<typeof workMembers.$inferInsert>;
  businesses: Array<typeof workBusinesses.$inferInsert>;
  categories: Array<typeof workCategories.$inferInsert>;
  tasks: Array<typeof workTasks.$inferInsert>;
  attachments: Array<typeof workTaskAttachments.$inferInsert>;
  businessMembers: Array<typeof workBusinessMembers.$inferInsert>;
  activity: Array<typeof workActivityLog.$inferInsert>;
  reminderRuns: Array<typeof workReminderRuns.$inferInsert>;
  whatsapp: Array<typeof workLegacyWhatsappLog.$inferInsert>;
  settings: Array<typeof settings.$inferInsert>;
  rejects: Reject[];
  warnings: string[];
};

const STATUSES = new Set(["todo", "in_progress", "done"]);
const PRIORITIES = new Set(["low", "normal", "high", "urgent"]);

export function transform(src: Legacy, ctx: TransformContext): Plan {
  const plan: Plan = {
    newUsers: [],
    userMap: [],
    roles: [],
    members: [],
    businesses: [],
    categories: [],
    tasks: [],
    attachments: [],
    businessMembers: [],
    activity: [],
    reminderRuns: [],
    whatsapp: [],
    settings: [],
    rejects: [],
    warnings: src.missing.map((t) => `Source table ${t} does not exist; treated as empty.`),
  };
  const reject = (table: string, id: unknown, reason: string) => plan.rejects.push({ table, id: String(id ?? ""), reason });
  const admins = new Set(ctx.adminEmails.map((e) => e.toLowerCase()));
  const byEmail = new Map(ctx.targetUsers.map((u) => [u.email.toLowerCase(), u]));

  // Users -> legacy_user_map (+ new accounts for members). Owners map to an existing admin.
  const idMap = new Map<string, string>();
  const byUsername = new Map<string, string>();
  const ownerIds = new Set<string>();
  for (const u of src.users) {
    const legacyId = String(u.id);
    const username = String(u.username ?? "");
    const email = str(u.email)?.trim().toLowerCase() ?? "";
    if (!isUuid(legacyId)) {
      reject("users", legacyId, "Legacy user id is not a UUID.");
      continue;
    }
    if (u.role === "owner") {
      const want = (ctx.ownerEmail ?? email).toLowerCase();
      const target = byEmail.get(want);
      if (!want || !target || !target.admin || !admins.has(want)) {
        reject("users", legacyId, "The XVSTask owner must map to an existing admin account (email in ADMIN_EMAILS with the admin role). Pass --owner-email if the address differs.");
        continue;
      }
      idMap.set(legacyId, target.id);
      ownerIds.add(legacyId);
      plan.userMap.push({ legacyUserId: legacyId, userId: target.id, legacyUsername: username, legacyRole: "owner" });
    } else {
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        reject("users", legacyId, `Member ${username || legacyId} has no valid email, so they couldn't sign in.`);
        continue;
      }
      if (admins.has(email)) {
        reject("users", legacyId, `Member ${username} uses an admin email address.`);
        continue;
      }
      const existing = byEmail.get(email);
      const userId = existing ? existing.id : legacyId;
      if (existing && existing.id !== legacyId) plan.warnings.push(`Member ${username} already has an account (matched by email); it is reused.`);
      if (!existing) {
        plan.newUsers.push({ id: legacyId, name: String(u.display_name || username).slice(0, 80), email, emailVerified: true, createdAt: toDate(u.created_at) ?? undefined });
      }
      idMap.set(legacyId, userId);
      plan.userMap.push({ legacyUserId: legacyId, userId, legacyUsername: username, legacyRole: "member" });
      plan.roles.push({ userId, role: "team" });
      plan.members.push({ userId, active: u.active !== false, legacyUsername: username });
    }
    if (username) byUsername.set(username.toLowerCase(), idMap.get(legacyId)!);
  }

  // Businesses
  const businessIds = new Set<string>();
  for (const b of src.businesses) {
    const id = String(b.id);
    const name = String(b.name ?? "").trim();
    if (!name || name.length > 60) {
      reject("businesses", id, "Name must be 1 to 60 characters.");
      continue;
    }
    const { emails, invalid } = parseEmailList(b.notification_email ?? "");
    if (invalid.length) plan.warnings.push(`Business ${name}: ${invalid.length} notification address(es) aren't valid and were left out.`);
    if (emails.length > 10) plan.warnings.push(`Business ${name}: more than 10 notification addresses; the first 10 are kept.`);
    let createdBy: string | null = null;
    if (b.created_by_user_id) {
      const legacy = String(b.created_by_user_id);
      createdBy = ownerIds.has(legacy) ? null : (idMap.get(legacy) ?? null);
      if (!ownerIds.has(legacy) && !createdBy) plan.warnings.push(`Business ${name}: creator ${legacy} isn't a migrated user; it becomes owner-created.`);
    }
    businessIds.add(id);
    plan.businesses.push({
      id,
      name,
      position: Number(b.position ?? 0),
      websiteUrl: str(b.website_url),
      notificationEmails: emails.slice(0, 10),
      emailNotifications: Boolean(b.email_notifications),
      createdBy,
      archivedAt: b.archived ? (toDate(b.updated_at) ?? toDate(b.created_at)) : null,
      createdAt: toDate(b.created_at)!,
      updatedAt: toDate(b.updated_at)!,
    });
  }

  // Categories
  const catBusiness = new Map<string, string>();
  for (const c of src.categories) {
    const id = String(c.id);
    if (!businessIds.has(String(c.business_id))) {
      reject("categories", id, "Its business isn't being migrated.");
      continue;
    }
    catBusiness.set(id, String(c.business_id));
    plan.categories.push({
      id,
      businessId: String(c.business_id),
      name: String(c.name),
      icon: String(c.icon ?? "tag"),
      color: String(c.color ?? "#668575"),
      position: Number(c.position ?? 0),
      createdAt: toDate(c.created_at)!,
      updatedAt: toDate(c.updated_at)!,
    });
  }

  // Tasks (description kept byte for byte; it is sanitised again on render)
  const taskIds = new Set<string>();
  for (const t of src.tasks) {
    const id = String(t.id);
    const businessId = String(t.business_id);
    if (!businessIds.has(businessId)) {
      reject("tasks", id, "Its business isn't being migrated.");
      continue;
    }
    if (!STATUSES.has(String(t.status)) || !PRIORITIES.has(String(t.priority))) {
      reject("tasks", id, `Unknown status or priority (${String(t.status)}/${String(t.priority)}).`);
      continue;
    }
    let categoryId = str(t.category_id);
    if (categoryId && catBusiness.get(categoryId) !== businessId) {
      plan.warnings.push(`Task ${id}: its category belongs to another business; the category is cleared.`);
      categoryId = null;
    }
    const notes = String(t.notes ?? "");
    if (notes.length > 5000) {
      reject("tasks", id, "Private notes are over 5,000 characters.");
      continue;
    }
    taskIds.add(id);
    plan.tasks.push({
      id,
      businessId,
      categoryId,
      title: String(t.title),
      description: String(t.description ?? ""),
      notes,
      status: t.status as "todo",
      priority: t.priority as "normal",
      createdDate: dateStr(t.created_date)!,
      startDate: dateStr(t.start_date),
      deadline: dateStr(t.deadline),
      completedAt: toDate(t.completed_at),
      completionNote: str(t.completion_note),
      delayedNotifiedAt: toDate(t.delayed_notified_at),
      createdBy: null,
      createdAt: toDate(t.created_at)!,
      updatedAt: toDate(t.updated_at)!,
    });
  }

  // Attachments (metadata only; files stay on Cloudinary under the same public ids)
  for (const a of src.attachments) {
    const id = String(a.id);
    if (!taskIds.has(String(a.task_id))) {
      reject("task_attachments", id, "Its task isn't being migrated.");
      continue;
    }
    const size = Number(a.size_bytes);
    if (!(size > 0 && size <= 10485760) || !["image", "raw"].includes(String(a.resource_type))) {
      reject("task_attachments", id, "Size or resource type is out of range.");
      continue;
    }
    const uploader = String(a.uploaded_by_username ?? "unknown");
    plan.attachments.push({
      id,
      taskId: String(a.task_id),
      cloudinaryAssetId: String(a.cloudinary_asset_id),
      cloudinaryPublicId: String(a.cloudinary_public_id),
      resourceType: String(a.resource_type),
      deliveryType: String(a.delivery_type ?? "authenticated"),
      format: str(a.format),
      version: a.version === null || a.version === undefined ? null : Number(a.version),
      fileName: String(a.file_name),
      mimeType: String(a.mime_type),
      sizeBytes: size,
      uploadedBy: byUsername.get(uploader.toLowerCase()) ?? null,
      uploadedByUsername: uploader,
      createdAt: toDate(a.created_at)!,
    });
  }

  // Assignments -> business_members (the owner sees everything, so owner rows are dropped)
  for (const a of src.assignments) {
    const legacy = String(a.user_id);
    const key = `${legacy}/${String(a.business_id)}`;
    if (ownerIds.has(legacy)) {
      plan.warnings.push("An assignment for the owner was skipped (the owner sees every business).");
      continue;
    }
    const userId = idMap.get(legacy);
    if (!userId) {
      reject("business_assignments", key, "The member wasn't migrated.");
      continue;
    }
    if (!businessIds.has(String(a.business_id))) {
      reject("business_assignments", key, "The business wasn't migrated.");
      continue;
    }
    plan.businessMembers.push({ userId, businessId: String(a.business_id), permission: a.permission === "write" ? "write" : "read", createdAt: toDate(a.created_at)! });
  }

  // Activity log (append-only history; ids that aren't UUIDs get a stable UUID)
  let unparsedBusiness = 0;
  for (const e of src.activity) {
    const legacyId = String(e.id);
    const actor = str(e.actor_id);
    const businessRaw = str(e.business_id);
    if (businessRaw && !isUuid(businessRaw)) unparsedBusiness++;
    plan.activity.push({
      id: isUuid(legacyId) ? legacyId : stableUuid("xvstask-activity", legacyId),
      actorId: actor ? (idMap.get(actor) ?? null) : null,
      actorUsername: String(e.actor_username ?? "unknown"),
      actorDisplayName: String(e.actor_display_name ?? e.actor_username ?? "Unknown"),
      eventType: String(e.event_type),
      entityType: String(e.entity_type),
      entityId: str(e.entity_id),
      businessId: businessRaw && isUuid(businessRaw) ? businessRaw : null,
      title: String(e.title ?? "Workspace change"),
      details: (typeof e.details === "string" ? JSON.parse(e.details) : (e.details ?? {})) as Row,
      createdAt: toDate(e.created_at)!,
    });
  }
  if (unparsedBusiness) plan.warnings.push(`${unparsedBusiness} activity row(s) had a business id that isn't a UUID; kept without a business.`);

  for (const r of src.reminderRuns) {
    plan.reminderRuns.push({
      runKey: String(r.run_key),
      localDate: dateStr(r.local_date)!,
      daysBefore: Number(r.days_before),
      recipientEmail: String(r.recipient_email ?? ""),
      status: String(r.status),
      taskCount: Number(r.task_count ?? 0),
      emailPayload: (r.email_payload ?? null) as Row | null,
      providerId: str(r.provider_id),
      errorMessage: str(r.error_message),
      sentAt: toDate(r.sent_at),
      updatedAt: toDate(r.updated_at) ?? undefined,
    });
  }

  for (const w of src.whatsapp) plan.whatsapp.push({ id: Number(w.id), row: (typeof w.row === "string" ? JSON.parse(w.row) : w.row) as Row });

  const prefs = src.settings.find((s) => s.setting_key === "owner_notification_preferences")?.setting_value as Row | undefined;
  if (prefs) {
    const zone = String(prefs.timezone ?? DEFAULT_OWNER_ZONE);
    plan.settings.push({
      key: OWNER_PREFS_KEY,
      value: {
        activityEmail: String(prefs.activity_email ?? "").trim().toLowerCase(),
        activityEmailEnabled: prefs.activity_email_enabled !== false,
        deadlineRemindersEnabled: prefs.deadline_reminders_enabled !== false,
        timezone: isValidZone(zone) ? zone : DEFAULT_OWNER_ZONE,
      },
    });
  }
  if (src.settings.some((s) => s.setting_key === "owner_whatsapp")) plan.warnings.push("owner_whatsapp settings were not imported (WhatsApp is retired; they stay in the frozen database).");
  return plan;
}

// ------------------------------------------------------------------ import + verify

type TableSpec = { name: string; rows: Row[]; key: (r: Row) => string; read: (db: Db, keys: string[]) => Promise<Row[]> };

function specs(plan: Plan): TableSpec[] {
  const byId =
    <T extends { id: unknown }>(table: unknown, col: unknown) =>
    async (db: Db, keys: string[]) =>
      keys.length ? ((await db.select().from(table as never).where(inArray(col as never, keys))) as unknown as T[] as Row[]) : [];
  return [
    { name: "users", rows: plan.newUsers as Row[], key: (r) => String(r.id), read: byId(users, users.id) },
    { name: "legacy_user_map", rows: plan.userMap as Row[], key: (r) => String(r.legacyUserId), read: byId(workLegacyUserMap, workLegacyUserMap.legacyUserId) },
    {
      name: "roles",
      rows: plan.roles as Row[],
      key: (r) => String(r.userId),
      read: async (db, keys) => (keys.length ? await db.select().from(roles).where(and(inArray(roles.userId, keys), eq(roles.role, "team"))) : []),
    },
    { name: "members", rows: plan.members as Row[], key: (r) => String(r.userId), read: byId(workMembers, workMembers.userId) },
    { name: "businesses", rows: plan.businesses as Row[], key: (r) => String(r.id), read: byId(workBusinesses, workBusinesses.id) },
    { name: "categories", rows: plan.categories as Row[], key: (r) => String(r.id), read: byId(workCategories, workCategories.id) },
    { name: "tasks", rows: plan.tasks as Row[], key: (r) => String(r.id), read: byId(workTasks, workTasks.id) },
    { name: "task_attachments", rows: plan.attachments as Row[], key: (r) => String(r.id), read: byId(workTaskAttachments, workTaskAttachments.id) },
    {
      name: "business_members",
      rows: plan.businessMembers as Row[],
      key: (r) => `${String(r.userId)}/${String(r.businessId)}`,
      read: async (db, keys) => {
        const ids = [...new Set(keys.map((k) => k.split("/")[0]))];
        return ids.length ? ((await db.select().from(workBusinessMembers).where(inArray(workBusinessMembers.userId, ids))) as Row[]) : [];
      },
    },
    { name: "activity_log", rows: plan.activity as Row[], key: (r) => String(r.id), read: byId(workActivityLog, workActivityLog.id) },
    { name: "reminder_runs", rows: plan.reminderRuns as Row[], key: (r) => String(r.runKey), read: byId(workReminderRuns, workReminderRuns.runKey) },
    {
      name: "legacy_whatsapp_log",
      rows: plan.whatsapp as Row[],
      key: (r) => String(r.id),
      read: async (db, keys) => (keys.length ? await db.select().from(workLegacyWhatsappLog).where(inArray(workLegacyWhatsappLog.id, keys.map(Number))) : []),
    },
    { name: "settings", rows: plan.settings as Row[], key: (r) => String(r.key), read: byId(settings, settings.key) },
  ];
}

/** Columns compared for a table: the planned columns, minus ones the database fills itself. */
const project = (planned: Row, actual: Row) => Object.fromEntries(Object.keys(planned).filter((k) => planned[k] !== undefined).map((k) => [k, actual[k] ?? null]));
const plannedShape = (planned: Row) => Object.fromEntries(Object.entries(planned).filter(([, v]) => v !== undefined).map(([k, v]) => [k, v ?? null]));

export type TableCheck = { table: string; planned: number; found: number; matching: number; mismatched: string[]; missing: string[]; digest: string };

async function verifyTable(db: Db, s: TableSpec): Promise<TableCheck> {
  const keys = s.rows.map(s.key);
  const all = await s.read(db, keys);
  const actual = new Map(all.map((r) => [s.key(r), r]));
  const mismatched: string[] = [];
  const missing: string[] = [];
  let matching = 0;
  for (const p of s.rows) {
    const k = s.key(p);
    const a = actual.get(k);
    if (!a) missing.push(k);
    else if (rowHash(plannedShape(p)) !== rowHash(project(p, a))) mismatched.push(k);
    else matching++;
  }
  return { table: s.name, planned: s.rows.length, found: s.rows.length - missing.length, matching, mismatched: mismatched.slice(0, 20), missing: missing.slice(0, 20), digest: tableDigest(s.rows.map(plannedShape)) };
}

async function insertAll(db: Db, plan: Plan): Promise<Record<string, number>> {
  const n: Record<string, number> = {};
  const chunk = <T>(rows: T[], size = 500) => Array.from({ length: Math.ceil(rows.length / size) }, (_, i) => rows.slice(i * size, i * size + size));
  const put = async (name: string, rows: Row[], fn: (part: Row[]) => Promise<unknown[]>) => {
    n[name] = 0;
    for (const part of chunk(rows)) n[name] += (await fn(part)).length;
  };
  await db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    await put("users", plan.newUsers as Row[], (p) => t.insert(users).values(p as never).onConflictDoNothing().returning({ id: users.id }));
    await put("legacy_user_map", plan.userMap as Row[], (p) => t.insert(workLegacyUserMap).values(p as never).onConflictDoNothing().returning({ id: workLegacyUserMap.legacyUserId }));
    await put("roles", plan.roles as Row[], (p) => t.insert(roles).values(p as never).onConflictDoNothing().returning({ id: roles.userId }));
    await put("members", plan.members as Row[], (p) => t.insert(workMembers).values(p as never).onConflictDoNothing().returning({ id: workMembers.userId }));
    await put("businesses", plan.businesses as Row[], (p) => t.insert(workBusinesses).values(p as never).onConflictDoNothing().returning({ id: workBusinesses.id }));
    await put("categories", plan.categories as Row[], (p) => t.insert(workCategories).values(p as never).onConflictDoNothing().returning({ id: workCategories.id }));
    await put("tasks", plan.tasks as Row[], (p) => t.insert(workTasks).values(p as never).onConflictDoNothing().returning({ id: workTasks.id }));
    await put("task_attachments", plan.attachments as Row[], (p) => t.insert(workTaskAttachments).values(p as never).onConflictDoNothing().returning({ id: workTaskAttachments.id }));
    await put("business_members", plan.businessMembers as Row[], (p) => t.insert(workBusinessMembers).values(p as never).onConflictDoNothing().returning({ id: workBusinessMembers.userId }));
    await put("activity_log", plan.activity as Row[], (p) => t.insert(workActivityLog).values(p as never).onConflictDoNothing().returning({ id: workActivityLog.id }));
    await put("reminder_runs", plan.reminderRuns as Row[], (p) => t.insert(workReminderRuns).values(p as never).onConflictDoNothing().returning({ id: workReminderRuns.runKey }));
    await put("legacy_whatsapp_log", plan.whatsapp as Row[], (p) => t.insert(workLegacyWhatsappLog).values(p as never).onConflictDoNothing().returning({ id: workLegacyWhatsappLog.id }));
    await put("settings", plan.settings as Row[], (p) => t.insert(settings).values(p as never).onConflictDoNothing().returning({ id: settings.key }));
  });
  return n;
}

export type Aggregates = { attachmentBytes: number; delayedNotified: number; completed: number; minDeadline: string | null; maxDeadline: string | null; activityByMonth: Record<string, number> };

export function sourceAggregates(plan: Plan): Aggregates {
  const deadlines = plan.tasks.map((t) => t.deadline).filter((d): d is string => !!d).sort();
  const byMonth: Record<string, number> = {};
  for (const e of plan.activity) {
    const m = (e.createdAt as Date).toISOString().slice(0, 7);
    byMonth[m] = (byMonth[m] ?? 0) + 1;
  }
  return {
    attachmentBytes: plan.attachments.reduce((s, a) => s + Number(a.sizeBytes), 0),
    delayedNotified: plan.tasks.filter((t) => t.delayedNotifiedAt).length,
    completed: plan.tasks.filter((t) => t.completedAt).length,
    minDeadline: deadlines[0] ?? null,
    maxDeadline: deadlines.at(-1) ?? null,
    activityByMonth: byMonth,
  };
}

async function targetAggregates(db: Db, plan: Plan): Promise<Aggregates> {
  const taskIds = plan.tasks.map((t) => t.id as string);
  const attIds = plan.attachments.map((a) => a.id as string);
  const actIds = plan.activity.map((a) => a.id as string);
  const [att] = attIds.length ? await db.select({ n: sql<string>`coalesce(sum(${workTaskAttachments.sizeBytes}), 0)::text` }).from(workTaskAttachments).where(inArray(workTaskAttachments.id, attIds)) : [{ n: "0" }];
  const [t] = taskIds.length
    ? await db
        .select({
          delayed: sql<number>`count(*) filter (where ${workTasks.delayedNotifiedAt} is not null)::int`,
          completed: sql<number>`count(${workTasks.completedAt})::int`,
          min: sql<string | null>`min(${workTasks.deadline})::text`,
          max: sql<string | null>`max(${workTasks.deadline})::text`,
        })
        .from(workTasks)
        .where(inArray(workTasks.id, taskIds))
    : [{ delayed: 0, completed: 0, min: null, max: null }];
  const months = actIds.length
    ? await db
        .select({ m: sql<string>`to_char(${workActivityLog.createdAt} at time zone 'UTC', 'YYYY-MM')`, n: sql<number>`count(*)::int` })
        .from(workActivityLog)
        .where(inArray(workActivityLog.id, actIds))
        .groupBy(sql`1`)
    : [];
  return {
    attachmentBytes: Number(att.n),
    delayedNotified: Number(t.delayed),
    completed: Number(t.completed),
    minDeadline: t.min,
    maxDeadline: t.max,
    activityByMonth: Object.fromEntries(months.map((r) => [r.m, Number(r.n)])),
  };
}

export type Report = {
  runId: string;
  mode: "dry-run" | "apply";
  startedAt: string;
  finishedAt: string;
  ok: boolean;
  sourceCounts: Record<string, number>;
  sourceDigests: Record<string, string>;
  planned: Record<string, number>;
  wouldInsert?: Record<string, number>;
  inserted?: Record<string, number>;
  verification?: { ok: boolean; tables: TableCheck[]; aggregates: { source: Aggregates; target: Aggregates; equal: boolean } };
  rejects: Reject[];
  warnings: string[];
};

export async function loadTargetUsers(db: Db, adminEmails: readonly string[]): Promise<TargetUser[]> {
  const rows = await db.select({ id: users.id, email: users.email }).from(users);
  const adminIds = new Set((await db.select({ id: roles.userId }).from(roles).where(eq(roles.role, "admin"))).map((r) => r.id));
  const allowed = new Set(adminEmails.map((e) => e.toLowerCase()));
  return rows.map((r) => ({ id: r.id, email: r.email.toLowerCase(), admin: adminIds.has(r.id) && allowed.has(r.email.toLowerCase()) }));
}

export async function runMigration(opts: { source: Source; target: Db; apply: boolean; adminEmails: readonly string[]; ownerEmail?: string; runId?: string; now?: () => Date }): Promise<Report> {
  const now = opts.now ?? (() => new Date());
  const started = now();
  const runId = opts.runId ?? started.toISOString().replace(/[:.]/g, "-");
  const legacy = await extract(opts.source);
  const plan = transform(legacy, { targetUsers: await loadTargetUsers(opts.target, opts.adminEmails), adminEmails: opts.adminEmails, ownerEmail: opts.ownerEmail });
  const tables = specs(plan);
  const report: Report = {
    runId,
    mode: opts.apply ? "apply" : "dry-run",
    startedAt: started.toISOString(),
    finishedAt: "",
    ok: false,
    sourceCounts: Object.fromEntries(Object.entries(legacy).filter(([k]) => k !== "missing").map(([k, v]) => [k, (v as Row[]).length])),
    sourceDigests: Object.fromEntries(tables.map((t) => [t.name, tableDigest(t.rows.map(plannedShape))])),
    planned: Object.fromEntries(tables.map((t) => [t.name, t.rows.length])),
    rejects: plan.rejects,
    warnings: plan.warnings,
  };
  if (plan.rejects.length) {
    report.finishedAt = now().toISOString();
    return report;
  }
  if (!opts.apply) {
    const pending: Record<string, number> = {};
    for (const t of tables) {
      const check = await verifyTable(opts.target, t);
      pending[t.name] = check.planned - check.found;
    }
    report.wouldInsert = pending;
    report.ok = true;
    report.finishedAt = now().toISOString();
    return report;
  }
  report.inserted = await insertAll(opts.target, plan);
  const checks = [];
  for (const t of tables) checks.push(await verifyTable(opts.target, t));
  const src = sourceAggregates(plan);
  const tgt = await targetAggregates(opts.target, plan);
  const aggEqual = canonical(src) === canonical(tgt);
  const ok = aggEqual && checks.every((c) => c.missing.length === 0 && c.mismatched.length === 0);
  report.verification = { ok, tables: checks, aggregates: { source: src, target: tgt, equal: aggEqual } };
  report.ok = ok;
  report.finishedAt = now().toISOString();
  return report;
}

/** Plain-text summary for the console and report.md: counts and ids only, never personal data. */
export function summarize(r: Report): string {
  const lines = [`XVSTask migration ${r.runId} (${r.mode}): ${r.ok ? "OK" : "FAILED"}`, "", "table | planned | " + (r.mode === "apply" ? "inserted | verified" : "would insert")];
  for (const [t, n] of Object.entries(r.planned)) {
    const v = r.verification?.tables.find((x) => x.table === t);
    lines.push(`${t} | ${n} | ${r.mode === "apply" ? `${r.inserted?.[t] ?? 0} | ${v ? (v.missing.length || v.mismatched.length ? `MISMATCH (${v.mismatched.length} differ, ${v.missing.length} missing)` : "ok") : "-"}` : String(r.wouldInsert?.[t] ?? "-")}`);
  }
  if (r.verification) lines.push("", `Aggregates (bytes, delayed, completed, deadlines, activity per month): ${r.verification.aggregates.equal ? "equal" : "DIFFERENT"}`);
  if (r.rejects.length) lines.push("", `Rejects (${r.rejects.length}); nothing was written:`, ...r.rejects.slice(0, 50).map((x) => `- ${x.table} ${x.id}: ${x.reason}`));
  if (r.warnings.length) lines.push("", `Warnings (${r.warnings.length}):`, ...r.warnings.map((w) => `- ${w}`));
  return lines.join("\n");
}
