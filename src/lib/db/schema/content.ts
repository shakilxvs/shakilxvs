import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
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
import { users } from "./auth";
import type { SeoFields } from "./site";

/**
 * CMS tables (Phase 5). Shapes follow the typed content modules in src/modules/* so the
 * public pages read the same types from the seed files or from here.
 * Rules: UUID keys, created_at/updated_at, `sort_order` for manual ordering, unique slugs.
 */

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
};

/** Who last changed a row (audit_log keeps the full history). */
const editedBy = {
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
};

export const CONTENT_STATUSES = ["draft", "published", "archived"] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];
export const contentStatusEnum = pgEnum("content_status", CONTENT_STATUSES);

/** Cloudinary image reference: path after `/image/upload/`, plus intrinsic size and alt. */
export type ImageRef = { path: string; alt: string; width: number; height: number };

/**
 * Where a project stands in its own life (E5), separate from the publication `status`.
 * Empty (null) means "not stated": nothing is shown.
 */
export const PROJECT_STATES = ["concept", "in_progress", "live", "maintained", "archived"] as const;
export type ProjectState = (typeof PROJECT_STATES)[number];
export const projectStateEnum = pgEnum("project_state", PROJECT_STATES);

/** One question and its answer (service FAQs). Same shape as the shared FAQ list in code. */
export type FaqItem = { q: string; a: string };

// ---------------------------------------------------------------- services (practices)

export const services = pgTable(
  "services",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    pastel: smallint("pastel").notNull().default(1),
    short: text("short").notNull().default(""),
    headline: text("headline").notNull().default(""),
    lead: text("lead").notNull().default(""),
    includes: jsonb("includes").$type<{ title: string; text: string }[]>().notNull().default([]),
    deliverables: text("deliverables").array().notNull().default(sql`'{}'::text[]`),
    tools: text("tools").array().notNull().default(sql`'{}'::text[]`),
    serviceTypes: text("service_types").array().notNull().default(sql`'{}'::text[]`),
    /** Grouping above the service (D3), e.g. "Build". Empty = none. */
    category: text("category").notNull().default(""),
    /** Hero image or illustration (D3). */
    image: jsonb("image").$type<ImageRef>(),
    /** Questions specific to this service (D3). The shared FAQ list in code still applies. */
    faqs: jsonb("faqs").$type<FaqItem[]>().notNull().default([]),
    /** Project slugs to show with this service (D3), in this order. Unknown or unpublished slugs are skipped. */
    relatedProjects: text("related_projects").array().notNull().default(sql`'{}'::text[]`),
    /** Per-entity search fields (Phase 5c). Empty values fall back to the built-in ones. */
    seo: jsonb("seo").$type<SeoFields>(),
    sortOrder: integer("sort_order").notNull().default(0),
    status: contentStatusEnum("status").notNull().default("draft"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    ...editedBy,
    ...timestamps,
  },
  (t) => [
    uniqueIndex("services_slug_key").on(t.slug),
    index("services_status_order_idx").on(t.status, t.sortOrder),
    check("services_pastel_range", sql`${t.pastel} between 1 and 6`),
  ],
);

// ---------------------------------------------------------------- projects (case studies)

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    client: text("client").notNull().default(""),
    /** Service (practice) slug. Kept as text so a renamed slug never breaks old rows. */
    practice: text("practice").notNull(),
    industry: text("industry").notNull().default(""),
    summary: text("summary").notNull().default(""),
    /** Case-study overview, markdown. */
    body: text("body").notNull().default(""),
    stack: text("stack").array().notNull().default(sql`'{}'::text[]`),
    tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
    image: jsonb("image").$type<ImageRef>(),
    liveUrl: text("live_url"),
    /** Our / my role on the project (E5). */
    role: text("role").notNull().default(""),
    /** The problem, markdown (E5). */
    challenges: text("challenges").notNull().default(""),
    /** What was built to solve it, markdown (E5). */
    solutions: text("solutions").notNull().default(""),
    /** More screenshots, in order (E5). `image` stays the cover. */
    gallery: jsonb("gallery").$type<ImageRef[]>().notNull().default([]),
    /** Public repository, https only (E5). */
    repoUrl: text("repo_url"),
    /** Concept, in progress, live… (E5). Null = not stated. Not the publication status. */
    projectState: projectStateEnum("project_state"),
    /** Service slugs this project relates to besides its practice (E5), in this order. */
    relatedServices: text("related_services").array().notNull().default(sql`'{}'::text[]`),
    /** Per-entity search fields (Phase 5c). Empty values fall back to the built-in ones. */
    seo: jsonb("seo").$type<SeoFields>(),
    featured: boolean("featured").notNull().default(false),
    /** The small neutral tag a project without a client shows on its card and case study. Empty = "Studio build". */
    studioTag: text("studio_tag").notNull().default(""),
    /** Off: no tag, even when the client is empty. */
    showStudioTag: boolean("show_studio_tag").notNull().default(true),
    /** Copy written for the rebuild and not yet approved by the owner. */
    needsReview: boolean("needs_review").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    status: contentStatusEnum("status").notNull().default("draft"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    ...editedBy,
    ...timestamps,
  },
  (t) => [
    uniqueIndex("projects_slug_key").on(t.slug),
    index("projects_status_order_idx").on(t.status, t.sortOrder),
    index("projects_practice_idx").on(t.practice),
  ],
);

