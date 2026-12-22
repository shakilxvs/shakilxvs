import { and, asc, count, desc, eq, ilike, inArray, isNotNull, isNull, or, sql, sum, type SQL } from "drizzle-orm";
import { LIST_CAP } from "@/lib/admin-lists";
import type { Db } from "@/lib/db";
import { auditLog, clients, inquiries, invoiceItems, invoices, paymentSubmissions, payments, siteSettings, users } from "@/lib/db/schema";
import { DEFAULT_PAYMENT_METHODS, type PaymentMethodConfig } from "./methods";
import { CURRENCIES, type Currency } from "./money";
import { isInvoiceRef } from "./ref";
import type { InvoiceStatus } from "./status";

/** Read models for the owner console and the pay page. Writes live in service.ts. */

const UUID = /^[0-9a-f-]{36}$/i;
const likeOf = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

// ---------------------------------------------------------------- payment methods

/** Saved methods, or the labelled defaults before the owner saves any. */
export async function getPaymentMethods(db: Db): Promise<PaymentMethodConfig[]> {
  const [row] = await db.select({ m: siteSettings.paymentMethods }).from(siteSettings).where(eq(siteSettings.id, 1)).limit(1);
  return row?.m ?? DEFAULT_PAYMENT_METHODS;
}

export async function savePaymentMethodsRow(db: Db, methods: PaymentMethodConfig[], actorId: string) {
  await db
    .insert(siteSettings)
    .values({ id: 1, paymentMethods: methods, updatedBy: actorId })
    .onConflictDoUpdate({ target: siteSettings.id, set: { paymentMethods: methods, updatedBy: actorId, updatedAt: new Date() } });
}

// ---------------------------------------------------------------- clients

export async function listClients(db: Db, opts: { q?: string; archived?: boolean } = {}) {
  const where: (SQL | undefined)[] = [opts.archived ? isNotNull(clients.archivedAt) : isNull(clients.archivedAt)];
  const q = (opts.q ?? "").trim().slice(0, 80);
  if (q) where.push(or(ilike(clients.name, likeOf(q)), ilike(clients.company, likeOf(q)), ilike(clients.email, likeOf(q))));
  const open = sql<number>`count(*) filter (where ${invoices.status} in ('sent','proof_received','partially_paid','overdue'))`;
  return db
    .select({
      id: clients.id,
      name: clients.name,
      company: clients.company,
      email: clients.email,
      country: clients.country,
      createdAt: clients.createdAt,
      invoices: count(invoices.id),
      open,
    })
    .from(clients)
    .leftJoin(invoices, eq(invoices.clientId, clients.id))
    .where(and(...where))
    .groupBy(clients.id)
    .orderBy(asc(clients.name))
    .limit(LIST_CAP);
}

export async function getClient(db: Db, id: string) {
  if (!UUID.test(id)) return null;
  const [row] = await db
    .select({ client: clients, inquiryRef: inquiries.ref, inquiryName: inquiries.name })
    .from(clients)
    .leftJoin(inquiries, eq(inquiries.id, clients.inquiryId))
    .where(eq(clients.id, id))
    .limit(1);
  return row ?? null;
}

/** Recent inquiries for the "came from" picker on the client form. */
export async function inquiryOptions(db: Db) {
  return db
    .select({ id: inquiries.id, ref: inquiries.ref, name: inquiries.name, company: inquiries.company, email: inquiries.email })
    .from(inquiries)
    .orderBy(desc(inquiries.createdAt))
    .limit(200);
}

export async function getInquiryForClient(db: Db, id: string) {
  if (!UUID.test(id)) return null;
  const [row] = await db.select().from(inquiries).where(eq(inquiries.id, id)).limit(1);
  return row ?? null;
}

// ---------------------------------------------------------------- invoices (admin)

export const INVOICE_FILTERS = ["all", "awaiting", "unpaid", "paid", "draft", "void"] as const;
export type InvoiceFilter = (typeof INVOICE_FILTERS)[number];

const FILTER_STATUSES: Record<Exclude<InvoiceFilter, "all">, InvoiceStatus[]> = {
  awaiting: ["proof_received"],
  unpaid: ["sent", "overdue", "partially_paid"],
  paid: ["paid"],
  draft: ["draft"],
  void: ["void"],
};

export async function listInvoices(db: Db, opts: { filter?: InvoiceFilter; clientId?: string; q?: string } = {}) {
  const where: (SQL | undefined)[] = [];
  if (opts.filter && opts.filter !== "all") where.push(inArray(invoices.status, FILTER_STATUSES[opts.filter]));
  if (opts.clientId && UUID.test(opts.clientId)) where.push(eq(invoices.clientId, opts.clientId));
  const q = (opts.q ?? "").trim().slice(0, 80);
  if (q) where.push(or(ilike(invoices.number, likeOf(q)), ilike(clients.name, likeOf(q)), ilike(clients.company, likeOf(q)), ilike(invoices.title, likeOf(q))));
  return db
    .select({
      id: invoices.id,
      number: invoices.number,
      title: invoices.title,
      status: invoices.status,
      currency: invoices.currency,
      totalMinor: invoices.totalMinor,
      paidMinor: invoices.paidMinor,
      dueDate: invoices.dueDate,
      issueDate: invoices.issueDate,
      clientId: clients.id,
      clientName: clients.name,
      clientCompany: clients.company,
    })
    .from(invoices)
    .innerJoin(clients, eq(clients.id, invoices.clientId))
    .where(where.length ? and(...where) : undefined)
    .orderBy(sql`case ${invoices.status} when 'proof_received' then 0 when 'overdue' then 1 when 'draft' then 3 else 2 end`, desc(invoices.createdAt))
    .limit(LIST_CAP);
}

