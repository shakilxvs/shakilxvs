import { and, asc, count, eq, inArray, isNull, lt, sql, sum } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { upsertContact } from "@/modules/contacts/store";
import { clients, invoiceItems, invoices, paymentSubmissions, payments } from "@/lib/db/schema";
import { audit } from "@/modules/audit";
import { computeTotals, formatMoney, MAX_TOTAL_MINOR, type Currency } from "./money";
import { invoiceNumber, newInvoiceRef, receiptNumber } from "./ref";
import { dhakaDay } from "@/lib/format";
import { blockedReason, deriveStatus, OPEN_STATUSES, type InvoiceStatus } from "./status";

/**
 * Invoice and payment writes. Every function takes the database and the actor, writes one
 * audit row per step, and keeps the invoice status in line with `deriveStatus`.
 *
 * Hard rule (tested): `submitProof` is the only write a client can trigger. It inserts a
 * pending `payment_submissions` row and nothing else. `payments` rows and `paid_minor` are
 * written only by `verifySubmission` and `recordPayment`, which the admin actions call after
 * requireAdmin().
 */

/** Who is acting. `actorId` is null only for the public proof form and the daily cron. */
export type Actor = { db: Db; actorId: string | null; ip?: string | null; userAgent?: string | null };
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export class PaymentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PaymentError";
  }
}

function log(a: Actor, db: Db | Tx, action: string, entity: string, entityId: string, diff?: unknown) {
  return audit(db as Db, { actorId: a.actorId, action, entity, entityId, diff, ip: a.ip, userAgent: a.userAgent });
}

const isUnique = (err: unknown) => {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code === "23505" || e?.cause?.code === "23505";
};

// ---------------------------------------------------------------- clients

export type ClientInput = {
  name: string;
  company: string;
  email: string;
  phone: string;
  country: string;
  address: string;
  notes: string;
  inquiryId: string | null;
};

export async function createClient(a: Actor, values: ClientInput): Promise<string> {
  const [row] = await a.db
    .insert(clients)
    .values({ ...values, createdBy: a.actorId })
    .returning({ id: clients.id });
  await log(a, a.db, "client.create", "client", row.id, { name: values.name, inquiryId: values.inquiryId });
  await upsertContact(a.db, { email: values.email, name: values.name, phone: values.phone, type: "client", source: "manual" });
  return row.id;
}

export async function updateClient(a: Actor, id: string, values: ClientInput): Promise<void> {
  const [before] = await a.db.select().from(clients).where(eq(clients.id, id)).limit(1);
  if (!before) throw new PaymentError("This client no longer exists.");
  await a.db.update(clients).set(values).where(eq(clients.id, id));
  const changed = Object.keys(values).filter((k) => JSON.stringify(before[k as keyof typeof before]) !== JSON.stringify(values[k as keyof ClientInput]));
  // Field names only: client details are personal data and stay out of the audit log.
  await log(a, a.db, "client.update", "client", id, { fields: changed });
  if (changed.includes("email")) await upsertContact(a.db, { email: values.email, name: values.name, phone: values.phone, type: "client", source: "manual" });
}

/** Contacts: a client billed or paying is a client (after the commit, never inside it). */
async function captureClient(db: Db, clientId: string) {
  const [c] = await db.select({ email: clients.email, name: clients.name, phone: clients.phone }).from(clients).where(eq(clients.id, clientId)).limit(1);
  if (c) await upsertContact(db, { ...c, type: "client", source: "payment" });
}

export async function setClientArchived(a: Actor, id: string, archived: boolean): Promise<void> {
  const res = await a.db
    .update(clients)
    .set({ archivedAt: archived ? new Date() : null })
    .where(eq(clients.id, id))
    .returning({ id: clients.id });
  if (!res.length) throw new PaymentError("This client no longer exists.");
  await log(a, a.db, archived ? "client.archive" : "client.unarchive", "client", id);
}

// ---------------------------------------------------------------- invoices

export type ItemInput = { description: string; quantity: number; unitMinor: number };

export type InvoiceInput = {
  clientId: string;
  title: string;
  currency: Currency;
  issueDate: string;
  dueDate: string;
  discountMinor: number;
  taxRateBp: number;
  notes: string;
  emailCheck: boolean;
  items: ItemInput[];
};

const TOO_LARGE = "That total is too large for one invoice.";

