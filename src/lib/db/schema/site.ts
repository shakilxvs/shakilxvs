import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth";
import { contentStatusEnum, type ImageRef } from "./content";

/**
 * Site CMS (Phase 5c, D-022): page builder, revisions and microcopy.
 * - `pages` + ordered `page_sections` hold the working (draft) copy an editor autosaves.
 * - `pages.published` is the snapshot the public site reads. Publishing copies the draft
 *   into it, so a draft never leaks to the public pages.
 * - `content_revisions` keeps the last 20 snapshots per page/global for restore.
 */

/** Per-page/entity search and sharing fields. Empty strings fall back to the built-in values. */
export type SeoFields = { title: string; description: string; image: ImageRef | null; noindex: boolean };

/** One section as stored: type + props (validated by that type's Zod schema) + visibility. */
export type SectionDoc = { id: string; type: string; props: Record<string, unknown>; visible: boolean };

/** What the public page renders: a frozen copy of the draft at publish time. */
export type PageSnapshot = { title: string; seo: SeoFields; sections: SectionDoc[] };

export const PAGE_KINDS = ["system", "custom"] as const;
export type PageKind = (typeof PAGE_KINDS)[number];

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
};

export const pages = pgTable(
  "pages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** "home", "services"… for built-in pages; the URL segment for custom pages (/<slug>). */
    slug: text("slug").notNull(),
    kind: text("kind").$type<PageKind>().notNull().default("custom"),
    title: text("title").notNull(),
    /** draft = never published; published = live (the draft may still have unpublished edits). */
    status: contentStatusEnum("status").notNull().default("draft"),
    seo: jsonb("seo").$type<SeoFields>().notNull().default({ title: "", description: "", image: null, noindex: false }),
    published: jsonb("published").$type<PageSnapshot>(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    /** True when the draft differs from what is live. */
    dirty: boolean("dirty").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [uniqueIndex("pages_slug_key").on(t.slug), index("pages_kind_order_idx").on(t.kind, t.sortOrder)],
);

export const pageSections = pgTable(
  "page_sections",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    pageId: uuid("page_id")
      .notNull()
      .references(() => pages.id, { onDelete: "cascade" }),
    sortOrder: integer("sort_order").notNull().default(0),
    type: text("type").notNull(),
    props: jsonb("props").$type<Record<string, unknown>>().notNull().default({}),
    visible: boolean("visible").notNull().default(true),
    ...timestamps,
  },
  (t) => [index("page_sections_page_order_idx").on(t.pageId, t.sortOrder)],
);

/** Snapshots for restore: entity "page" (key = page id) or "site" (key = nav, theme, strings…). */
export const contentRevisions = pgTable(
  "content_revisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    entity: text("entity").notNull(),
    entityKey: text("entity_key").notNull(),
    snapshot: jsonb("snapshot").notNull(),
    note: text("note").notNull().default(""),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("content_revisions_entity_idx").on(t.entity, t.entityKey, t.createdAt)],
);

/**
 * Unpublished site-wide edits from the visual editor (header menu, footer, contact, announcement,
 * error pages, theme, texts). One row per area; Publish copies it into site_settings /
 * site_strings and deletes the row. The public site never reads this table; only an admin's
 * preview does. Additive (0015): nothing else changes shape.
 */
export const siteDrafts = pgTable("site_drafts", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

/** Microcopy overrides (UI labels, buttons, form messages). Keys and defaults live in code. */
export const siteStrings = pgTable("site_strings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});