// ---------------------------------------------------------------- posts (insights)

export const posts = pgTable(
  "posts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    excerpt: text("excerpt").notNull().default(""),
    /** Service (practice) slug used as the topic. */
    practice: text("practice").notNull(),
    tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
    /** Article body, markdown (## h2, ### h3, > quote, - list, 1. list, paragraphs). */
    body: text("body").notNull().default(""),
    cover: jsonb("cover").$type<ImageRef>(),
    /** Team handle of the author. */
    author: text("author").notNull().default("shakil"),
    /** 0 = work it out from the body. */
    readMinutes: smallint("read_minutes").notNull().default(0),
    publishedOn: date("published_on", { mode: "string" }),
    revisedOn: date("revised_on", { mode: "string" }),
    /** Per-entity search fields (Phase 5c). Empty values fall back to the built-in ones. */
    seo: jsonb("seo").$type<SeoFields>(),
    status: contentStatusEnum("status").notNull().default("draft"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    ...editedBy,
    ...timestamps,
  },
  (t) => [uniqueIndex("posts_slug_key").on(t.slug), index("posts_status_published_idx").on(t.status, t.publishedOn)],
);

// ---------------------------------------------------------------- log_posts (LogBook)

export const LOG_MEDIA_TYPES = ["photo", "video", "text", "audio"] as const;
export const logMediaTypeEnum = pgEnum("log_media_type", LOG_MEDIA_TYPES);

export const logPosts = pgTable(
  "log_posts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Public id in /log/<slug> (legacy Firestore ids are kept for ported posts). */
    slug: text("slug").notNull(),
    type: logMediaTypeEnum("type").notNull(),
    title: text("title").notNull().default(""),
    caption: text("caption").notNull().default(""),
    postedAt: timestamp("posted_at", { withTimezone: true }).defaultNow().notNull(),
    place: text("place"),
    /** Photo, or the poster frame of a video. */
    media: jsonb("media").$type<ImageRef>(),
    /** Video or audio file URL (Cloudinary video/upload). */
    src: text("src"),
    duration: text("duration"),
    tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
    featured: boolean("featured").notNull().default(false),
    /** Sample post: published like any other, Sample badge in the admin only, shown while sample content is on. */
    sample: boolean("sample").notNull().default(false),
    status: contentStatusEnum("status").notNull().default("draft"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    ...editedBy,
    ...timestamps,
  },
  (t) => [uniqueIndex("log_posts_slug_key").on(t.slug), index("log_posts_status_posted_idx").on(t.status, t.postedAt)],
);

// ---------------------------------------------------------------- people (team profiles)

/** public: listed with a profile page; unlisted: profile page only; team: team hub only; hidden: nowhere. */
export const PEOPLE_VISIBILITY = ["public", "unlisted", "hidden", "team"] as const;
export const peopleVisibilityEnum = pgEnum("people_visibility", PEOPLE_VISIBILITY);
/**
 * Team lifecycle (directive 9.2): invited (invite sent, no account yet) → pending (joined, waiting
 * for the owner to approve the profile) → active → on_leave / former / archived. A suspension is
 * separate (`suspendedAt`): it keeps the status and blocks sign-in until reactivated.
 */
export const PEOPLE_STATUSES = ["active", "former", "pending", "invited", "on_leave", "archived"] as const;
export const peopleStatusEnum = pgEnum("people_status", PEOPLE_STATUSES);