function totalsFor(input: InvoiceInput) {
  let t: ReturnType<typeof computeTotals>;
  try {
    t = computeTotals(input.items, input.discountMinor, input.taxRateBp);
  } catch (err) {
    // A huge quantity x price leaves safe-integer range before the total check below can run.
    if (err instanceof RangeError) throw new PaymentError(TOO_LARGE);
    throw err;
  }
  if (t.totalMinor > MAX_TOTAL_MINOR || t.subtotalMinor > MAX_TOTAL_MINOR) throw new PaymentError(TOO_LARGE);
  return t;
}

async function writeItems(tx: Tx, invoiceId: string, items: ItemInput[]) {
  await tx.delete(invoiceItems).where(eq(invoiceItems.invoiceId, invoiceId));
  if (!items.length) return;
  await tx.insert(invoiceItems).values(
    items.map((it, i) => ({
      invoiceId,
      description: it.description,
      quantity: it.quantity,
      unitMinor: it.unitMinor,
      amountMinor: computeTotals([it], 0, 0).subtotalMinor,
      sortOrder: i,
    })),
  );
}

/**
 * Highest sequence in a "XX-0042" column, compared as a number: a text max() would rank
 * "SX-9999" above "SX-10000" and hand out the same number again after #9999.
 */
async function highestSeq(tx: Tx, column: typeof invoices.number | typeof payments.receiptNumber): Promise<number> {
  const [m] = await tx
    .select({ n: sql<string | null>`max(case when ${column} ~ '^[A-Z]{2}-[0-9]+$' then substring(${column} from 4)::bigint end)` })
    .from(column.table);
  return Number(m?.n ?? 0);
}

/** Creates a draft with the next invoice number and a fresh unguessable ref. */
export async function createInvoice(a: Actor, input: InvoiceInput): Promise<{ id: string; number: string }> {
  const [client] = await a.db.select({ id: clients.id }).from(clients).where(eq(clients.id, input.clientId)).limit(1);
  if (!client) throw new PaymentError("Pick a client.");
  const totals = totalsFor(input);
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const created = await a.db.transaction(async (tx) => {
        const number = invoiceNumber((await highestSeq(tx, invoices.number)) + 1);
        const { items, ...rest } = input;
        const [row] = await tx
          .insert(invoices)
          .values({ ...rest, ...totals, number, ref: newInvoiceRef(), status: "draft", createdBy: a.actorId, updatedBy: a.actorId })
          .returning({ id: invoices.id });
        await writeItems(tx, row.id, items);
        await log(a, tx, "invoice.create", "invoice", row.id, { number, currency: input.currency, totalMinor: totals.totalMinor, items: items.length });
        return { id: row.id, number };
      });
      await captureClient(a.db, input.clientId);
      return created;
    } catch (err) {
      if (!isUnique(err) || attempt === 2) throw err;
    }
  }
  throw new PaymentError("Could not number the invoice. Try again.");
}

/** Saves a draft. Issued invoices are locked: void and re-issue instead. */
export async function updateDraftInvoice(a: Actor, id: string, input: InvoiceInput): Promise<void> {
  const totals = totalsFor(input);
  await a.db.transaction(async (tx) => {
    const [before] = await tx.select().from(invoices).where(eq(invoices.id, id)).for("update").limit(1);
    if (!before) throw new PaymentError("This invoice no longer exists.");
    const why = blockedReason("edit", before);
    if (why) throw new PaymentError(why);
    const { items, ...rest } = input;
    await tx
      .update(invoices)
      .set({ ...rest, ...totals, updatedBy: a.actorId })
      .where(eq(invoices.id, id));
    await writeItems(tx, id, items);
    await log(a, tx, "invoice.update", "invoice", id, {
      totalMinor: { from: before.totalMinor, to: totals.totalMinor },
      dueDate: { from: before.dueDate, to: input.dueDate },
      items: items.length,
    });
  });
}

/** Draft -> sent. The caller emails the client. */
export async function issueInvoice(a: Actor, id: string, now = new Date()) {
  return a.db.transaction(async (tx) => {
    const [before] = await tx.select().from(invoices).where(eq(invoices.id, id)).for("update").limit(1);
    if (!before) throw new PaymentError("This invoice no longer exists.");
    const why = blockedReason("issue", before);
    if (why) throw new PaymentError(why);
    const status = deriveStatus({ ...before, status: "sent", pendingProofs: 0, today: dhakaDay(now) });
    const [row] = await tx.update(invoices).set({ status, sentAt: now, updatedBy: a.actorId }).where(eq(invoices.id, id)).returning();
    await log(a, tx, "invoice.issue", "invoice", id, { status: { from: before.status, to: status }, number: before.number });
    return row;
  });
}

