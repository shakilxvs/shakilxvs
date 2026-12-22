import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgSchema,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth";

/**
 * ARCHIVED XVSTask DATA, NO UI (decision 2026-12-22, the owner's choice).
 *
 * The `work` schema holds the XVSTask data copied in on 2026-12-22 (businesses, tasks,
 * categories, attachments, activity, reminder runs, the old WhatsApp log). The Tasks feature
 * was then removed from the app: no page, route, cron or email reads or writes these tables.
 * The definitions stay so Drizzle keeps owning the tables and `drizzle-kit generate` never
 * proposes dropping them. Never write a migration that drops or empties anything here.
 */
export const workSchema = pgSchema("work");

export const TASK_STATUSES = ["todo", "in_progress", "done"] as const;
export const TASK_PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export const MEMBER_PERMISSIONS = ["read", "write"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export type TaskPriority = (typeof TASK_PRIORITIES)[number];
export type MemberPermission = (typeof MEMBER_PERMISSIONS)[number];

export const taskStatusEnum = workSchema.enum("task_status", TASK_STATUSES);
export const taskPriorityEnum = workSchema.enum("task_priority", TASK_PRIORITIES);
export const memberPermissionEnum = workSchema.enum("member_permission", MEMBER_PERMISSIONS);

const ts = (name: string) => timestamp(name, { withTimezone: true });
const created = () => ts("created_at").defaultNow().notNull();
const updated = () =>
  ts("updated_at")
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull();

export const workBusinesses = workSchema.table(
  "businesses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    position: integer("position").notNull().default(0),
    websiteUrl: text("website_url"),
    notificationEmails: text("notification_emails").array().notNull().default(sql`'{}'::text[]`),
    emailNotifications: boolean("email_notifications").notNull().default(false),
    /** Null = created by the owner. A member-created business is private to its creator and the owner. */
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    archivedAt: ts("archived_at"),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [
    uniqueIndex("work_businesses_name_uq").on(sql`lower(${t.name})`),
    check("work_businesses_name_len", sql`char_length(btrim(${t.name})) between 1 and 60`),
  ],
);

export const workCategories = workSchema.table(
  "categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => workBusinesses.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    icon: text("icon").notNull().default("tag"),
    color: text("color").notNull().default("#668575"),
    position: integer("position").notNull().default(0),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [
    unique("work_categories_id_business_uq").on(t.id, t.businessId),
    uniqueIndex("work_categories_business_name_uq").on(t.businessId, sql`lower(${t.name})`),
    index("work_categories_business_idx").on(t.businessId),
    check("work_categories_name_len", sql`char_length(btrim(${t.name})) between 1 and 40`),
  ],
);

export const workTasks = workSchema.table(
  "tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => workBusinesses.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id"),
    title: text("title").notNull(),
    /** Sanitised HTML (sanitised again on render). */
    description: text("description").notNull().default(""),
    /** Private notes, ≤5,000 characters. */
    notes: text("notes").notNull().default(""),
    status: taskStatusEnum("status").notNull().default("todo"),
    priority: taskPriorityEnum("priority").notNull().default("normal"),
    createdDate: date("created_date", { mode: "string" }).notNull(),
    startDate: date("start_date", { mode: "string" }),
    deadline: date("deadline", { mode: "string" }),
    completedAt: ts("completed_at"),
    completionNote: text("completion_note"),
    delayedNotifiedAt: ts("delayed_notified_at"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [
    // The migration is hand-edited to `ON DELETE SET NULL (category_id)`: business_id must survive.
    foreignKey({
      name: "work_tasks_category_fk",
      columns: [t.categoryId, t.businessId],
      foreignColumns: [workCategories.id, workCategories.businessId],
    }).onDelete("set null"),
    check("work_tasks_dates", sql`${t.startDate} is null or ${t.deadline} is null or ${t.deadline} >= ${t.startDate}`),
    check("work_tasks_title_len", sql`char_length(btrim(${t.title})) between 1 and 200`),
    check("work_tasks_notes_len", sql`char_length(${t.notes}) <= 5000`),
    index("work_tasks_business_idx").on(t.businessId),
    index("work_tasks_category_idx").on(t.categoryId),
    index("work_tasks_deadline_idx").on(t.deadline),
    index("work_tasks_status_idx").on(t.status),
    index("work_tasks_created_date_idx").on(t.createdDate),
    index("work_tasks_updated_idx").on(t.updatedAt.desc()),
  ],
);

export const workTaskAttachments = workSchema.table(
  "task_attachments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => workTasks.id, { onDelete: "cascade" }),
    cloudinaryAssetId: text("cloudinary_asset_id").notNull().unique(),
    cloudinaryPublicId: text("cloudinary_public_id").notNull(),
    resourceType: text("resource_type").notNull(),
    deliveryType: text("delivery_type").notNull().default("authenticated"),
    format: text("format"),
    version: bigint("version", { mode: "number" }),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    uploadedBy: uuid("uploaded_by").references(() => users.id, { onDelete: "set null" }),
    uploadedByUsername: text("uploaded_by_username").notNull().default("unknown"),
    createdAt: created(),
  },
  (t) => [
    index("work_attachments_task_idx").on(t.taskId, t.createdAt),
    index("work_attachments_public_id_idx").on(t.cloudinaryPublicId),
    check("work_attachments_resource", sql`${t.resourceType} in ('image','raw')`),
    check("work_attachments_size", sql`${t.sizeBytes} > 0 and ${t.sizeBytes} <= 10485760`),
  ],
);