/** One role on a member's experience timeline. Months are "YYYY-MM"; an empty `end` means "now". */
export type ExperienceEntry = { role: string; org: string; start: string; end: string; summary: string };

/**
 * A project on a member's profile: one of the studio's published case studies (by slug), or a
 * free entry (their own work elsewhere).
 */
export type ProfileProject =
  | { kind: "work"; slug: string }
  | { kind: "free"; title: string; url: string; year: string; summary: string };

/** The fields a member may change from the team hub. Applied to the row on approval. */
export type PendingProfile = {
  name: string;
  handle: string;
  role: string;
  location: string;
  bio: string;
  focus: string[];
  /** Added later: a draft saved before these existed has none (read through editableProfile). */
  skills?: string[];
  technologies?: string[];
  experience?: ExperienceEntry[];
  projects?: ProfileProject[];
  socials: { label: string; href: string }[];
  photo: ImageRef | null;
  visibility: "public" | "team" | "hidden";
};

export const people = pgTable(
  "people",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** URL handle: /team/<handle>. */
    handle: text("handle").notNull(),
    /** Linked sign-in account (Phase 6 invites). */
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    role: text("role").notNull().default(""),
    discipline: text("discipline").notNull().default("engineering"),
    location: text("location").notNull().default(""),
    bio: text("bio").notNull().default(""),
    bioIsDraft: boolean("bio_is_draft").notNull().default(false),
    focus: text("focus").array().notNull().default(sql`'{}'::text[]`),
    focusIsDraft: boolean("focus_is_draft").notNull().default(false),
    /** Skills, short phrases ("UI design", "API design"). */
    skills: text("skills").array().notNull().default(sql`'{}'::text[]`),
    /** Technology keys from src/modules/tech/registry (shown with their logos). */
    technologies: text("technologies").array().notNull().default(sql`'{}'::text[]`),
    /** Experience timeline, newest first as entered. */
    experience: jsonb("experience").$type<ExperienceEntry[]>().notNull().default([]),
    /** Projects: studio case studies (by slug) and free entries. */
    projects: jsonb("projects").$type<ProfileProject[]>().notNull().default([]),
    photo: jsonb("photo").$type<ImageRef>(),
    socials: jsonb("socials").$type<{ label: string; href: string }[]>().notNull().default([]),
    isFounder: boolean("is_founder").notNull().default(false),
    /**
     * Retired: the old "[Team member]" slots. Rows with it set never appear anywhere (migration
     * 0018 hides them). Use `sample` for stand-in people.
     */
    placeholder: boolean("placeholder").notNull().default(false),
    /** Sample person: a normal listed member, Sample badge in the admin only, shown while sample content is on. */
    sample: boolean("sample").notNull().default(false),
    /** public: listed with a profile page; unlisted: profile page only; team: team hub only; hidden: nowhere. */
    visibility: peopleVisibilityEnum("visibility").notNull().default("public"),
    status: peopleStatusEnum("status").notNull().default("active"),
    /** Former member whose profile page stays up, marked as alumni (never listed). */
    alumni: boolean("alumni").notNull().default(false),
    /** Set while the owner has suspended the member: no sign-in, no sessions, not on the site. */
    suspendedAt: timestamp("suspended_at", { withTimezone: true }),
    /** Profile edits from the member (team hub), live only after the owner approves them. */
    pendingProfile: jsonb("pending_profile").$type<PendingProfile>(),
    pendingAt: timestamp("pending_at", { withTimezone: true }),
    /** The owner's note when sending a submission back for changes. */
    reviewNote: text("review_note"),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    sortOrder: integer("sort_order").notNull().default(0),
    joinedOn: date("joined_on", { mode: "string" }),
    leftOn: date("left_on", { mode: "string" }),
    ...editedBy,
    ...timestamps,
  },
  (t) => [uniqueIndex("people_handle_key").on(t.handle), index("people_status_visibility_idx").on(t.status, t.visibility)],
);

// ---------------------------------------------------------------- jobs (careers)

export const JOB_STATUSES = ["draft", "published", "paused", "closed", "under_review", "filled", "archived"] as const;
export const jobStatusEnum = pgEnum("job_status", JOB_STATUSES);
export const REMOTE_TYPES = ["remote", "hybrid", "onsite"] as const;
export const remoteTypeEnum = pgEnum("remote_type", REMOTE_TYPES);
export const EMPLOYMENT_TYPES = ["FULL_TIME", "PART_TIME", "CONTRACTOR", "TEMPORARY", "INTERN"] as const;
export const employmentTypeEnum = pgEnum("employment_type", EMPLOYMENT_TYPES);

