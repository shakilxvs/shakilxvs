import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "../../lib/db/schema/auth";
import { jobs } from "../../lib/db/schema/content";

/**
 * Recruitment tables (Phase 6): application forms, applications, their files, notes and
 * stage timeline. Exported from src/lib/db/schema so drizzle-kit picks them up.
 * Relative imports: drizzle-kit doesn't read tsconfig aliases.
 *
 * `jobs.form_id` points at `forms.id` without a foreign key (the jobs table is older and the
 * reference would make the schema files import each other). Forms are never hard-deleted,
 * only archived, and a missing form simply means "use the default questions".
 */

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
};

// ---------------------------------------------------------------- forms + fields

export const FORM_STATUSES = ["active", "archived"] as const;
export const formStatusEnum = pgEnum("form_status", FORM_STATUSES);

export const FIELD_TYPES = [
  "text",
  "textarea",
  "email",
  "phone",
  "url",
  "select",
  "multiselect",
  "number",
  "date",
  "file",
  "consent",
  "dropdown",
  "yesno",
  "rating",
  "section",
  "address",
  "money",
  "note",
] as const;
export type FieldType = (typeof FIELD_TYPES)[number];
export const formFieldTypeEnum = pgEnum("form_field_type", FIELD_TYPES);

/** Show a question only when an earlier answer matches (single, dropdown, multiple choice, yes/no, checkbox). */
export type ShowIf = {
  /** Key of an earlier question. */
  field: string;
  /** is / is_not: the answer is (or isn't) `value`; for multiple choice, one of the picks. answered / empty: anything picked or ticked. */
  op: "is" | "is_not" | "answered" | "empty";
  value?: string;
};

/** Per-type settings. Only the keys that make sense for the type are used. */
export type FieldConfig = {
  /** number: inclusive bounds. rating: the scale (min 0 or 1, max up to 10). */
  min?: number;
  max?: number;
  /** text, textarea: character limit. */
  maxLength?: number;
  /** text, textarea: fewest characters. */
  minLength?: number;
  /** multiselect: most choices allowed. */
  maxChoices?: number;
  /** multiselect: fewest choices. */
  minChoices?: number;
  /** select: a list of radio buttons or a row of buttons (older forms: buttons). multiselect: also a dropdown. */
  look?: "list" | "buttons" | "dropdown";
  /** date: earliest and latest allowed, as YYYY-MM-DD or "today" (the day they apply). */
  minDate?: string;
  maxDate?: string;
  /** address: the full address, or only the city and country. */
  parts?: "full" | "city";
  /** money: currencies to pick from (ISO codes) and how often (see MONEY_PERIODS). One of each is shown as fixed text. */
  currencies?: string[];
  periods?: string[];
  /** file (older forms): kinds of file accepted. Newer forms use `types`. */
  accept?: "documents" | "images" | "any";
  /** file: accepted file types (see FILE_GROUPS). */
  types?: string[];
  /** file: size cap per file in MB (10 at most). */
  maxMb?: number;
  /** file: how many files (1 to 10). */
  maxFiles?: number;
  /** Text inside an empty input (text-like, long text, dropdown). */
  placeholder?: string;
  /** half: shares a row with the next half-width question on wide screens. */
  width?: "full" | "half";
  /** rating: words under the two ends of the scale. */
  lowLabel?: string;
  highLabel?: string;
  showIf?: ShowIf;
};

export const forms = pgTable(
  "forms",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    /** A reusable template (Careers → Form templates) rather than one role's form. */
    template: boolean("template").notNull().default(false),
    status: formStatusEnum("status").notNull().default("active"),
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [index("forms_status_idx").on(t.status)],
);

export const formFields = pgTable(
  "form_fields",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    formId: uuid("form_id")
      .notNull()
      .references(() => forms.id, { onDelete: "cascade" }),
    /** Stable answer key (lowercase, dashes). Kept when the label changes. */
    key: text("key").notNull(),
    type: formFieldTypeEnum("type").notNull(),
    label: text("label").notNull(),
    help: text("help").notNull().default(""),
    required: boolean("required").notNull().default(false),
    /** Choices for single choice, dropdown and multiple choice. */
    options: text("options").array().notNull().default(sql`'{}'::text[]`),
    config: jsonb("config").$type<FieldConfig>().notNull().default({}),
    sortOrder: integer("sort_order").notNull().default(0),
    ...timestamps,
  },
  (t) => [uniqueIndex("form_fields_form_key").on(t.formId, t.key), index("form_fields_form_order_idx").on(t.formId, t.sortOrder)],
);