/** Voids an invoice that has no verified payments. Pending proofs are closed as rejected. */
export async function voidInvoice(a: Actor, id: string, reason: string, now = new Date()) {
  await a.db.transaction(async (tx) => {
    const [before] = await tx.select().from(invoices).where(eq(invoices.id, id)).for("update").limit(1);
    if (!before) throw new PaymentError("This invoice no longer exists.");
    const why = blockedReason("void", before);
    if (why) throw new PaymentError(why);
    await tx.update(invoices).set({ status: "void", voidedAt: now, voidReason: reason, updatedBy: a.actorId }).where(eq(invoices.id, id));
    await tx
      .update(paymentSubmissions)
      .set({ status: "rejected", reviewedBy: a.actorId, reviewedAt: now, rejectReason: "Invoice void" })
      .where(and(eq(paymentSubmissions.invoiceId, id), eq(paymentSubmissions.status, "pending")));
    await log(a, tx, "invoice.void", "invoice", id, { status: { from: before.status, to: "void" }, reason });
  });
}

/**
 * Recomputes paid_minor from verified payments and the status from deriveStatus. Draft and
 * void never change here. Returns the status before and after.
 */
export async function refreshInvoiceStatus(tx: Db | Tx, invoiceId: string, now = new Date()) {
  const [inv] = await tx.select().from(invoices).where(eq(invoices.id, invoiceId)).limit(1);
  if (!inv) throw new PaymentError("This invoice no longer exists.");
  const [[paid], [pending]] = await Promise.all([
    tx.select({ s: sum(payments.amountMinor) }).from(payments).where(eq(payments.invoiceId, invoiceId)),
    tx
      .select({ n: count() })
      .from(paymentSubmissions)
      .where(and(eq(paymentSubmissions.invoiceId, invoiceId), eq(paymentSubmissions.status, "pending"))),
  ]);
  const paidMinor = Number(paid?.s ?? 0);
  const status = deriveStatus({ ...inv, paidMinor, pendingProofs: Number(pending?.n ?? 0), today: dhakaDay(now) });
  if (status !== inv.status || paidMinor !== inv.paidMinor) {
    await tx
      .update(invoices)
      .set({ status, paidMinor, paidAt: status === "paid" ? (inv.paidAt ?? now) : null })
      .where(eq(invoices.id, invoiceId));
  }
  return { before: inv.status, after: status, paidMinor, invoice: { ...inv, status, paidMinor } };
}

// ---------------------------------------------------------------- client proof (public)

export type ProofInput = {
  invoiceId: string;
  method: string;
  methodLabel: string;
  amountMinor: number;
  transactionId: string;
  sentOn: string;
  payerName: string;
  note: string;
  file: { publicId: string; format: string; bytes: number } | null;
  fileType: string;
};

/**
 * A client's payment proof. Inserts one pending submission and moves the invoice to
 * `proof_received`. Never writes `payments` and never changes `paid_minor`, so it cannot
 * mark an invoice paid, whatever amount the client reports.
 */
export async function submitProof(a: Actor, input: ProofInput, now = new Date()) {
  const done = await a.db.transaction(async (tx) => {
    const [inv] = await tx.select().from(invoices).where(eq(invoices.id, input.invoiceId)).for("update").limit(1);
    if (!inv) throw new PaymentError("This invoice is not open for payment.");
    const [pending] = await tx
      .select({ n: count() })
      .from(paymentSubmissions)
      .where(and(eq(paymentSubmissions.invoiceId, inv.id), eq(paymentSubmissions.status, "pending")));
    const why = blockedReason("submitProof", { ...inv, pendingProofs: Number(pending?.n ?? 0) });
    if (why) throw new PaymentError(why);

    const [sub] = await tx
      .insert(paymentSubmissions)
      .values({
        invoiceId: inv.id,
        method: input.method,
        methodLabel: input.methodLabel,
        amountMinor: input.amountMinor,
        transactionId: input.transactionId,
        sentOn: input.sentOn,
        payerName: input.payerName,
        note: input.note,
        filePublicId: input.file?.publicId ?? null,
        fileFormat: input.file?.format ?? null,
        fileBytes: input.file?.bytes ?? null,
        fileType: input.fileType,
        status: "pending",
      })
      .returning();
    const { before, after } = await refreshInvoiceStatus(tx, inv.id, now);
    await log(a, tx, "payment.proof_submitted", "invoice", inv.id, {
      submissionId: sub.id,
      method: input.method,
      amountMinor: input.amountMinor,
      file: Boolean(input.file),
      status: { from: before, to: after },
    });
    return { submission: sub, invoice: { ...inv, status: after } };
  });
  await captureClient(a.db, done.invoice.clientId);
  return done;
}