export const jobs = pgTable(
  "jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    department: text("department").notNull(),
    location: text("location").notNull().default("Remote"),
    remote: remoteTypeEnum("remote").notNull().default("remote"),
    employmentType: employmentTypeEnum("employment_type").notNull().default("FULL_TIME"),
    summary: text("summary").notNull().default(""),
    /** Longer description (Markdown), shown after the intro on the role page. */
    description: text("description").notNull().default(""),
    responsibilities: text("responsibilities").array().notNull().default(sql`'{}'::text[]`),
    requirements: text("requirements").array().notNull().default(sql`'{}'::text[]`),
    niceToHave: text("nice_to_have").array().notNull().default(sql`'{}'::text[]`),
    /** What the studio provides (tools, equipment, support). Shown as "What we provide". */
    offer: text("offer").array().notNull().default(sql`'{}'::text[]`),
    process: jsonb("process").$type<{ title: string; text: string }[]>().notNull().default([]),
    /** Verified pay band only. Never invented. */
    pay: text("pay"),
    postedOn: date("posted_on", { mode: "string" }),
    validThrough: date("valid_through", { mode: "string" }),
    /** Sample listing: seeded as a draft; once published, Sample badge in the admin only, shown while sample content is on, never indexed. */
    sample: boolean("sample").notNull().default(false),
    /** Application form (forms.id; no FK, see src/modules/recruitment/db-schema.ts). Null = default questions. */
    formId: uuid("form_id"),
    /** Per-entity search fields (Phase 5c). Empty values fall back to the built-in ones. */
    seo: jsonb("seo").$type<SeoFields>(),
    sortOrder: integer("sort_order").notNull().default(0),
    status: jobStatusEnum("status").notNull().default("draft"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    ...editedBy,
    ...timestamps,
  },
  (t) => [uniqueIndex("jobs_slug_key").on(t.slug), index("jobs_status_idx").on(t.status)],
);

// ---------------------------------------------------------------- inquiries (contact briefs)

export const INQUIRY_STATUSES = ["new", "contacted", "proposal", "won", "lost"] as const;
export const inquiryStatusEnum = pgEnum("inquiry_status", INQUIRY_STATUSES);
/** `support` is the older catch-all; new support requests use `client_support` or `project_support`. */
export const INQUIRY_TYPES = ["project", "partnership", "consultation", "support", "general", "client_support", "project_support"] as const;
export const inquiryTypeEnum = pgEnum("inquiry_type", INQUIRY_TYPES);
export const INQUIRY_SOURCES = ["form", "assistant", "manual"] as const;
export const inquirySourceEnum = pgEnum("inquiry_source", INQUIRY_SOURCES);

export const inquiries = pgTable(
  "inquiries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Reference shown to the sender, e.g. CO-1A2B3C4D. */
    ref: text("ref").notNull(),
    type: inquiryTypeEnum("type").notNull().default("project"),
    source: inquirySourceEnum("source").notNull().default("form"),
    status: inquiryStatusEnum("status").notNull().default("new"),
    name: text("name").notNull(),
    email: text("email").notNull(),
    company: text("company").notNull().default(""),
    message: text("message").notNull().default(""),
    /** The full validated brief (project type, scope, budget, timeline, deadline). */
    details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
    statusChangedAt: timestamp("status_changed_at", { withTimezone: true }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("inquiries_ref_key").on(t.ref),
    index("inquiries_status_created_idx").on(t.status, t.createdAt),
    index("inquiries_email_idx").on(t.email),
  ],
);

/** Private notes on an inquiry. Append-only from the UI. */
export const inquiryNotes = pgTable(
  "inquiry_notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    inquiryId: uuid("inquiry_id")
      .notNull()
      .references(() => inquiries.id, { onDelete: "cascade" }),
    authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("inquiry_notes_inquiry_idx").on(t.inquiryId, t.createdAt)],
);

// ---------------------------------------------------------------- media

export const MEDIA_KINDS = ["image", "video", "audio", "raw"] as const;
export const mediaKindEnum = pgEnum("media_kind", MEDIA_KINDS);