// ---------------------------------------------------------------- applications

export const APPLICATION_STAGES = [
  "applied",
  "screening",
  "shortlisted",
  "interview",
  "assessment",
  "final",
  "offer",
  "hired",
  "rejected",
  "withdrawn",
] as const;
export type ApplicationStage = (typeof APPLICATION_STAGES)[number];
export const applicationStageEnum = pgEnum("application_stage", APPLICATION_STAGES);

/** One answer, with the question as it was asked (past answers keep their questions). */
export type AnswerSnapshot = {
  key: string;
  label: string;
  type: FieldType;
  /** text-like: string; multiselect: string[]; consent: true; file: file name(s); address and money: their parts. */
  value: string | number | boolean | string[] | Record<string, string | number> | null;
};

export const applications = pgTable(
  "applications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Reference shown to the applicant, e.g. AP-1A2B3C4D. */
    ref: text("ref").notNull(),
    /** Null for a general application from /careers. */
    jobId: uuid("job_id").references(() => jobs.id, { onDelete: "set null" }),
    /** Role title at the time of applying (kept if the job is renamed or removed). */
    jobTitle: text("job_title").notNull().default("General application"),
    formId: uuid("form_id").references(() => forms.id, { onDelete: "set null" }),
    stage: applicationStageEnum("stage").notNull().default("applied"),
    /** Stage before rejected/withdrawn, for Restore. */
    previousStage: applicationStageEnum("previous_stage"),
    name: text("name").notNull(),
    email: text("email").notNull(),
    answers: jsonb("answers").$type<AnswerSnapshot[]>().notNull().default([]),
    /** Owner's overall rating, 1 to 5. */
    rating: smallint("rating"),
    consentAt: timestamp("consent_at", { withTimezone: true }),
    stageChangedAt: timestamp("stage_changed_at", { withTimezone: true }).defaultNow().notNull(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("applications_ref_key").on(t.ref),
    index("applications_job_stage_idx").on(t.jobId, t.stage),
    index("applications_stage_created_idx").on(t.stage, t.createdAt),
    index("applications_email_idx").on(t.email),
    check("applications_rating_range", sql`${t.rating} is null or ${t.rating} between 1 and 5`),
  ],
);

/** CVs and portfolios: private (`authenticated`) Cloudinary assets, opened through short-lived signed URLs. */
export const applicationFiles = pgTable(
  "application_files",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    applicationId: uuid("application_id")
      .notNull()
      .references(() => applications.id, { onDelete: "cascade" }),
    fieldKey: text("field_key").notNull(),
    publicId: text("public_id").notNull(),
    resourceType: text("resource_type").notNull(),
    format: text("format"),
    bytes: integer("bytes").notNull(),
    originalName: text("original_name").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("application_files_application_idx").on(t.applicationId), uniqueIndex("application_files_public_id_key").on(t.publicId)],
);

export const APPLICATION_EVENT_TYPES = [
  "applied",
  "stage",
  "note",
  "rating",
  "email",
  "invite",
  "invite_revoked",
  "invite_accepted",
] as const;
export type ApplicationEventType = (typeof APPLICATION_EVENT_TYPES)[number];

/** Timeline of an application. Append-only. Every admin write is also in audit_log. */
export const applicationEvents = pgTable(
  "application_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    applicationId: uuid("application_id")
      .notNull()
      .references(() => applications.id, { onDelete: "cascade" }),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    type: text("type").$type<ApplicationEventType>().notNull(),
    fromStage: applicationStageEnum("from_stage"),
    toStage: applicationStageEnum("to_stage"),
    data: jsonb("data").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("application_events_application_idx").on(t.applicationId, t.createdAt)],
);

/** Private notes on an application. Append-only from the UI. */
export const applicationNotes = pgTable(
  "application_notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    applicationId: uuid("application_id")
      .notNull()
      .references(() => applications.id, { onDelete: "cascade" }),
    authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("application_notes_application_idx").on(t.applicationId, t.createdAt)],
);
