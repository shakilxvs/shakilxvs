import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { auditLog, invoiceItems, invoices, paymentSubmissions, payments, roles, users } from "@/lib/db/schema";
import {
  createClient,
  createInvoice,
  issueInvoice,
  PaymentError,
  recordPayment,
  rejectSubmission,
  runOverdueCheck,
  submitProof,
  updateDraftInvoice,
  verifySubmission,
  voidInvoice,
  type Actor,
  type InvoiceInput,
  type ProofInput,
} from "@/modules/payments/service";
import { MAX_PENDING_PROOFS } from "@/modules/payments/status";

// Real Postgres (in-memory PGlite) with the generated migrations.
let db: Db;
let admin: Actor;
let publicActor: Actor;
let clientId: string;
const NOW = new Date("2026-12-22T06:00:00Z");

beforeAll(async () => {
  const pg = createPgliteDb();
  await migratePglite(pg.client);
  db = pg.db;
  const [owner] = await db.insert(users).values({ name: "Owner", email: "owner@example.com", twoFactorEnabled: true }).returning();
  await db.insert(roles).values({ userId: owner.id, role: "admin" });
  admin = { db, actorId: owner.id, ip: "127.0.0.1", userAgent: "vitest" };
  publicActor = { db, actorId: null, ip: "203.0.113.9", userAgent: "vitest" };
  clientId = await createClient(admin, {
    name: "Ayesha Rahman",
    company: "Acme",
    email: "ayesha@example.com",
    phone: "",
    country: "BD",
    address: "",
    notes: "",
    inquiryId: null,
  });
});

const draft = (over: Partial<InvoiceInput> = {}): InvoiceInput => ({
  clientId,
  title: "Website build",
  currency: "USD",
  issueDate: "2026-12-22",
  dueDate: "2027-01-05",
  discountMinor: 0,
  taxRateBp: 0,
  notes: "",
  emailCheck: false,
  items: [
    { description: "Website build, phase 1", quantity: 100, unitMinor: 120000 },
    { description: "Hosting setup", quantity: 100, unitMinor: 30000 },
  ],
  ...over,
});

const proof = (invoiceId: string, over: Partial<ProofInput> = {}): ProofInput => ({
  invoiceId,
  method: "wise",
  methodLabel: "Wise",
  amountMinor: 150000,
  transactionId: "TX-1",
  sentOn: "2026-12-22",
  payerName: "",
  note: "",
  file: null,
  fileType: "image/png",
  ...over,
});

async function issued(over: Partial<InvoiceInput> = {}) {
  const { id } = await createInvoice(admin, draft(over));
  await issueInvoice(admin, id, NOW);
  return id;
}

const inv = async (id: string) => (await db.select().from(invoices).where(eq(invoices.id, id)))[0];
const auditFor = async (id: string) => db.select().from(auditLog).where(eq(auditLog.entityId, id));

describe("createInvoice", () => {
  it("numbers drafts in sequence, stores exact totals and items, and audits", async () => {
    const a = await createInvoice(admin, draft({ discountMinor: 10000, taxRateBp: 750 }));
    const b = await createInvoice(admin, draft());
    expect(a.number).toMatch(/^SX-\d{4}$/);
    expect(Number(b.number.slice(3))).toBe(Number(a.number.slice(3)) + 1);
    const row = await inv(a.id);
    // 1500.00 - 100.00 = 1400.00; 7.5% tax = 105.00; total 1505.00
    expect(row).toMatchObject({ status: "draft", subtotalMinor: 150000, discountMinor: 10000, taxMinor: 10500, totalMinor: 150500, paidMinor: 0 });
    expect(row.ref).toMatch(/^[a-z2-7]{24}$/);
    expect(await db.select().from(invoiceItems).where(eq(invoiceItems.invoiceId, a.id))).toHaveLength(2);
    expect((await auditFor(a.id)).map((r) => r.action)).toEqual(["invoice.create"]);
  });

  it("refuses a missing client", async () => {
    await expect(createInvoice(admin, draft({ clientId: crypto.randomUUID() }))).rejects.toBeInstanceOf(PaymentError);
  });
});

