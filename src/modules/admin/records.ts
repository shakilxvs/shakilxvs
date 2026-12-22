import "server-only";
import { and, count, eq, inArray, like, or } from "drizzle-orm";
import type { AnyPgColumn, PgTable } from "drizzle-orm/pg-core";
import type { Db } from "@/lib/db";
import { applications, drops, jobs, logPosts, orderItems, posts, products, productVariants, projects, services } from "@/lib/db/schema";
import { CONTENT_TAGS, type ContentTag } from "@/modules/content/source";
import { nextSortOrder } from "./write";

/**
 * Record types that share the draft → published → archived lifecycle. Each gets the same
 * duplicate, delete and bulk actions (record-actions.ts), so every list and editor behaves alike.
 */
export const RECORD_KINDS = ["project", "service", "post", "log", "product", "drop", "job"] as const;
export type RecordKind = (typeof RECORD_KINDS)[number];

type Row = Record<string, unknown> & { id: string; slug: string; status: string };

type KindConfig = {
  table: PgTable;
  cols: { id: AnyPgColumn; slug: AnyPgColumn; status: AnyPgColumn };
  /** Column holding the display name. */
  nameKey: "title" | "name";
  tag: ContentTag;
  /** Singular and plural nouns for messages ("case study", "case studies"). */
  noun: string;
  nouns: string;
  /** Admin list path; editors live at `${base}/<id>`. */
  base: string;
  /** Has a manual order column (`sortOrder`). */
  ordered: boolean;
  /** Why a row can't be deleted (it is still referenced), or null. */
  deleteBlock?: (db: Db, rows: Row[]) => Promise<string | null>;
  /** Copies child rows after a duplicate (e.g. product variants). */
  afterDuplicate?: (db: Db, from: Row, toId: string) => Promise<void>;
  /** Fields reset on a copy (besides id, slug, status, dates). */
  copyReset?: Record<string, unknown>;
};