// ---------------------------------------------------------------- admin review

async function nextReceipt(tx: Tx): Promise<string> {
  // Two verifications at once would read the same highest number: take turns for the rest of
  // the transaction (the lock ends with it).
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('payments.receipt_number'))`);
  return receiptNumber((await highestSeq(tx, payments.receiptNumber)) + 1);
}

export type VerifyInput = { submissionId: string; amountMinor: number; receivedOn: string; note: string };

/**
 * Admin confirms a proof: the money is in the account. Records a verified payment (with a
 * receipt number), marks the proof accepted and updates the invoice. The only path, with
 * recordPayment, that changes what is paid.
 */
export async function verifySubmission(a: Actor, input: VerifyInput, now = new Date()) {
  if (!a.actorId) throw new PaymentError("Only an admin can verify a payment.");
  if (input.amountMinor <= 0) throw new PaymentError("Enter the amount that arrived.");
  return a.db.transaction(async (tx) => {
    const [sub] = await tx.select().from(paymentSubmissions).where(eq(paymentSubmissions.id, input.submissionId)).for("update").limit(1);
    if (!sub) throw new PaymentError("This proof no longer exists.");
    if (sub.status !== "pending") throw new PaymentError("This proof has already been reviewed.");
    const [inv] = await tx.select().from(invoices).where(eq(invoices.id, sub.invoiceId)).for("update").limit(1);
    if (!inv || blockedReason("recordPayment", inv)) throw new PaymentError("This invoice is not open for payment.");

    await tx
      .update(paymentSubmissions)
      .set({ status: "accepted", reviewedBy: a.actorId, reviewedAt: now })
      .where(eq(paymentSubmissions.id, sub.id));
    const receipt = await nextReceipt(tx);
    const [payment] = await tx
      .insert(payments)
      .values({
        invoiceId: inv.id,
        submissionId: sub.id,
        receiptNumber: receipt,
        amountMinor: input.amountMinor,
        currency: inv.currency,
        method: sub.method,
        methodLabel: sub.methodLabel,
        reference: sub.transactionId,
        receivedOn: input.receivedOn,
        recordedBy: a.actorId,
        note: input.note,
      })
      .returning();
    const res = await refreshInvoiceStatus(tx, inv.id, now);
    await log(a, tx, "payment.verified", "invoice", inv.id, {
      submissionId: sub.id,
      paymentId: payment.id,
      receipt,
      amountMinor: input.amountMinor,
      reportedMinor: sub.amountMinor,
      receivedOn: input.receivedOn,
      status: { from: res.before, to: res.after },
    });
    return { payment, invoice: res.invoice };
  });
}

/** Admin rejects a proof with a reason. Nothing is paid; the client can send new proof. */
export async function rejectSubmission(a: Actor, input: { submissionId: string; reason: string; message: string }, now = new Date()) {
  if (!a.actorId) throw new PaymentError("Only an admin can review a proof.");
  return a.db.transaction(async (tx) => {
    const [sub] = await tx.select().from(paymentSubmissions).where(eq(paymentSubmissions.id, input.submissionId)).for("update").limit(1);
    if (!sub) throw new PaymentError("This proof no longer exists.");
    if (sub.status !== "pending") throw new PaymentError("This proof has already been reviewed.");
    await tx
      .update(paymentSubmissions)
      .set({ status: "rejected", reviewedBy: a.actorId, reviewedAt: now, rejectReason: input.reason, rejectMessage: input.message })
      .where(eq(paymentSubmissions.id, sub.id));
    const res = await refreshInvoiceStatus(tx, sub.invoiceId, now);
    await log(a, tx, "payment.proof_rejected", "invoice", sub.invoiceId, {
      submissionId: sub.id,
      reason: input.reason,
      status: { from: res.before, to: res.after },
    });
    return { submission: sub, invoice: res.invoice };
  });
}

export type ManualPaymentInput = {
  invoiceId: string;
  amountMinor: number;
  receivedOn: string;
  method: string;
  methodLabel: string;
  reference: string;
  note: string;
};

/** Admin records a payment that arrived without a proof upload (e.g. a Payoneer request). */
export async function recordPayment(a: Actor, input: ManualPaymentInput, now = new Date()) {
  if (!a.actorId) throw new PaymentError("Only an admin can record a payment.");
  if (input.amountMinor <= 0) throw new PaymentError("Enter the amount that arrived.");
  return a.db.transaction(async (tx) => {
    const [inv] = await tx.select().from(invoices).where(eq(invoices.id, input.invoiceId)).for("update").limit(1);
    if (!inv) throw new PaymentError("This invoice no longer exists.");
    const why = blockedReason("recordPayment", inv);
    if (why) throw new PaymentError(why);
    const receipt = await nextReceipt(tx);
    const [payment] = await tx
      .insert(payments)
      .values({
        invoiceId: inv.id,
        receiptNumber: receipt,
        amountMinor: input.amountMinor,
        currency: inv.currency,
        method: input.method,
        methodLabel: input.methodLabel,
        reference: input.reference,
        receivedOn: input.receivedOn,
        recordedBy: a.actorId,
        note: input.note,
      })
      .returning();
    const res = await refreshInvoiceStatus(tx, inv.id, now);
    await log(a, tx, "payment.recorded", "invoice", inv.id, {
      paymentId: payment.id,
      receipt,
      amountMinor: input.amountMinor,
      method: input.method,
      status: { from: res.before, to: res.after },
    });
    return { payment, invoice: res.invoice };
  });
}

// ---------------------------------------------------------------- reminders (daily cron)

export const REMINDER_LIMIT = 3;
export const REMINDER_GAP_DAYS = 7;

/**
 * Daily: marks open invoices past their due date overdue, then picks the overdue ones that
 * are due a reminder (at most REMINDER_LIMIT, REMINDER_GAP_DAYS apart) and stamps them. The
 * caller emails each returned invoice. Audited with no actor (system).
 */
export async function runOverdueCheck(db: Db, now = new Date()) {
  const today = dhakaDay(now);
  const sys: Actor = { db, actorId: null, userAgent: "cron" };
  const late = await db
    .select({ id: invoices.id })
    .from(invoices)
    .where(and(inArray(invoices.status, OPEN_STATUSES as InvoiceStatus[]), lt(invoices.dueDate, today)));
  let markedOverdue = 0;
  for (const { id } of late) {
    const res = await refreshInvoiceStatus(db, id, now);
    if (res.before !== res.after && res.after === "overdue") {
      markedOverdue++;
      await log(sys, db, "invoice.overdue", "invoice", id, { status: { from: res.before, to: res.after } });
    }
  }
  const gapMs = REMINDER_GAP_DAYS * 24 * 60 * 60 * 1000;
  const cutoff = new Date(now.getTime() - gapMs + 60 * 60 * 1000);
  const due = await db
    .select({ invoice: invoices, client: clients })
    .from(invoices)
    .innerJoin(clients, eq(clients.id, invoices.clientId))
    .where(
      and(
        eq(invoices.status, "overdue"),
        lt(invoices.reminderCount, REMINDER_LIMIT),
        sql`(${invoices.lastReminderAt} is null or ${invoices.lastReminderAt} <= ${cutoff})`,
      ),
    )
    .orderBy(asc(invoices.dueDate));
  for (const { invoice } of due) {
    await db
      .update(invoices)
      .set({ lastReminderAt: now, reminderCount: sql`${invoices.reminderCount} + 1` })
      .where(eq(invoices.id, invoice.id));
    await log(sys, db, "invoice.reminder", "invoice", invoice.id, { n: invoice.reminderCount + 1, auto: true });
  }
  return { checked: late.length, markedOverdue, reminders: due };
}

/** Admin "Send reminder" on one open invoice. */
export async function stampManualReminder(a: Actor, invoiceId: string, now = new Date()) {
  const [inv] = await a.db.select().from(invoices).where(eq(invoices.id, invoiceId)).limit(1);
  if (!inv) throw new PaymentError("This invoice no longer exists.");
  const why = blockedReason("remind", inv);
  if (why) throw new PaymentError(why);
  if (inv.lastReminderAt && dhakaDay(inv.lastReminderAt) === dhakaDay(now)) throw new PaymentError("A reminder already went out today.");
  await a.db
    .update(invoices)
    .set({ lastReminderAt: now, reminderCount: sql`${invoices.reminderCount} + 1` })
    .where(eq(invoices.id, invoiceId));
  await log(a, a.db, "invoice.reminder", "invoice", invoiceId, { n: inv.reminderCount + 1, auto: false });
  return inv;
}

/** Open invoices whose client is archived are still billed; this only hides archived clients from pickers. */
export async function activeClientOptions(db: Db) {
  return db
    .select({ id: clients.id, name: clients.name, company: clients.company, email: clients.email })
    .from(clients)
    .where(isNull(clients.archivedAt))
    .orderBy(asc(clients.name))
    .limit(1000);
}

export const money = (minor: number, currency: Currency) => formatMoney(minor, currency);