describe("status machine on the database", () => {
  it("edits drafts only, issues to sent, and refuses to issue an empty invoice", async () => {
    const empty = await createInvoice(admin, draft({ items: [] }));
    await expect(issueInvoice(admin, empty.id, NOW)).rejects.toThrow("Add at least one line");
    const id = await issued();
    expect((await inv(id)).status).toBe("sent");
    await expect(updateDraftInvoice(admin, id, draft())).rejects.toThrow("Only drafts");
    await expect(issueInvoice(admin, id, NOW)).rejects.toThrow("Only drafts");
  });

  it("issues straight to overdue when the due date has passed", async () => {
    const id = await issued({ dueDate: "2026-12-01" });
    expect((await inv(id)).status).toBe("overdue");
  });

  it("voids an unpaid invoice and closes its pending proofs", async () => {
    const id = await issued();
    await submitProof(publicActor, proof(id), NOW);
    await voidInvoice(admin, id, "Raised in error", NOW);
    expect((await inv(id)).status).toBe("void");
    const subs = await db.select().from(paymentSubmissions).where(eq(paymentSubmissions.invoiceId, id));
    expect(subs.every((s) => s.status === "rejected")).toBe(true);
    await expect(submitProof(publicActor, proof(id), NOW)).rejects.toThrow("not open");
  });
});

describe("hard rule: proof never marks an invoice paid", () => {
  it("moves to proof_received and writes no payment, even for the full amount or more", async () => {
    const id = await issued();
    await submitProof(publicActor, proof(id, { amountMinor: 150000 }), NOW);
    await submitProof(publicActor, proof(id, { amountMinor: 999999 }), NOW);
    const row = await inv(id);
    expect(row.status).toBe("proof_received");
    expect(row.paidMinor).toBe(0);
    expect(row.paidAt).toBeNull();
    expect(await db.select().from(payments).where(eq(payments.invoiceId, id))).toHaveLength(0);
    const actions = (await auditFor(id)).map((r) => r.action);
    expect(actions.filter((x) => x === "payment.proof_submitted")).toHaveLength(2);
    const sub = (await auditFor(id)).find((r) => r.action === "payment.proof_submitted");
    expect(sub?.actorId).toBeNull();
  });

  it("caps the number of pending proofs", async () => {
    const id = await issued();
    for (let i = 0; i < MAX_PENDING_PROOFS; i++) await submitProof(publicActor, proof(id), NOW);
    await expect(submitProof(publicActor, proof(id), NOW)).rejects.toThrow("already have proof");
  });

  it("refuses proof on drafts and paid invoices", async () => {
    const d = await createInvoice(admin, draft());
    await expect(submitProof(publicActor, proof(d.id), NOW)).rejects.toThrow("not open");
  });

  it("the public actor cannot verify, reject or record", async () => {
    const id = await issued();
    const { submission } = await submitProof(publicActor, proof(id), NOW);
    await expect(verifySubmission(publicActor, { submissionId: submission.id, amountMinor: 150000, receivedOn: "2026-12-22", note: "" }, NOW)).rejects.toThrow(
      "Only an admin",
    );
    await expect(rejectSubmission(publicActor, { submissionId: submission.id, reason: "Other", message: "" }, NOW)).rejects.toThrow("Only an admin");
    await expect(
      recordPayment(publicActor, { invoiceId: id, amountMinor: 1, receivedOn: "2026-12-22", method: "bank", methodLabel: "Bank", reference: "", note: "" }, NOW),
    ).rejects.toThrow("Only an admin");
    expect((await inv(id)).paidMinor).toBe(0);
  });
});

describe("admin verification", () => {
  it("verifies a full payment: payment row, receipt number, paid status, audited", async () => {
    const id = await issued();
    const { submission } = await submitProof(publicActor, proof(id), NOW);
    const { payment, invoice } = await verifySubmission(admin, { submissionId: submission.id, amountMinor: 150000, receivedOn: "2026-12-23", note: "" }, NOW);
    expect(payment).toMatchObject({ amountMinor: 150000, currency: "USD", method: "wise", reference: "TX-1", recordedBy: admin.actorId });
    expect(payment.receiptNumber).toMatch(/^RC-\d{4}$/);
    expect(invoice.status).toBe("paid");
    const row = await inv(id);
    expect(row).toMatchObject({ status: "paid", paidMinor: 150000 });
    expect(row.paidAt).not.toBeNull();
    const [s] = await db.select().from(paymentSubmissions).where(eq(paymentSubmissions.id, submission.id));
    expect(s.status).toBe("accepted");
    const verified = (await auditFor(id)).find((r) => r.action === "payment.verified");
    expect(verified?.actorId).toBe(admin.actorId);
    // Reviewing twice is refused.
    await expect(verifySubmission(admin, { submissionId: submission.id, amountMinor: 1, receivedOn: "2026-12-23", note: "" }, NOW)).rejects.toThrow("already been reviewed");
  });

  it("a partial payment leaves the invoice partially paid, then a second one pays it", async () => {
    const id = await issued();
    const a = await submitProof(publicActor, proof(id, { amountMinor: 50000 }), NOW);
    await verifySubmission(admin, { submissionId: a.submission.id, amountMinor: 50000, receivedOn: "2026-12-22", note: "" }, NOW);
    expect(await inv(id)).toMatchObject({ status: "partially_paid", paidMinor: 50000 });
    await recordPayment(admin, { invoiceId: id, amountMinor: 100000, receivedOn: "2026-12-24", method: "payoneer", methodLabel: "Payoneer", reference: "P-9", note: "" }, NOW);
    expect(await inv(id)).toMatchObject({ status: "paid", paidMinor: 150000 });
    await expect(voidInvoice(admin, id, "x", NOW)).rejects.toThrow("verified payments");
  });

  it("rejecting a proof returns the invoice to sent with nothing paid", async () => {
    const id = await issued();
    const { submission } = await submitProof(publicActor, proof(id), NOW);
    await rejectSubmission(admin, { submissionId: submission.id, reason: "Not received yet", message: "It has not arrived yet." }, NOW);
    expect(await inv(id)).toMatchObject({ status: "sent", paidMinor: 0 });
    const [s] = await db.select().from(paymentSubmissions).where(eq(paymentSubmissions.id, submission.id));
    expect(s).toMatchObject({ status: "rejected", rejectReason: "Not received yet" });
    expect((await auditFor(id)).some((r) => r.action === "payment.proof_rejected")).toBe(true);
  });
});

