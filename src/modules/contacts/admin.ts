import "server-only";
import { and, count, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { applications, clients, contacts, inquiries, invoices, orders, testimonials, CONTACT_TYPES, type ContactType } from "@/lib/db/schema";
import { LIST_CAP } from "@/lib/admin-lists";

/** Admin reads for /admin/contacts. */

/** "hold": kept out of Klaviyo (Admin only). "sync": everyone else. */
export type KlaviyoFilter = "hold" | "sync";
export type ContactFilter = { type?: ContactType; q?: string; klaviyo?: KlaviyoFilter };

const like = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

function where(f: ContactFilter): SQL | undefined {
  const parts: SQL[] = [];
  if (f.type) parts.push(eq(contacts.type, f.type));
  if (f.klaviyo) parts.push(eq(contacts.klaviyoHold, f.klaviyo === "hold"));
  const q = f.q?.trim();
  if (q) parts.push(or(ilike(contacts.email, like(q)), ilike(contacts.name, like(q)), ilike(contacts.phone, like(q)))!);
  return parts.length ? and(...parts) : undefined;
}

export const parseContactType = (v: string | undefined | null): ContactType | undefined =>
  CONTACT_TYPES.includes(v as ContactType) ? (v as ContactType) : undefined;

export const parseKlaviyoFilter = (v: string | undefined | null): KlaviyoFilter | undefined => (v === "hold" || v === "sync" ? v : undefined);

export async function adminListContacts(db: Db, f: ContactFilter, limit = LIST_CAP) {
  return db
    .select({ id: contacts.id, email: contacts.email, name: contacts.name, type: contacts.type, source: contacts.source, klaviyoHold: contacts.klaviyoHold, lastSeenAt: contacts.lastSeenAt })
    .from(contacts)
    .where(where(f))
    .orderBy(desc(contacts.lastSeenAt), contacts.email)
    .limit(limit);
}

/** How many match the search and Klaviyo filter, per type (the type tabs). */
export async function adminCountContacts(db: Db, q?: string, klaviyo?: KlaviyoFilter): Promise<Record<ContactType, number>> {
  const rows = await db.select({ type: contacts.type, n: count() }).from(contacts).where(where({ q, klaviyo })).groupBy(contacts.type);
  const out: Record<ContactType, number> = { general: 0, applicant: 0, client: 0 };
  for (const r of rows) out[r.type] = Number(r.n);
  return out;
}

/** How many match the search and type, held or not (the Klaviyo tabs). */
export async function adminCountKlaviyo(db: Db, f: { q?: string; type?: ContactType }): Promise<Record<KlaviyoFilter, number>> {
  const rows = await db.select({ hold: contacts.klaviyoHold, n: count() }).from(contacts).where(where(f)).groupBy(contacts.klaviyoHold);
  const out: Record<KlaviyoFilter, number> = { hold: 0, sync: 0 };
  for (const r of rows) out[r.hold ? "hold" : "sync"] = Number(r.n);
  return out;
}

/** The whole list, held or not, for "Sync all to Klaviyo" (no filter). */
export const adminKlaviyoTotals = (db: Db) => adminCountKlaviyo(db, {});

/** Rows for a CSV export: the current filter, or exactly these ids. */
export async function adminExportContacts(db: Db, sel: ContactFilter | { ids: string[] }) {
  const w = "ids" in sel ? (sel.ids.length ? inArray(contacts.id, sel.ids) : sql`false`) : where(sel);
  return db
    .select({ email: contacts.email, name: contacts.name, phone: contacts.phone, type: contacts.type, source: contacts.source, klaviyoHold: contacts.klaviyoHold, createdAt: contacts.createdAt })
    .from(contacts)
    .where(w)
    .orderBy(contacts.email)
    .limit(100_000);
}

export async function adminGetContact(db: Db, id: string) {
  const [row] = await db.select().from(contacts).where(eq(contacts.id, id)).limit(1);
  return row ?? null;
}

export type ActivityItem = { kind: string; label: string; detail: string; href: string; at: Date };

/** Everything on the site under this email: applications, inquiries, client records, invoices, orders, reviews. */
export async function contactActivity(db: Db, email: string): Promise<ActivityItem[]> {
  const e = email.toLowerCase();
  const [apps, inqs, cls, ords, revs] = await Promise.all([
    db
      .select({ id: applications.id, ref: applications.ref, title: applications.jobTitle, stage: applications.stage, at: applications.createdAt })
      .from(applications)
      .where(sql`lower(${applications.email}) = ${e}`)
      .orderBy(desc(applications.createdAt))
      .limit(50),
    db
      .select({ id: inquiries.id, ref: inquiries.ref, type: inquiries.type, status: inquiries.status, at: inquiries.createdAt })
      .from(inquiries)
      .where(sql`lower(${inquiries.email}) = ${e}`)
      .orderBy(desc(inquiries.createdAt))
      .limit(50),
    db
      .select({ id: clients.id, name: clients.name, company: clients.company, at: clients.createdAt })
      .from(clients)
      .where(sql`lower(${clients.email}) = ${e}`)
      .limit(10),
    db
      .select({ id: orders.id, ref: orders.ref, status: orders.status, at: orders.createdAt })
      .from(orders)
      .where(sql`lower(${orders.email}) = ${e}`)
      .orderBy(desc(orders.createdAt))
      .limit(50),
    db
      .select({ id: testimonials.id, status: testimonials.status, at: testimonials.createdAt })
      .from(testimonials)
      .where(sql`lower(${testimonials.contactEmail}) = ${e}`)
      .orderBy(desc(testimonials.createdAt))
      .limit(20),
  ]);
  const invs = cls.length
    ? await db
        .select({ id: invoices.id, number: invoices.number, status: invoices.status, at: invoices.createdAt })
        .from(invoices)
        .where(inArray(invoices.clientId, cls.map((c) => c.id)))
        .orderBy(desc(invoices.createdAt))
        .limit(50)
    : [];
  const items: ActivityItem[] = [
    ...apps.map((a) => ({ kind: "Application", label: a.title, detail: `${a.ref} · ${a.stage}`, href: `/admin/applications/${a.id}`, at: a.at })),
    ...inqs.map((i) => ({ kind: "Inquiry", label: i.ref, detail: `${i.type} · ${i.status}`, href: `/admin/inquiries/${i.id}`, at: i.at })),
    ...cls.map((c) => ({ kind: "Client", label: c.name, detail: c.company || "Client record", href: `/admin/clients/${c.id}`, at: c.at })),
    ...invs.map((v) => ({ kind: "Invoice", label: v.number, detail: v.status, href: `/admin/invoices/${v.id}`, at: v.at })),
    ...ords.map((o) => ({ kind: "Order", label: o.ref, detail: o.status, href: `/admin/shop/orders/${o.id}`, at: o.at })),
    ...revs.map((r) => ({ kind: "Review", label: "Testimonial", detail: r.status, href: `/admin/testimonials`, at: r.at })),
  ];
  return items.sort((a, b) => b.at.getTime() - a.at.getTime());
}
