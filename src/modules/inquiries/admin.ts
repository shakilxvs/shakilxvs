import "server-only";
import { and, asc, count, desc, eq, ilike, isNotNull, isNull, or, type SQL } from "drizzle-orm";
import { LIST_CAP } from "@/lib/admin-lists";
import type { Db } from "@/lib/db";
import { inquiries, inquiryNotes, users, type INQUIRY_STATUSES, type INQUIRY_TYPES } from "@/lib/db/schema";

export type InquiryStatus = (typeof INQUIRY_STATUSES)[number];
export type InquiryType = (typeof INQUIRY_TYPES)[number];

/** Escapes LIKE wildcards in user input. */
const likeOf = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/**
 * Admin inbox, newest first. `archived` shows only archived rows (any status); otherwise
 * archived rows are hidden. `type` keeps one contact route. `q` matches name, email, company or reference.
 */
export async function adminListInquiries(db: Db, opts: { status?: InquiryStatus; type?: InquiryType; archived?: boolean; q?: string } = {}) {
  const where: (SQL | undefined)[] = [opts.archived ? isNotNull(inquiries.archivedAt) : isNull(inquiries.archivedAt)];
  if (opts.status) where.push(eq(inquiries.status, opts.status));
  if (opts.type) where.push(eq(inquiries.type, opts.type));
  const q = (opts.q ?? "").trim().slice(0, 80);
  if (q) {
    const like = likeOf(q);
    where.push(or(ilike(inquiries.name, like), ilike(inquiries.email, like), ilike(inquiries.company, like), ilike(inquiries.ref, like)));
  }
  return db
    .select({
      id: inquiries.id,
      ref: inquiries.ref,
      type: inquiries.type,
      source: inquiries.source,
      status: inquiries.status,
      name: inquiries.name,
      email: inquiries.email,
      company: inquiries.company,
      createdAt: inquiries.createdAt,
      archivedAt: inquiries.archivedAt,
    })
    .from(inquiries)
    .where(and(...where))
    .orderBy(desc(inquiries.createdAt))
    .limit(LIST_CAP);
}

export async function adminGetInquiry(db: Db, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [row] = await db.select().from(inquiries).where(eq(inquiries.id, id)).limit(1);
  return row ?? null;
}

/** Notes on an inquiry, oldest first, with the author's name or email. */
export async function adminListInquiryNotes(db: Db, inquiryId: string) {
  return db
    .select({
      id: inquiryNotes.id,
      body: inquiryNotes.body,
      createdAt: inquiryNotes.createdAt,
      authorName: users.name,
      authorEmail: users.email,
    })
    .from(inquiryNotes)
    .leftJoin(users, eq(users.id, inquiryNotes.authorId))
    .where(eq(inquiryNotes.inquiryId, inquiryId))
    .orderBy(asc(inquiryNotes.createdAt));
}

/** Counts per status among open (not archived) rows, plus `archived`. */
export async function adminCountInquiries(db: Db) {
  const [byStatus, [arch]] = await Promise.all([
    db.select({ status: inquiries.status, n: count() }).from(inquiries).where(isNull(inquiries.archivedAt)).groupBy(inquiries.status),
    db.select({ n: count() }).from(inquiries).where(isNotNull(inquiries.archivedAt)),
  ]);
  return {
    open: Object.fromEntries(byStatus.map((r) => [r.status, Number(r.n)])) as Record<string, number>,
    archived: Number(arch?.n ?? 0),
  };
}
