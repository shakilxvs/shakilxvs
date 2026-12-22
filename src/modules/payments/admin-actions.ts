"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { clients, invoiceItems, invoices } from "@/lib/db/schema";
import { requireAdmin, type AdminContext } from "@/modules/admin/context";
import { formObject } from "@/modules/admin/form-data";
import { fail, ok, zodFail, type ActionState } from "@/modules/admin/state";
import { auditAdmin, changes } from "@/modules/admin/write";
import { clientSchema, idSchema, invoiceSchema, methodsFormSchema, recordSchema, rejectSchema, verifySchema, voidSchema } from "./admin-schema";
import { parseAmount } from "./money";
import { invoiceEmailProps, notifyInvoiceIssued, notifyPaymentVerified, notifyProofRejected, notifyReminder } from "./notify";
import { invoiceEmailSchema } from "@/modules/email/composer-schema";
import { replyToAddress, sendEmail } from "@/modules/email";
import { randomUUID } from "node:crypto";
import { getPaymentMethods, getSubmission, savePaymentMethodsRow } from "./queries";
import {
  createClient,
  createInvoice,
  issueInvoice,
  PaymentError,
  recordPayment,
  rejectSubmission,
  setClientArchived,
  stampManualReminder,
  updateDraftInvoice,
  verifySubmission,
  voidInvoice,
  updateClient,
  type Actor,
} from "./service";

/**
 * Owner-console actions for clients, invoices and payments. Each one starts with
 * requireAdmin() (admin role + allow-listed email + TOTP), validates with Zod, and writes
 * through service.ts, which audits every step.
 */

const actor = (ctx: AdminContext): Actor => ({ db: ctx.db, actorId: ctx.actorId, ip: ctx.ip, userAgent: ctx.userAgent });

/** Known errors become a message; anything else is logged without details and rethrown. */
async function run(fn: () => Promise<ActionState>): Promise<ActionState> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof PaymentError) return fail(err.message);
    throw err;
  }
}

function refresh() {
  revalidatePath("/admin", "layout");
}

// ---------------------------------------------------------------- clients

export async function saveClient(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/clients");
  const parsed = clientSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const { id, ...values } = parsed.data;
  return run(async () => {
    if (id) {
      await updateClient(actor(ctx), id, values);
      refresh();
      return ok("Client saved.");
    }
    const newId = await createClient(actor(ctx), values);
    refresh();
    return ok("Client created.", { id: newId, redirectTo: `/admin/clients/${newId}` });
  });
}

export async function archiveClient(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/clients");
  const parsed = idSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const archive = fd.get("archive") === "archive";
  return run(async () => {
    await setClientArchived(actor(ctx), parsed.data.id, archive);
    refresh();
    return ok(archive ? "Client archived. Their invoices are kept." : "Client restored.");
  });
}

// ---------------------------------------------------------------- invoices

async function emailIssued(ctx: AdminContext, invoiceId: string) {
  const [row] = await ctx.db.select({ invoice: invoices, client: clients }).from(invoices).innerJoin(clients, eq(clients.id, invoices.clientId)).where(eq(invoices.id, invoiceId)).limit(1);
  const items = await ctx.db.select().from(invoiceItems).where(eq(invoiceItems.invoiceId, invoiceId)).orderBy(invoiceItems.sortOrder);
  if (row) after(() => notifyInvoiceIssued(row.invoice, row.client, items));
}

/** Saves a draft (new or existing). With intent "issue", saves then issues and emails the client. */
export async function saveInvoice(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/payments");
  const parsed = invoiceSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const { id, intent, items, clientId, title, currency, issueDate, dueDate, discountMinor, taxRateBp, notes, emailCheck } = parsed.data;
  const input = { clientId, title, currency, issueDate, dueDate, discountMinor, taxRateBp, notes, emailCheck, items };
  return run(async () => {
    const a = actor(ctx);
    let invoiceId = id;
    let created = false;
    if (invoiceId) await updateDraftInvoice(a, invoiceId, input);
    else {
      invoiceId = (await createInvoice(a, input)).id;
      created = true;
    }
    if (intent === "issue") {
      await issueInvoice(a, invoiceId);
      await emailIssued(ctx, invoiceId);
      refresh();
      return ok("Invoice issued. The client gets it by email with the pay link.", { id: invoiceId, redirectTo: `/admin/invoices/${invoiceId}` });
    }
    refresh();
    return created ? ok("Draft saved.", { id: invoiceId, redirectTo: `/admin/invoices/${invoiceId}` }) : ok("Draft saved.");
  });
}

export async function issueDraft(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/payments");
  const parsed = idSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  return run(async () => {
    await issueInvoice(actor(ctx), parsed.data.id);
    await emailIssued(ctx, parsed.data.id);
    refresh();
    return ok("Invoice issued. The client gets it by email with the pay link.");
  });
}

export async function voidInvoiceAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/payments");
  const parsed = voidSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  return run(async () => {
    await voidInvoice(actor(ctx), parsed.data.id, parsed.data.reason);
    refresh();
    return ok("Invoice voided. Its pay page now says it was cancelled.");
  });
}

export async function sendReminder(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/payments");
  const parsed = idSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  return run(async () => {
    const inv = await stampManualReminder(actor(ctx), parsed.data.id);
    const [client] = await ctx.db.select().from(clients).where(eq(clients.id, inv.clientId)).limit(1);
    if (client) after(() => notifyReminder(inv, client));
    refresh();
    return ok("Reminder sent.");
  });
}

/**
 * Emails an issued invoice (or just its pay link) to any addresses the admin types, with an
 * optional copy and note. Also the "Resend" button: each press is a new email. Never changes the
 * invoice itself, and never marks anything paid.
 */
