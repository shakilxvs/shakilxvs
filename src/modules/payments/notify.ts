import "server-only";
import { ownerAlertRecipients } from "@/modules/email/alert-recipient";
import { siteUrl } from "@/lib/site-url";
import { sendEmail } from "@/modules/email";
import { fmtDay } from "@/lib/format";
import { amountDue, formatMoney, type Currency } from "./money";

/**
 * Billing emails. Each helper never throws: a mail problem must not undo a stored proof or a
 * verified payment. Failures log counts and the invoice number only, never addresses.
 */

type InvoiceLike = { id: string; number: string; ref: string; currency: Currency; totalMinor: number; paidMinor: number; dueDate: string; title: string };
type ClientLike = { name: string; email: string };

export const payUrl = (ref: string, base = siteUrl()) => `${base}/pay/${ref}`;
export const adminInvoiceUrl = (id: string, base = siteUrl()) => `${base}/admin/payments?inv=${id}`;

async function settle(event: string, number: string, jobs: Promise<unknown>[]) {
  const results = await Promise.allSettled(jobs);
  const failed = results.filter((r) => r.status === "rejected").length;
  if (failed) console.error(JSON.stringify({ event, invoice: number, failed, total: jobs.length }));
  return failed === 0;
}

type InvoiceFull = InvoiceLike & { issueDate: string; subtotalMinor: number; discountMinor: number; taxMinor: number };

/** The invoice email's props: inline summary (lines, totals, what's left) and the pay link. */
export function invoiceEmailProps(inv: InvoiceFull, client: ClientLike, lines: { description: string; amountMinor: number }[]) {
  const money = (n: number) => formatMoney(n, inv.currency);
  const due = amountDue(inv.totalMinor, inv.paidMinor);
  return {
    clientName: client.name,
    invoiceNumber: inv.number,
    total: money(inv.totalMinor),
    subtotal: money(inv.subtotalMinor),
    discount: inv.discountMinor ? `- ${money(inv.discountMinor)}` : undefined,
    tax: inv.taxMinor ? money(inv.taxMinor) : undefined,
    amountDue: inv.paidMinor > 0 ? money(due) : undefined,
    dueDate: fmtDay(inv.dueDate),
    issueDate: fmtDay(inv.issueDate),
    project: inv.title || undefined,
    lines: lines.map((l) => ({ description: l.description, amount: money(l.amountMinor) })),
    url: payUrl(inv.ref),
  };
}

export function notifyInvoiceIssued(inv: InvoiceFull, client: ClientLike, lines: { description: string; amountMinor: number }[]) {
  return settle("invoice.email_failed", inv.number, [
    sendEmail({
      template: "invoice-issued",
      to: client.email,
      props: invoiceEmailProps(inv, client, lines),
      tags: { invoice: inv.number },
    }),
  ]);
}

export async function notifyProofReceived(
  inv: InvoiceLike,
  client: ClientLike,
  proof: { amountMinor: number; methodLabel: string; transactionId: string; sentOn: string; note: string },
) {
  const amount = formatMoney(proof.amountMinor, inv.currency);
  return settle("payment.proof_email_failed", inv.number, [
    sendEmail({
      template: "payment-proof-received",
      to: client.email,
      props: { clientName: client.name, invoiceNumber: inv.number, amount, method: proof.methodLabel, url: payUrl(inv.ref) },
      tags: { invoice: inv.number },
    }),
    ...(await ownerAlertRecipients()).map((to) =>
      sendEmail({
        template: "payment-proof-alert",
        to,
        props: {
          invoiceNumber: inv.number,
          clientName: client.name,
          amount,
          method: proof.methodLabel,
          transactionId: proof.transactionId,
          sentOn: fmtDay(proof.sentOn),
          note: proof.note || undefined,
          adminUrl: adminInvoiceUrl(inv.id),
        },
        tags: { invoice: inv.number },
      }),
    ),
  ]);
}

export function notifyPaymentVerified(
  inv: InvoiceLike,
  client: ClientLike,
  payment: { receiptNumber: string; amountMinor: number; methodLabel: string; method: string; receivedOn: string },
) {
  const due = amountDue(inv.totalMinor, inv.paidMinor);
  return settle("payment.receipt_email_failed", inv.number, [
    sendEmail({
      template: "payment-receipt",
      to: client.email,
      props: {
        clientName: client.name,
        invoiceNumber: inv.number,
        receiptNumber: payment.receiptNumber,
        amount: formatMoney(payment.amountMinor, inv.currency),
        method: payment.methodLabel || payment.method,
        paidOn: fmtDay(payment.receivedOn),
        url: payUrl(inv.ref),
        balanceDue: due > 0 ? formatMoney(due, inv.currency) : undefined,
      },
      tags: { invoice: inv.number, receipt: payment.receiptNumber },
    }),
  ]);
}

export function notifyProofRejected(inv: InvoiceLike, client: ClientLike, message: string) {
  return settle("payment.reject_email_failed", inv.number, [
    sendEmail({
      template: "payment-proof-rejected",
      to: client.email,
      props: {
        clientName: client.name,
        invoiceNumber: inv.number,
        amountDue: formatMoney(amountDue(inv.totalMinor, inv.paidMinor), inv.currency),
        message,
        url: payUrl(inv.ref),
      },
      tags: { invoice: inv.number },
    }),
  ]);
}

export function notifyReminder(inv: InvoiceLike & { status: string; reminderCount: number }, client: ClientLike) {
  return settle("invoice.reminder_email_failed", inv.number, [
    sendEmail({
      template: "invoice-reminder",
      to: client.email,
      props: {
        clientName: client.name,
        invoiceNumber: inv.number,
        amountDue: formatMoney(amountDue(inv.totalMinor, inv.paidMinor), inv.currency),
        dueDate: fmtDay(inv.dueDate),
        overdue: inv.status === "overdue",
        url: payUrl(inv.ref),
      },
      tags: { invoice: inv.number },
      // One reminder per count: a manual and an automatic one on the same day are both sent.
      idempotencyKey: `invoice-reminder:${inv.id}:${inv.reminderCount + 1}`,
    }),
  ]);
}