export const media = pgTable(
  "media",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: mediaKindEnum("kind").notNull().default("image"),
    /** Cloudinary public_id, when uploaded through the signed endpoint. */
    publicId: text("public_id"),
    /** Delivery path after `/<kind>/upload/` (images), or a full URL for pasted links. */
    path: text("path").notNull(),
    url: text("url").notNull(),
    alt: text("alt").notNull().default(""),
    width: integer("width"),
    height: integer("height"),
    bytes: integer("bytes"),
    format: text("format"),
    /** Private files use authenticated delivery and are never shown as public URLs. */
    private: boolean("private").notNull().default(false),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [uniqueIndex("media_path_key").on(t.path), index("media_created_idx").on(t.createdAt)],
);

// ---------------------------------------------------------------- site_settings (single row)

export type SocialLink = { label: string; href: string };

/** One way to pay, configured in the owner console. Values are shown to clients as typed. */
export type PaymentMethodConfig = {
  /** Stable key, e.g. "bkash". Stored on proofs and payments. */
  key: string;
  label: string;
  /** Currencies this method takes. */
  currencies: ("USD" | "BDT")[];
  enabled: boolean;
  /** Steps shown to the client, in order. `{ref}` and `{amount}` are filled in. */
  steps: string[];
  /** Copyable details (account name, number, SWIFT...). `group` starts a sub-heading ("Bank info"). */
  fields: { label: string; value: string; group?: string }[];
  /** Short note under the steps (fees, timing). */
  note: string;
  /** What to call the transaction ID on the proof form, e.g. "Wise transfer ID". */
  txLabel: string;
  /** A warning shown in its own box (e.g. "check the network"). */
  warning: string;
  /** Logo beside the name: a res.cloudinary.com URL or a built-in /pay-icons/<slug>.svg. */
  logoUrl?: string;
  /** QR code image (wallet address, bKash QR): a res.cloudinary.com URL. */
  qrUrl?: string;
  /** "Pay now" link for hosted checkouts (PayPal.me, a Wise or Payoneer request). https only. */
  link?: string;
  /** Archived: kept (old proofs still name it) but shown nowhere until restored. */
  archived?: boolean;
};

export const siteSettings = pgTable(
  "site_settings",
  {
    /** Always 1: one row of typed site-wide settings. */
    id: smallint("id").primaryKey().default(1),
    /**
     * "Show sample content": whether sample items (people, jobs, LogBook posts, shop products) show
     * on the live site. Labelled empty slots also follow it, but only on previews.
     */
    showPlaceholders: boolean("show_placeholders").notNull().default(true),
    /** e.g. "one working day". Empty = not promised on the site. */
    replyWindow: text("reply_window").notNull().default(""),
    contactEmail: text("contact_email").notNull().default("hey@shakilxvs.com"),
    socials: jsonb("socials").$type<SocialLink[]>().notNull().default([]),
    seoTitle: text("seo_title").notNull().default(""),
    seoDescription: text("seo_description").notNull().default(""),
    /** Phase 7: how clients can pay, shown on /pay/<ref> (see src/modules/payments/methods.ts). */
    paymentMethods: jsonb("payment_methods").$type<PaymentMethodConfig[]>(),
    /** Shop on/off (Phase 7b). Off: the shop link appears nowhere and the shop shows "opening soon". */
    shopEnabled: boolean("shop_enabled").notNull().default(false),
    /** "Worked with" strip on the home and about pages (client_logos). Off: the strip is hidden. */
    /** The "Worked with" wall. Off by default: it shows only marks the owner adds in Admin → Logos. */
    showClientLogos: boolean("show_client_logos").notNull().default(false),
    /** Heading above the "Worked with" strip (D-022: public copy is editable in admin). */
    clientLogosTitle: text("client_logos_title").notNull().default("Worked with"),
    /** Phase 5c site CMS globals. Null = the built-in defaults (src/modules/site/globals.ts, theme.ts). */
    theme: jsonb("theme").$type<Record<string, unknown>>(),
    nav: jsonb("nav").$type<Record<string, unknown>>(),
    footer: jsonb("footer").$type<Record<string, unknown>>(),
    announcement: jsonb("announcement").$type<Record<string, unknown>>(),
    errorPages: jsonb("error_pages").$type<Record<string, unknown>>(),
    contact: jsonb("contact").$type<Record<string, unknown>>(),
    /**
     * The secret part of the "ask a client for a testimonial" link (/testimonial/<token>).
     * Empty = the link is off. Regenerating it makes the old link stop working.
     */
    testimonialLink: text("testimonial_link").notNull().default(""),
    /**
     * Search and sharing defaults (src/modules/settings/seo.ts): the studio's name and description
     * in JSON-LD, extra `sameAs` profiles, and the site-wide share card (text, or an uploaded
     * image). Null or missing fields = the built-in values.
     */
    seoDefaults: jsonb("seo_defaults").$type<Record<string, unknown>>(),
    ...editedBy,
    ...timestamps,
  },
  (t) => [check("site_settings_single_row", sql`${t.id} = 1`)],
);