export async function emailInvoiceAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/payments");
  const parsed = invoiceEmailSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const v = parsed.data;
  const [row] = await ctx.db.select({ invoice: invoices, client: clients }).from(invoices).innerJoin(clients, eq(clients.id, invoices.clientId)).where(eq(invoices.id, v.id)).limit(1);
  if (!row) return fail("That invoice no longer exists.");
  if (row.invoice.status === "draft") return fail("Issue the invoice first. Drafts have no pay link yet.");
  if (row.invoice.status === "void") return fail("This invoice is void, so it can't be sent.");
  const items = await ctx.db.select().from(invoiceItems).where(eq(invoiceItems.invoiceId, v.id)).orderBy(invoiceItems.sortOrder);
  const r = await sendEmail({
    template: "invoice-issued",
    to: v.to,
    cc: v.cc,
    props: { ...invoiceEmailProps(row.invoice, row.client, items), mode: v.mode, message: v.message || undefined },
    replyTo: replyToAddress(),
    tags: { invoice: row.invoice.number, kind: "invoice-send" },
    idempotencyKey: `invoice-send/${v.id}/${randomUUID()}`,
  });
  await auditAdmin(ctx, "invoice.email", "invoice", v.id, { recipients: v.to.length + v.cc.length, mode: v.mode, status: r.status });
  refresh();
  const people = v.to.length + v.cc.length;
  switch (r.status) {
    case "sent":
      return ok(`${v.mode === "link" ? "Pay link" : "Invoice"} sent to ${people} ${people === 1 ? "address" : "addresses"}.`);
    case "queued":
      return ok("Queued: today's email limit is reached, so it goes out with the next queue run.");
    case "skipped":
      return ok("Logged but not sent: RESEND_API_KEY isn't set on this deployment.");
    case "suppressed":
      return fail(`Not sent: that address is suppressed (${r.reason}).`);
    default:
      return ok("Sent.");
  }
}

// ---------------------------------------------------------------- proofs and payments

async function clientOf(ctx: AdminContext, clientId: string) {
  const [c] = await ctx.db.select().from(clients).where(eq(clients.id, clientId)).limit(1);
  return c;
}

/** Confirms a client's proof after the three checks: records the payment and emails a receipt. */
export async function verifyProof(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/payments");
  const parsed = verifySchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const sub = await getSubmission(ctx.db, parsed.data.submissionId);
  if (!sub) return fail("This proof no longer exists.");
  const [inv] = await ctx.db.select().from(invoices).where(eq(invoices.id, sub.invoiceId)).limit(1);
  const amountMinor = parseAmount(parsed.data.amount, inv?.currency ?? "USD");
  if (!amountMinor) return fail("Some fields need a look.", { amount: "Enter the amount that arrived, like 1200 or 1,200.50." });
  return run(async () => {
    const { payment, invoice } = await verifySubmission(actor(ctx), { submissionId: sub.id, amountMinor, receivedOn: parsed.data.receivedOn, note: parsed.data.note });
    const client = await clientOf(ctx, invoice.clientId);
    if (client) after(() => notifyPaymentVerified(invoice, client, payment));
    refresh();
    return ok(invoice.status === "paid" ? `Payment confirmed. ${invoice.number} is paid and the receipt is on its way.` : `Payment confirmed (receipt ${payment.receiptNumber}). The rest is still due.`);
  });
}

export async function rejectProof(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/payments");
  const parsed = rejectSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  return run(async () => {
    const { invoice } = await rejectSubmission(actor(ctx), parsed.data);
    const client = await clientOf(ctx, invoice.clientId);
    if (client) after(() => notifyProofRejected(invoice, client, parsed.data.message));
    refresh();
    return ok("Proof rejected. The client was told why and the invoice stays unpaid.");
  });
}

/** A payment that arrived without a proof upload. */
export async function recordPaymentAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/payments");
  const parsed = recordSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const [inv] = await ctx.db.select().from(invoices).where(eq(invoices.id, parsed.data.invoiceId)).limit(1);
  if (!inv) return fail("This invoice no longer exists.");
  const amountMinor = parseAmount(parsed.data.amount, inv.currency);
  if (!amountMinor) return fail("Some fields need a look.", { amount: "Enter the amount that arrived, like 1200 or 1,200.50." });
  const methods = await getPaymentMethods(ctx.db);
  const methodLabel = methods.find((m) => m.key === parsed.data.method)?.label ?? (parsed.data.method === "other" ? "Other" : parsed.data.method);
  return run(async () => {
    const { payment, invoice } = await recordPayment(actor(ctx), {
      invoiceId: inv.id,
      amountMinor,
      receivedOn: parsed.data.receivedOn,
      method: parsed.data.method,
      methodLabel,
      reference: parsed.data.reference,
      note: parsed.data.note,
    });
    const client = await clientOf(ctx, invoice.clientId);
    if (client) after(() => notifyPaymentVerified(invoice, client, payment));
    refresh();
    return ok(`Payment recorded (receipt ${payment.receiptNumber}).`);
  });
}

// ---------------------------------------------------------------- payment methods

export async function savePaymentMethods(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/payments/methods");
  const parsed = methodsFormSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error, parsed.error.issues[0]?.message ?? "Some fields need a look.");
  const before = await getPaymentMethods(ctx.db);
  await savePaymentMethodsRow(ctx.db, parsed.data.methods, ctx.actorId);
  await auditAdmin(ctx, "payments.methods", "settings", "1", changes({ methods: before }, { methods: parsed.data.methods }));
  return ok("Payment methods saved. Pay pages show them now.");
}