async function countWhere(db: Db, table: PgTable, where: ReturnType<typeof eq>) {
  const [r] = await db.select({ n: count() }).from(table).where(where);
  return Number(r?.n ?? 0);
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function omit<T extends Record<string, unknown>, K extends string>(o: T, keys: K[]): Omit<T, K> {
  const out: Record<string, unknown> = { ...o };
  for (const k of keys) delete out[k];
  return out as Omit<T, K>;
}

export const KINDS: Record<RecordKind, KindConfig> = {
  project: {
    table: projects,
    cols: { id: projects.id, slug: projects.slug, status: projects.status },
    nameKey: "title",
    tag: CONTENT_TAGS.projects,
    noun: "case study",
    nouns: "case studies",
    base: "/admin/projects",
    ordered: true,
    copyReset: { featured: false },
  },
  service: {
    table: services,
    cols: { id: services.id, slug: services.slug, status: services.status },
    nameKey: "name",
    tag: CONTENT_TAGS.services,
    noun: "service",
    nouns: "services",
    base: "/admin/services",
    ordered: true,
    // Case studies and insights name their service by slug: deleting it would orphan them.
    deleteBlock: async (db, rows) => {
      const slugs = rows.map((r) => r.slug);
      const p = await countWhere(db, projects, inArray(projects.practice, slugs));
      const a = await countWhere(db, posts, inArray(posts.practice, slugs));
      if (!p && !a) return null;
      const used = [p ? plural(p, "case study", "case studies") : "", a ? plural(a, "insight") : ""].filter(Boolean).join(" and ");
      return `${used} still use ${rows.length === 1 ? "this service" : "these services"}. Move them to another service first, or archive it instead.`;
    },
  },
  post: {
    table: posts,
    cols: { id: posts.id, slug: posts.slug, status: posts.status },
    nameKey: "title",
    tag: CONTENT_TAGS.posts,
    noun: "insight",
    nouns: "insights",
    base: "/admin/posts",
    ordered: false,
  },
  log: {
    table: logPosts,
    cols: { id: logPosts.id, slug: logPosts.slug, status: logPosts.status },
    nameKey: "title",
    tag: CONTENT_TAGS.log,
    noun: "LogBook entry",
    nouns: "LogBook entries",
    base: "/admin/log",
    ordered: false,
    copyReset: { featured: false, sample: false },
  },
  product: {
    table: products,
    cols: { id: products.id, slug: products.slug, status: products.status },
    nameKey: "name",
    tag: CONTENT_TAGS.shop,
    noun: "product",
    nouns: "products",
    base: "/admin/shop/products",
    ordered: true,
    copyReset: { sample: false },
    // Orders keep a copy of what was bought, but the link back to the product is part of the record.
    deleteBlock: async (db, rows) => {
      const n = await countWhere(db, orderItems, inArray(orderItems.productId, rows.map((r) => r.id)));
      return n ? `${plural(n, "order line")} point to ${rows.length === 1 ? "this product" : "these products"}. Archive instead, so order history keeps it.` : null;
    },
    afterDuplicate: async (db, from, toId) => {
      const vs = await db.select().from(productVariants).where(eq(productVariants.productId, from.id)).orderBy(productVariants.sortOrder);
      if (!vs.length) return;
      // SKUs are unique: the copy starts without them.
      await db.insert(productVariants).values(vs.map((v) => ({ ...omit(v, ["id", "createdAt", "updatedAt"]), productId: toId, sku: null })));
    },
  },
  drop: {
    table: drops,
    cols: { id: drops.id, slug: drops.slug, status: drops.status },
    nameKey: "name",
    tag: CONTENT_TAGS.shop,
    noun: "drop",
    nouns: "drops",
    base: "/admin/shop/drops",
    ordered: true,
    copyReset: { sample: false },
  },
  job: {
    table: jobs,
    cols: { id: jobs.id, slug: jobs.slug, status: jobs.status },
    nameKey: "title",
    tag: CONTENT_TAGS.jobs,
    noun: "role",
    nouns: "roles",
    base: "/admin/jobs",
    ordered: true,
    copyReset: { sample: false, postedOn: null, validThrough: null },
    // Applicants are people's data: their role stays on record.
    deleteBlock: async (db, rows) => {
      const n = await countWhere(db, applications, inArray(applications.jobId, rows.map((r) => r.id)));
      return n ? `${plural(n, "application")} came in for ${rows.length === 1 ? "this role" : "these roles"}. Archive instead, so the applicants keep their role.` : null;
    },
  },
};

export function isRecordKind(v: unknown): v is RecordKind {
  return typeof v === "string" && (RECORD_KINDS as readonly string[]).includes(v);
}

export async function getRecords(db: Db, kind: RecordKind, ids: string[]): Promise<Row[]> {
  const k = KINDS[kind];
  if (!ids.length) return [];
  return (await db.select().from(k.table).where(inArray(k.cols.id, ids))) as Row[];
}

export const recordName = (kind: RecordKind, row: Row) => String(row[KINDS[kind].nameKey] ?? "") || row.slug;

/** First free `<slug>-copy`, `<slug>-copy-2`, … */
async function copySlug(db: Db, kind: RecordKind, slug: string) {
  const k = KINDS[kind];
  const base = `${slug.replace(/-copy(-\d+)?$/, "")}-copy`;
  const taken = new Set(
    ((await db.select({ s: k.cols.slug }).from(k.table).where(or(eq(k.cols.slug, base), like(k.cols.slug, `${base}-%`)))) as { s: string }[]).map((r) => r.s),
  );
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}

/** A draft copy of a row (and its children), placed last. Returns the new id. */
export async function duplicateRecord(db: Db, kind: RecordKind, row: Row, actorId: string): Promise<string> {
  const k = KINDS[kind];
  const rest = omit(row, ["id", "createdAt", "updatedAt", "publishedAt"]);
  const copy: Record<string, unknown> = {
    ...rest,
    ...k.copyReset,
    slug: await copySlug(db, kind, row.slug),
    [k.nameKey]: `${recordName(kind, row)} (copy)`,
    status: "draft",
    updatedBy: actorId,
  };
  if (k.ordered) copy.sortOrder = await nextSortOrder(db, k.table, (k.table as unknown as Record<string, AnyPgColumn>).sortOrder);
  const [made] = (await db.insert(k.table).values(copy as never).returning({ id: k.cols.id })) as { id: string }[];
  await k.afterDuplicate?.(db, row, made.id);
  return made.id;
}

/** Why these rows can't be deleted, or null. Live rows must come off the site first. */
export async function deleteBlocked(db: Db, kind: RecordKind, rows: Row[]): Promise<string | null> {
  const live = rows.filter((r) => r.status === "published");
  if (live.length) {
    return rows.length === 1
      ? `This ${KINDS[kind].noun} is live. Unpublish or archive it first.`
      : `${plural(live.length, "item is", "items are")} live. Unpublish or archive them first.`;
  }
  return (await KINDS[kind].deleteBlock?.(db, rows)) ?? null;
}

export async function deleteRecords(db: Db, kind: RecordKind, ids: string[]) {
  const k = KINDS[kind];
  await db.delete(k.table).where(inArray(k.cols.id, ids));
}

export async function setRecordStatus(db: Db, kind: RecordKind, ids: string[], status: string, actorId: string) {
  const k = KINDS[kind];
  const set: Record<string, unknown> = { status, updatedBy: actorId, updatedAt: new Date() };
  await db.update(k.table).set(set as never).where(inArray(k.cols.id, ids));
  if (status === "published") {
    // Keep the first publish date; only rows publishing for the first time get one.
    const t = k.table as unknown as Record<string, AnyPgColumn>;
    if (t.publishedAt) {
      const rows = (await db.select({ id: k.cols.id, p: t.publishedAt }).from(k.table).where(inArray(k.cols.id, ids))) as { id: string; p: Date | null }[];
      const fresh = rows.filter((r) => !r.p).map((r) => r.id);
      if (fresh.length) await db.update(k.table).set({ publishedAt: new Date() } as never).where(and(inArray(k.cols.id, fresh)));
    }
  }
}

/** Case-insensitive match on name or slug, for list search. */
export function matchesQuery(q: string | undefined, ...fields: (string | null | undefined)[]) {
  const needle = q?.trim().toLowerCase();
  if (!needle) return true;
  return fields.some((f) => f?.toLowerCase().includes(needle));
}
