import Link from "next/link";
import { StatusPill, fmtDate } from "@/components/admin/ui";
import type { Db } from "@/lib/db";
import { dhakaDay, fmtDay } from "@/lib/format";
import { methodsFor } from "@/modules/payments/methods";
import { amountDue, formatMinor, formatMoney } from "@/modules/payments/money";
import { payUrl } from "@/modules/payments/notify";
import { getInvoiceDetail, getPaymentMethods, invoiceHistory } from "@/modules/payments/queries";
import { REMINDER_GAP_DAYS, REMINDER_LIMIT } from "@/modules/payments/service";
import { STATUS_LABELS, blockedReason, isOpen } from "@/modules/payments/status";
import { CopyLink, EmailInvoiceForm, IssueForm, RecordPaymentForm, RejectForm, ReminderForm, VerifyForm, VoidForm } from "./payment-forms";

/** What each audit action reads as in an invoice's history. */
export function historyLabel(action: string, diff: unknown, actor: string | null): string {
  const d = (diff ?? {}) as Record<string, unknown>;
  const by = actor ? ` by ${actor}` : "";
  switch (action) {
    case "invoice.create":
      return `Draft created${by}`;
    case "invoice.update":
      return `Draft edited${by}`;
    case "invoice.issue":
      return `Invoice sent${by}`;
    case "invoice.void":
      return `Voided${by}${d.reason ? `: ${String(d.reason)}` : ""}`;
    case "invoice.overdue":
      return "Marked overdue (daily check)";
    case "invoice.email": {
      const n = Number(d.recipients) || 1;
      return `${d.mode === "link" ? "Pay link" : "Invoice"} emailed to ${n} address${n === 1 ? "" : "es"}${by}`;
    }
    case "invoice.reminder":
      return d.auto ? "Reminder sent (daily check)" : `Reminder sent${by}`;
    case "payment.proof_submitted":
      return "Proof submitted by the client";
    case "payment.verified":
      return `Payment confirmed${by}`;
    case "payment.recorded":
      return `Payment recorded${by}`;
    case "payment.proof_rejected":
      return `Proof rejected${by}${d.reason ? `: ${String(d.reason)}` : ""}`;
    case "payment.proof_viewed":
      return `Proof file opened${by}`;
    default:
      return action;
  }
}