// ---------------------------------------------------------------- testimonials

/**
 * Client testimonials, only ever from real clients: added by the owner from what a client wrote,
 * or sent in by the client through the request link (pending until the owner approves). Words are
 * changed only with the client's agreement (the editor says so). `contactEmail` is private: never
 * rendered or exported to pages.
 */
export const testimonials = pgTable(
  "testimonials",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    quote: text("quote").notNull(),
    name: text("name").notNull(),
    role: text("role").notNull().default(""),
    company: text("company").notNull().default(""),
    country: text("country").notNull().default(""),
    /** What the work was, as the client wrote it (legacy "service" field). */
    project: text("project").notNull().default(""),
    /** 1-5, when the client gave one. */
    rating: smallint("rating"),
    /** The client is known to us (legacy "verified" badge). */
    verified: boolean("verified").notNull().default(false),
    contactEmail: text("contact_email"),
    /** Optional client photo and company logo (Cloudinary). */
    photo: jsonb("photo").$type<ImageRef>(),
    logo: jsonb("logo").$type<ImageRef>(),
    /** Where the words can be checked (LinkedIn, Clutch, Google review…). Empty = none. */
    sourceUrl: text("source_url").notNull().default(""),
    /** Sent in through the request link and not yet approved by the owner (never public). */
    pending: boolean("pending").notNull().default(false),
    /**
     * The client allowed it to be shown publicly. A client review sent without that permission is
     * kept as private feedback: it can't be published (src/modules/showcase/admin-actions.ts).
     */
    publicConsent: boolean("public_consent").notNull().default(true),
    /** Where it came from: "legacy:reviews/<id>", "form", "manual". Unique per source. */
    source: text("source").notNull(),
    featured: boolean("featured").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    status: contentStatusEnum("status").notNull().default("draft"),
    givenAt: timestamp("given_at", { withTimezone: true }),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    ...editedBy,
    ...timestamps,
  },
  (t) => [
    uniqueIndex("testimonials_source_key").on(t.source),
    index("testimonials_status_order_idx").on(t.status, t.sortOrder),
    check("testimonials_rating_range", sql`${t.rating} is null or ${t.rating} between 1 and 5`),
  ],
);

// ---------------------------------------------------------------- client_logos ("Worked with")

/**
 * The "Worked with" strip. A mark is a logo image when one is in our Cloudinary, else the name
 * set as a monochrome wordmark. Only marks the owner adds: nothing is seeded, and rows holding a
 * sample logo (samples/ in Cloudinary) are never shown (src/modules/showcase/repo.ts).
 */
export const clientLogos = pgTable(
  "client_logos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    /** Optional monochrome logo (Cloudinary path). Null: the name is shown as a text mark. */
    logo: jsonb("logo").$type<ImageRef>(),
    /** Case study slug (/work/<slug>) or a full https:// link. Empty: not linked. */
    href: text("href").notNull().default(""),
    visible: boolean("visible").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    ...editedBy,
    ...timestamps,
  },
  (t) => [uniqueIndex("client_logos_name_key").on(t.name), index("client_logos_visible_order_idx").on(t.visible, t.sortOrder)],
);

// ---------------------------------------------------------------- legacy_records (archive)

/**
 * Read-only archive of legacy Firestore documents that have no table of their own (apps, files,
 * skills, portal projects/tasks/messages, singleton portfolio docs). Kept so nothing is lost;
 * passwords are stripped before insert. Never shown publicly.
 */
export const legacyRecords = pgTable(
  "legacy_records",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    collection: text("collection").notNull(),
    sourceId: text("source_id").notNull(),
    data: jsonb("data").$type<Record<string, unknown>>().notNull(),
    /** The new row it became, when it was also mapped (e.g. "projects:<uuid>"). */
    mappedTo: text("mapped_to"),
    importedAt: timestamp("imported_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("legacy_records_source_key").on(t.collection, t.sourceId)],
);