export async function countInvoices(db: Db) {
  const rows = await db.select({ status: invoices.status, n: count() }).from(invoices).groupBy(invoices.status);
  const by = Object.fromEntries(rows.map((r) => [r.status, Number(r.n)])) as Partial<Record<InvoiceStatus, number>>;
  const of = (f: Exclude<InvoiceFilter, "all">) => FILTER_STATUSES[f].reduce((a, s) => a + (by[s] ?? 0), 0);
  return {
    all: rows.reduce((a, r) => a + Number(r.n), 0),
    awaiting: of("awaiting"),
    unpaid: of("unpaid"),
    paid: of("paid"),
    draft: of("draft"),
    void: of("void"),
    overdue: by.overdue ?? 0,
  };
}

export type MoneyByCurrency = Record<Currency, number>;
const zero = (): MoneyByCurrency => Object.fromEntries(CURRENCIES.map((c) => [c, 0])) as MoneyByCurrency;

/** Outstanding (open invoices, total minus verified) and verified in the last 30 days, per currency. */
export async function paymentTotals(db: Db, now = new Date()) {
  const since = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const [open, received, pendingProofs] = await Promise.all([
    db
      .select({ currency: invoices.currency, due: sql<string>`sum(${invoices.totalMinor} - ${invoices.paidMinor})` })
      .from(invoices)
      .where(inArray(invoices.status, ["sent", "proof_received", "partially_paid", "overdue"]))
      .groupBy(invoices.currency),
    db
      .select({ currency: payments.currency, s: sum(payments.amountMinor) })
      .from(payments)
      .where(sql`${payments.receivedOn} >= ${since}`)
      .groupBy(payments.currency),
    db.select({ n: count() }).from(paymentSubmissions).where(eq(paymentSubmissions.status, "pending")),
  ]);
  const outstanding = zero();
  for (const r of open) outstanding[r.currency] = Math.max(0, Number(r.due ?? 0));
  const last30 = zero();
  for (const r of received) last30[r.currency] = Number(r.s ?? 0);
  return { outstanding, last30, pendingProofs: Number(pendingProofs[0]?.n ?? 0) };
}

/** One invoice with its client, lines, proofs and payments (admin). */
export async function getInvoiceDetail(db: Db, id: string) {
  if (!UUID.test(id)) return null;
  const [head] = await db.select({ invoice: invoices, client: clients }).from(invoices).innerJoin(clients, eq(clients.id, invoices.clientId)).where(eq(invoices.id, id)).limit(1);
  if (!head) return null;
  const [items, submissions, paid] = await Promise.all([
    db.select().from(invoiceItems).where(eq(invoiceItems.invoiceId, id)).orderBy(asc(invoiceItems.sortOrder)),
    db.select().from(paymentSubmissions).where(eq(paymentSubmissions.invoiceId, id)).orderBy(desc(paymentSubmissions.createdAt)),
    db.select().from(payments).where(eq(payments.invoiceId, id)).orderBy(asc(payments.receivedOn), asc(payments.createdAt)),
  ]);
  return { ...head, items, submissions, payments: paid };
}

/** Audit trail of one invoice, newest first, with the actor's name. */
export async function invoiceHistory(db: Db, id: string, limit = 30) {
  return db
    .select({ id: auditLog.id, action: auditLog.action, diff: auditLog.diff, at: auditLog.createdAt, actorName: users.name, actorEmail: users.email })
    .from(auditLog)
    .leftJoin(users, eq(users.id, auditLog.actorId))
    .where(and(eq(auditLog.entity, "invoice"), eq(auditLog.entityId, id)))
    .orderBy(desc(auditLog.createdAt))
    .limit(limit);
}

export async function getSubmission(db: Db, id: string) {
  if (!UUID.test(id)) return null;
  const [row] = await db.select().from(paymentSubmissions).where(eq(paymentSubmissions.id, id)).limit(1);
  return row ?? null;
}

// ---------------------------------------------------------------- pay page (public)

/**
 * What /pay/<ref> may show. Only issued invoices (not drafts) are found. Never includes
 * internal notes, other invoices or the client's private details beyond the billing name.
 */
export async function getPublicInvoice(db: Db, ref: string) {
  if (!isInvoiceRef(ref)) return null;
  const [head] = await db
    .select({ invoice: invoices, clientName: clients.name, clientCompany: clients.company, clientEmail: clients.email })
    .from(invoices)
    .innerJoin(clients, eq(clients.id, invoices.clientId))
    .where(eq(invoices.ref, ref))
    .limit(1);
  if (!head || head.invoice.status === "draft") return null;
  const id = head.invoice.id;
  const [items, subs, paid] = await Promise.all([
    db.select().from(invoiceItems).where(eq(invoiceItems.invoiceId, id)).orderBy(asc(invoiceItems.sortOrder)),
    db
      .select({ id: paymentSubmissions.id, status: paymentSubmissions.status, createdAt: paymentSubmissions.createdAt, rejectMessage: paymentSubmissions.rejectMessage, methodLabel: paymentSubmissions.methodLabel })
      .from(paymentSubmissions)
      .where(eq(paymentSubmissions.invoiceId, id))
      .orderBy(desc(paymentSubmissions.createdAt))
      .limit(10),
    db
      .select({ receiptNumber: payments.receiptNumber, amountMinor: payments.amountMinor, receivedOn: payments.receivedOn, methodLabel: payments.methodLabel })
      .from(payments)
      .where(eq(payments.invoiceId, id))
      .orderBy(asc(payments.receivedOn)),
  ]);
  return { ...head, items, submissions: subs, payments: paid };
}