/** The right-hand panel of /admin/payments for one invoice (?inv=<id>). */
export async function InvoicePanel({ db, id, closeHref }: { db: Db; id: string; closeHref: string }) {
  const [detail, history, methods] = await Promise.all([getInvoiceDetail(db, id), invoiceHistory(db, id), getPaymentMethods(db)]);
  if (!detail) {
    return (
      <section className="a-card p-panel" aria-label="Invoice">
        <div className="a-card-b">
          <p style={{ margin: 0 }}>This invoice doesn&apos;t exist any more.</p>
        </div>
      </section>
    );
  }
  const { invoice: inv, client, submissions, payments } = detail;
  const due = amountDue(inv.totalMinor, inv.paidMinor);
  const pending = submissions.filter((s) => s.status === "pending");
  const proof = pending[0];
  const today = dhakaDay();
  const lastRejected = submissions.find((s) => s.status === "rejected");
  const nameOf = (h: (typeof history)[number]) => h.actorName || h.actorEmail || null;
  const reminderBlocked =
    blockedReason("remind", { status: inv.status, paidMinor: inv.paidMinor }) ??
    (inv.lastReminderAt && dhakaDay(inv.lastReminderAt) === today ? "A reminder already went out today." : null);
  const methodOptions = methodsFor(methods, inv.currency).map((m) => ({ value: m.key, label: m.label }));

  return (
    <section className="a-card p-panel a-side-panel" aria-labelledby="inv-panel-h">
      <div className="a-card-h">
        <h2 id="inv-panel-h">{inv.number}</h2>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <StatusPill status={inv.status} label={STATUS_LABELS[inv.status]} />
          <Link href={closeHref} className="a-hint" aria-label="Close panel">
            Close
          </Link>
        </div>
      </div>
      <div className="a-card-b">
        <p className="p-amount">{formatMoney(inv.totalMinor, inv.currency)}</p>
        <p style={{ margin: "4px 0 0", color: "var(--ink2)" }}>
          <Link href={`/admin/clients/${client.id}`}>{client.name}</Link>
          {client.company ? ` · ${client.company}` : ""}, due {fmtDay(inv.dueDate)}
        </p>
        {inv.title ? <p style={{ margin: "6px 0 0" }}>{inv.title}</p> : null}
        {inv.paidMinor > 0 && inv.status !== "paid" ? (
          <p style={{ margin: "6px 0 0" }}>
            Paid {formatMoney(inv.paidMinor, inv.currency)}, still due <strong>{formatMoney(due, inv.currency)}</strong>
          </p>
        ) : null}
        <p style={{ margin: "12px 0 0" }}>
          <Link href={`/admin/invoices/${inv.id}`}>Open invoice</Link>
          {" · "}
          <Link href={`/admin/invoices/${inv.id}/print`}>Print or save PDF</Link>
        </p>
      </div>

      {inv.status === "draft" ? (
        <div className="p-sec">
          <h3>Draft</h3>
          <p className="a-hint" style={{ margin: "0 0 12px" }}>
            Not sent yet. The client can&apos;t see it until you issue it.
          </p>
          <div className="p-actions">
            <Link className="btn bs a-btn" href={`/admin/invoices/${inv.id}`}>
              Edit draft
            </Link>
            <IssueForm id={inv.id} />
          </div>
        </div>
      ) : null}

      {proof ? (
        <>
          <div className="p-sec">
            <h3>Proof {pending.length > 1 ? `(1 of ${pending.length})` : ""}</h3>
            <dl className="a-dl">
              <dt>Method</dt>
              <dd>{proof.methodLabel}</dd>
              <dt>Reported</dt>
              <dd>{formatMoney(proof.amountMinor, inv.currency)}</dd>
              <dt>Transaction</dt>
              <dd>
                <code>{proof.transactionId}</code>
              </dd>
              <dt>Sent</dt>
              <dd>{fmtDay(proof.sentOn)}</dd>
              {proof.payerName ? (
                <>
                  <dt>Paid by</dt>
                  <dd>{proof.payerName}</dd>
                </>
              ) : null}
              <dt>File</dt>
              <dd>
                {proof.filePublicId ? (
                  <a href={`/api/admin/payments/proof/${proof.id}`} target="_blank" rel="noopener noreferrer">
                    Open {proof.fileFormat?.toUpperCase() ?? "file"} (private link, 5 minutes)
                  </a>
                ) : proof.fileType ? (
                  <span className="a-hint">Checked but not stored (uploads aren&apos;t configured).</span>
                ) : (
                  <span className="a-hint">No file attached.</span>
                )}
              </dd>
              <dt>Received</dt>
              <dd>{fmtDate(proof.createdAt, true)}</dd>
            </dl>
            {proof.note ? <p style={{ margin: "12px 0 0", whiteSpace: "pre-wrap" }}>{proof.note}</p> : null}
          </div>
          <div className="p-sec">
            <VerifyForm
              submissionId={proof.id}
              amount={formatMinor(proof.amountMinor, inv.currency)}
              amountLabel={formatMoney(proof.amountMinor, inv.currency)}
              currency={inv.currency}
              today={today}
              sentOn={proof.sentOn}
              method={proof.methodLabel}
              client={client.name}
              invoiceNumber={inv.number}
              willPay={inv.paidMinor + proof.amountMinor >= inv.totalMinor}
            />
            <div style={{ marginTop: 10 }}>
              <RejectForm submissionId={proof.id} />
            </div>
          </div>
        </>
      ) : null}

      {!proof && isOpen(inv.status) ? (
        <div className="p-sec">
          {lastRejected ? (
            <p className="a-banner" data-tone="error" style={{ margin: "0 0 12px", fontSize: 14.5 }}>
              Proof rejected ({lastRejected.rejectReason}). Client told why. Still unpaid.
            </p>
          ) : (
            <p className="a-hint" style={{ margin: "0 0 12px" }}>
              No proof yet. Clients upload it on their pay page.
            </p>
          )}
          <p className="p-link">{payUrl(inv.ref)}</p>
          <div className="p-actions" style={{ marginTop: 12 }}>
            <CopyLink url={payUrl(inv.ref)} />
            <ReminderForm id={inv.id} disabled={reminderBlocked} />
            <EmailInvoiceForm id={inv.id} clientEmail={client.email ?? ""} sentBefore={history.some((h) => h.action === "invoice.email")} />
            <RecordPaymentForm invoiceId={inv.id} currency={inv.currency} due={formatMinor(due, inv.currency)} today={today} methods={methodOptions} />
          </div>
          <p className="a-hint" style={{ margin: "12px 0 0" }}>
            {inv.reminderCount
              ? `${inv.reminderCount} reminder${inv.reminderCount > 1 ? "s" : ""} sent${inv.lastReminderAt ? `, last ${fmtDate(inv.lastReminderAt)}` : ""}.`
              : "No reminders yet."}{" "}
            Overdue invoices get up to {REMINDER_LIMIT} automatic reminders, {REMINDER_GAP_DAYS} days apart.
          </p>
        </div>
      ) : null}

      {inv.status === "paid" ? (
        <div className="p-sec">
          <p className="a-banner" data-tone="ok" style={{ margin: 0, fontSize: 14.5 }}>
            Paid. {inv.paidAt ? `Settled ${fmtDate(inv.paidAt)}.` : ""}
          </p>
        </div>
      ) : null}

      {inv.status === "void" ? (
        <div className="p-sec">
          <p style={{ margin: 0 }}>Voided{inv.voidReason ? `: ${inv.voidReason}` : "."}</p>
        </div>
      ) : null}

      {payments.length ? (
        <div className="p-sec">
          <h3>Payments</h3>
          <ul className="p-history">
            {payments.map((p) => (
              <li key={p.id}>
                {formatMoney(p.amountMinor, p.currency)} by {p.methodLabel} · {p.receiptNumber}
                <time dateTime={p.receivedOn}>Arrived {fmtDay(p.receivedOn)}</time>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {isOpen(inv.status) && inv.paidMinor === 0 && !proof ? (
        <div className="p-sec">
          <VoidForm id={inv.id} />
        </div>
      ) : null}

      <div className="p-sec">
        <h3>History</h3>
        {history.length ? (
          <ul className="p-history">
            {history.map((h) => (
              <li key={h.id}>
                {historyLabel(h.action, h.diff, nameOf(h))}
                <time dateTime={h.at.toISOString()}>{fmtDate(h.at, true)}</time>
              </li>
            ))}
          </ul>
        ) : (
          <p className="a-hint" style={{ margin: 0 }}>
            Nothing yet.
          </p>
        )}
      </div>
    </section>
  );
}