/** People who can use the Work module besides the owner. `active=false` = disabled (access kept on file). */
export const workMembers = workSchema.table("members", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  active: boolean("active").notNull().default(true),
  /** Legacy XVSTask username (kept for history and sign-in help); null for new members. */
  legacyUsername: text("legacy_username"),
  createdAt: created(),
  updatedAt: updated(),
});

export const workBusinessMembers = workSchema.table(
  "business_members",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    businessId: uuid("business_id")
      .notNull()
      .references(() => workBusinesses.id, { onDelete: "cascade" }),
    permission: memberPermissionEnum("permission").notNull().default("read"),
    createdAt: created(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.businessId] }), index("work_members_business_idx").on(t.businessId)],
);

export const workTaskAssignees = workSchema.table(
  "task_assignees",
  {
    taskId: uuid("task_id")
      .notNull()
      .references(() => workTasks.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    assignedBy: uuid("assigned_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: created(),
  },
  (t) => [primaryKey({ columns: [t.taskId, t.userId] }), index("work_assignees_user_idx").on(t.userId)],
);

export const workTaskComments = workSchema.table(
  "task_comments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => workTasks.id, { onDelete: "cascade" }),
    authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
    /** Name snapshot, so history reads well after a user is removed. */
    authorName: text("author_name").notNull(),
    body: text("body").notNull(),
    /** Soft delete: the comment shows as removed, the row stays. */
    deletedAt: ts("deleted_at"),
    createdAt: created(),
  },
  (t) => [
    index("work_comments_task_idx").on(t.taskId, t.createdAt),
    check("work_comments_body_len", sql`char_length(${t.body}) between 1 and 5000`),
  ],
);

export const workActivityLog = workSchema.table(
  "activity_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    actorUsername: text("actor_username").notNull(),
    actorDisplayName: text("actor_display_name").notNull(),
    eventType: text("event_type").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    /** Deliberately no FK: history outlives deleted businesses. */
    businessId: uuid("business_id"),
    title: text("title").notNull(),
    details: jsonb("details").notNull().default(sql`'{}'::jsonb`),
    createdAt: created(),
  },
  (t) => [
    index("work_activity_created_idx").on(t.createdAt.desc(), t.id.desc()),
    index("work_activity_business_idx").on(t.businessId),
    // A task's history reads by entity id or details->>'taskId'; the digest reads by actor and time.
    index("work_activity_entity_idx").on(t.entityId),
    index("work_activity_task_idx").on(sql`(${t.details}->>'taskId')`),
    index("work_activity_actor_idx").on(t.actorId, t.createdAt),
  ],
);

/** Owner deadline-digest ledger: one row per (local date, days before). Same run_key format as XVSTask. */
export const workReminderRuns = workSchema.table("reminder_runs", {
  runKey: text("run_key").primaryKey(),
  localDate: date("local_date", { mode: "string" }).notNull(),
  daysBefore: integer("days_before").notNull(),
  recipientEmail: text("recipient_email").notNull(),
  status: text("status").notNull(),
  taskCount: integer("task_count").notNull().default(0),
  emailPayload: jsonb("email_payload"),
  providerId: text("provider_id"),
  errorMessage: text("error_message"),
  sentAt: ts("sent_at"),
  updatedAt: ts("updated_at").defaultNow().notNull(),
});

export const workLegacyUserMap = workSchema.table("legacy_user_map", {
  legacyUserId: uuid("legacy_user_id").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  legacyUsername: text("legacy_username").notNull(),
  legacyRole: text("legacy_role").notNull(),
});

/** Retired WhatsApp history, verbatim and read-only (D-015). */
export const workLegacyWhatsappLog = workSchema.table("legacy_whatsapp_log", {
  id: bigint("id", { mode: "number" }).primaryKey(),
  row: jsonb("row").notNull(),
});
