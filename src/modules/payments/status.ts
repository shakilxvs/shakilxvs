/**
 * Invoice status machine. Pure, so every rule is unit tested.
 *
 *   draft ──issue──▶ sent ──(due date passes)──▶ overdue
 *                     │  ▲                          │
 *          client proof │  │ admin rejects proof     │
 *                     ▼  │                          ▼
 *               proof_received ◀───────── client proof
 *                     │
 *            admin verifies a payment
 *                     ▼
 *          partially_paid ──(more verified)──▶ paid
 *
 *   draft / sent / overdue (nothing paid yet) ──void──▶ void
 *
 * The one hard rule: only an admin-verified payment changes the paid amount, and only the
 * paid amount can make an invoice `paid`. A client's proof can at most move it to
 * `proof_received`.
 */

export const INVOICE_STATUSES = ["draft", "sent", "proof_received", "partially_paid", "overdue", "paid", "void"] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const SUBMISSION_STATUSES = ["pending", "accepted", "rejected"] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

export const STATUS_LABELS: Record<InvoiceStatus, string> = {
  draft: "Draft",
  sent: "Sent",
  proof_received: "Proof received",
  partially_paid: "Partially paid",
  overdue: "Overdue",
  paid: "Paid",
  void: "Void",
};

/** Statuses where money is still owed and the pay page takes proof. */
export const OPEN_STATUSES: readonly InvoiceStatus[] = ["sent", "proof_received", "partially_paid", "overdue"];

export const isOpen = (s: InvoiceStatus) => OPEN_STATUSES.includes(s);

/** At most this many unreviewed proofs per invoice, so the queue can't be flooded. */
export const MAX_PENDING_PROOFS = 3;

export type StatusInput = {
  status: InvoiceStatus;
  totalMinor: number;
  /** Sum of admin-verified payments only. */
  paidMinor: number;
  pendingProofs: number;
  /** yyyy-mm-dd. */
  dueDate: string;
  /** yyyy-mm-dd, in the studio's time zone. */
  today: string;
};

/**
 * The status an issued invoice should have right now. Draft and void are set only by explicit
 * admin actions and never change here. Precedence: paid, then a proof waiting for review,
 * then overdue, then partially paid, then sent.
 */
export function deriveStatus(i: StatusInput): InvoiceStatus {
  if (i.status === "draft" || i.status === "void") return i.status;
  if (i.totalMinor > 0 && i.paidMinor >= i.totalMinor) return "paid";
  if (i.pendingProofs > 0) return "proof_received";
  if (i.dueDate < i.today) return "overdue";
  if (i.paidMinor > 0) return "partially_paid";
  return "sent";
}

export type InvoiceAction = "edit" | "issue" | "void" | "submitProof" | "recordPayment" | "remind";

/** Why an action is not allowed, or null when it is. */
export function blockedReason(action: InvoiceAction, s: { status: InvoiceStatus; paidMinor: number; pendingProofs?: number; totalMinor?: number }): string | null {
  switch (action) {
    case "edit":
    case "issue":
      return s.status === "draft" ? (action === "issue" && (s.totalMinor ?? 0) <= 0 ? "Add at least one line with a price." : null) : "Only drafts can be edited or issued.";
    case "void":
      if (s.status === "void") return "This invoice is already void.";
      if (s.status === "paid" || s.paidMinor > 0) return "It has verified payments, so it can't be voided.";
      return null;
    case "submitProof":
      if (!isOpen(s.status)) return s.status === "paid" ? "This invoice is already paid." : "This invoice is not open for payment.";
      if ((s.pendingProofs ?? 0) >= MAX_PENDING_PROOFS) return "We already have proof waiting for review. We'll be in touch soon.";
      return null;
    case "recordPayment":
      return isOpen(s.status) ? null : "Payments can only be recorded on an open invoice.";
    case "remind":
      return isOpen(s.status) ? null : "Reminders go only to open invoices.";
  }
}

export const REJECT_REASONS = ["Not received yet", "Amount differs", "Proof unreadable", "Other"] as const;

/** Prefilled client message per reason (the admin can edit it). */
export const REJECT_MESSAGES: Record<(typeof REJECT_REASONS)[number], string> = {
  "Not received yet": "This payment has not arrived yet. Please send new proof once it shows as completed.",
  "Amount differs": "The amount does not match the invoice. Please check and send updated proof.",
  "Proof unreadable": "We could not read the file. Please upload a clearer copy.",
  Other: "",
};

/** Studio dates are Asia/Dhaka (UTC+6, no DST). */
export function dhakaToday(now = new Date()): string {
  return new Date(now.getTime() + 6 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