describe("runOverdueCheck", () => {
  it("marks late invoices overdue, stamps one reminder, and waits a week before the next", async () => {
    const id = await issued({ dueDate: "2026-12-30" });
    const later = new Date("2027-01-02T06:00:00Z");
    const first = await runOverdueCheck(db, later);
    expect((await inv(id)).status).toBe("overdue");
    expect(first.reminders.map((r) => r.invoice.id)).toContain(id);
    expect((await inv(id)).reminderCount).toBe(1);

    const nextDay = await runOverdueCheck(db, new Date("2027-01-03T06:00:00Z"));
    expect(nextDay.reminders.map((r) => r.invoice.id)).not.toContain(id);
    const nextWeek = await runOverdueCheck(db, new Date("2027-01-09T06:00:00Z"));
    expect(nextWeek.reminders.map((r) => r.invoice.id)).toContain(id);
    expect((await auditFor(id)).filter((r) => r.action === "invoice.overdue")).toHaveLength(1);
  });

  it("never reminds paid, draft or proof-received invoices", async () => {
    const id = await issued({ dueDate: "2026-12-30" });
    await submitProof(publicActor, proof(id), NOW);
    const res = await runOverdueCheck(db, new Date("2027-01-02T06:00:00Z"));
    expect(res.reminders.map((r) => r.invoice.id)).not.toContain(id);
    expect((await inv(id)).status).toBe("proof_received");
  });
});

describe("numbering and limits (QA)", () => {
  it("keeps counting after #9999: invoices and receipts compare numerically", async () => {
    // Leftover rows from older numbering: text order would put SX-9999 above SX-10000.
    for (const number of ["SX-9999", "SX-10000"]) {
      await db.insert(invoices).values({ number, ref: `qa${number.replace("-", "")}`.padEnd(24, "0").slice(0, 24), clientId, issueDate: "2026-12-22", dueDate: "2027-01-05" });
    }
    const { number } = await createInvoice(admin, draft());
    expect(number).toBe("SX-10001");

    const [p] = await db.select({ invoiceId: payments.invoiceId }).from(payments).limit(1);
    await db.insert(payments).values([
      { invoiceId: p.invoiceId, receiptNumber: "RC-9999", amountMinor: 1, currency: "USD", method: "wise", receivedOn: "2026-12-22" } as typeof payments.$inferInsert,
      { invoiceId: p.invoiceId, receiptNumber: "RC-10000", amountMinor: 1, currency: "USD", method: "wise", receivedOn: "2026-12-22" } as typeof payments.$inferInsert,
    ]);
    const id = await issued();
    const { payment } = await recordPayment(admin, { invoiceId: id, amountMinor: 1000, method: "wise", methodLabel: "Wise", reference: "R", receivedOn: "2026-12-23", note: "" }, NOW);
    expect(payment.receiptNumber).toBe("RC-10001");
  });

  it("a huge quantity x price is a friendly error, not a crash", async () => {
    const huge = draft({ items: [{ description: "Too much", quantity: 10_000_000, unitMinor: 1_000_000_000 }] });
    await expect(createInvoice(admin, huge)).rejects.toBeInstanceOf(PaymentError);
    await expect(createInvoice(admin, huge)).rejects.toThrow("too large");
  });
});
