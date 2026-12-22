import { count, eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { auditLog, clients, invoices, paymentSubmissions, payments, roles, users } from "@/lib/db/schema";

// Real requireRole, real Postgres (PGlite), real route handler. Only the session, Next's
// request APIs, the abuse guard and email sending are stubbed.
const state = vi.hoisted(() => {
  process.env.ADMIN_EMAILS = "owner@example.com";
  return {
    session: null as null | { user: { id: string; email: string; twoFactorEnabled: boolean }; session: { createdAt: Date } },
    guard: { ok: true } as { ok: true; bot?: boolean } | { ok: false; message: string },
    after: [] as (() => unknown)[],
    sent: [] as { template: string; to: string }[],
  };
});

class RedirectError extends Error {
  constructor(public url: string) {
    super(`REDIRECT ${url}`);
  }
}
class NotFoundError extends Error {}

vi.mock("next/headers", () => ({ headers: async () => new Headers({ "user-agent": "vitest" }), cookies: async () => ({ get: () => undefined, set: () => {} }) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new RedirectError(url);
  },
  notFound: () => {
    throw new NotFoundError("NOT_FOUND");
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {}, revalidateTag: () => {}, updateTag: () => {}, unstable_cache: (fn: () => unknown) => fn }));
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: (fn: () => unknown) => void state.after.push(fn) }));
vi.mock("@/lib/auth", () => ({ getAuth: () => ({ api: { getSession: async () => state.session } }) }));
vi.mock("@/modules/forms/guard", () => ({ guardSubmission: async () => state.guard }));
vi.mock("@/modules/email", () => ({ sendEmail: async (i: { template: string; to: string }) => void state.sent.push(i) }));

const { setDb } = await import("@/lib/db");
const { env } = await import("@/env");
const actions = await import("@/modules/payments/admin-actions");
const { POST } = await import("@/app/api/pay/[ref]/proof/route");
const { accessCookieName, accessToken } = await import("@/modules/payments/access");

let db: Db;
let ownerId: string;
let strangerId: string;

const IDLE = { status: "idle" } as const;
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82]);

function form(fields: Record<string, string | File>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}
function signIn(id: string, email: string, twoFactorEnabled = true) {
  state.session = { user: { id, email, twoFactorEnabled }, session: { createdAt: new Date() } };
}
async function flushAfter() {
  const jobs = state.after.splice(0);
  for (const j of jobs) await j();
}
const countOf = async (t: typeof payments | typeof paymentSubmissions | typeof invoices | typeof clients) => Number((await db.select({ n: count() }).from(t))[0]?.n ?? 0);

beforeAll(async () => {
  const pg = createPgliteDb();
  await migratePglite(pg.client);
  db = pg.db;
  setDb(db);
  const [owner] = await db.insert(users).values({ name: "Owner", email: "owner@example.com", twoFactorEnabled: true }).returning();
  const [stranger] = await db.insert(users).values({ name: "Client", email: "client@example.com", twoFactorEnabled: true }).returning();
  ownerId = owner.id;
  strangerId = stranger.id;
  await db.insert(roles).values([
    { userId: ownerId, role: "admin" },
    { userId: strangerId, role: "client" },
  ]);
});

beforeEach(() => {
  state.session = null;
  state.guard = { ok: true };
  state.after = [];
  state.sent = [];
});

/** Admin creates a client and issues an invoice through the real actions. */
async function issuedInvoice(opts: { emailCheck?: boolean; unit?: string } = {}) {
  signIn(ownerId, "owner@example.com");
  const c = await actions.saveClient(IDLE, form({ name: "Ayesha Rahman", company: "Acme", email: "Ayesha@Example.com" }));
  expect(c).toMatchObject({ status: "ok" });
  const clientId = (c as { id: string }).id;
  const fields: Record<string, string> = {
    intent: "issue",
    clientId,
    title: "Website build",
    currency: "USD",
    issueDate: "2026-12-20",
    dueDate: "2027-12-31",
    items: JSON.stringify([{ description: "Build", quantity: "1", unit: opts.unit ?? "1,500" }]),
  };
  if (opts.emailCheck) fields.emailCheck = "on";
  const r = await actions.saveInvoice(IDLE, form(fields));
  expect(r).toMatchObject({ status: "ok" });
  await flushAfter();
  const [inv] = await db.select().from(invoices).where(eq(invoices.id, (r as { id: string }).id));
  state.session = null;
  return inv!;
}

const proofFields = (over: Record<string, string | File> = {}) => ({
  method: "bank",
  amount: "1,500.00",
  sentOn: "2026-12-21",
  transactionId: "TRX-99812",
  file: new File([PNG], "receipt.png", { type: "image/png" }),
  ...over,
});
const postProof = (ref: string, fd: FormData, cookie?: string) =>
  POST(new NextRequest(`https://x/api/pay/${ref}/proof`, { method: "POST", body: fd, headers: cookie ? { cookie } : {} }), { params: Promise.resolve({ ref }) });

describe("payments admin: authorization", () => {
  const attempts = () => [
    () => actions.saveClient(IDLE, form({ name: "X", email: "x@example.com" })),
    () => actions.verifyProof(IDLE, form({ submissionId: crypto.randomUUID(), amount: "1", receivedOn: "2026-12-22", checkMoney: "on", checkAmount: "on", checkRef: "on" })),
    () => actions.recordPaymentAction(IDLE, form({ invoiceId: crypto.randomUUID(), amount: "1", receivedOn: "2026-12-22", method: "bank" })),
    () => actions.savePaymentMethods(IDLE, form({ methods: "[]" })),
  ];

  it("sends signed-out visitors to sign-in and writes nothing", async () => {
    const before = await countOf(clients);
    for (const a of attempts()) await expect(a()).rejects.toBeInstanceOf(RedirectError);
    expect(await countOf(clients)).toBe(before);
    expect(await countOf(payments)).toBe(0);
  });

  it("gives signed-in non-admins a 404 and writes nothing", async () => {
    signIn(strangerId, "client@example.com");
    for (const a of attempts()) await expect(a()).rejects.toBeInstanceOf(NotFoundError);
    expect(await countOf(payments)).toBe(0);
  });

  it("refuses an admin without the allow-listed email or TOTP", async () => {
    signIn(ownerId, "owner@example.com", false);
    await expect(actions.saveClient(IDLE, form({ name: "X", email: "x@example.com" }))).rejects.toBeInstanceOf(RedirectError);
  });

  it("the proof file route is admin-only", async () => {
    const { GET } = await import("@/app/api/admin/payments/proof/[id]/route");
    const call = () => GET(new Request("https://x"), { params: Promise.resolve({ id: crypto.randomUUID() }) });
    await expect(call()).rejects.toBeInstanceOf(RedirectError);
    signIn(strangerId, "client@example.com");
    await expect(call()).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("pay page proof endpoint", () => {
  it("records a claim only: proof_received, no payment, nothing paid", async () => {
    const inv = await issuedInvoice();
    expect(inv.status).toBe("sent");
    const res = await postProof(inv.ref, form(proofFields({ amount: "999,999" })));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, status: "proof_received" });
    const [after] = await db.select().from(invoices).where(eq(invoices.id, inv.id));
    expect(after).toMatchObject({ status: "proof_received", paidMinor: 0, paidAt: null });
    expect(await db.select().from(payments).where(eq(payments.invoiceId, inv.id))).toHaveLength(0);
    const [sub] = await db.select().from(paymentSubmissions).where(eq(paymentSubmissions.invoiceId, inv.id));
    expect(sub).toMatchObject({ status: "pending", method: "bank", transactionId: "TRX-99812", fileType: "image/png", filePublicId: null });
    const [log] = await db.select().from(auditLog).where(eq(auditLog.action, "payment.proof_submitted"));
    expect(log).toMatchObject({ actorId: null, entity: "invoice" });
    state.sent = [];
    await flushAfter();
    expect(state.sent.map((m) => m.template).sort()).toEqual(["payment-proof-alert", "payment-proof-received"]);
  });

  it("checks the file by its bytes, not its name", async () => {
    const inv = await issuedInvoice();
    const fake = new File([new TextEncoder().encode("<html>not an image</html>")], "receipt.png", { type: "image/png" });
    const res = await postProof(inv.ref, form(proofFields({ file: fake })));
    expect(res.status).toBe(200); // field errors are an inline answer, not a failed request
    expect(await res.json()).toMatchObject({ ok: false, fieldErrors: { file: expect.stringMatching(/PNG, JPG, WebP or PDF/) } });
    expect(await db.select().from(paymentSubmissions).where(eq(paymentSubmissions.invoiceId, inv.id))).toHaveLength(0);
  });

  it("validates the method, amount and date", async () => {
    const inv = await issuedInvoice();
    const res = await postProof(inv.ref, form(proofFields({ method: "bkash", amount: "abc", sentOn: "2099-01-01", transactionId: "" })));
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(Object.keys(body.fieldErrors).sort()).toEqual(["transactionId"]);
    const res2 = await postProof(inv.ref, form(proofFields({ method: "bkash", amount: "abc", sentOn: "2099-01-01" })));
    expect((await res2.json()).fieldErrors).toMatchObject({ method: expect.any(String), amount: expect.any(String), sentOn: expect.any(String) });
  });

  it("404s unknown or malformed refs and refuses when the guard fails", async () => {
    expect((await postProof("a".repeat(24), form(proofFields()))).status).toBe(404);
    expect((await postProof("../../etc", form(proofFields()))).status).toBe(404);
    const inv = await issuedInvoice();
    state.guard = { ok: false, message: "Too many attempts." };
    const res = await postProof(inv.ref, form(proofFields()));
    expect(res.status).toBe(429);
    expect(await db.select().from(paymentSubmissions).where(eq(paymentSubmissions.invoiceId, inv.id))).toHaveLength(0);
  });

  it("needs the email cookie when the invoice asks for the email check", async () => {
    const inv = await issuedInvoice({ emailCheck: true });
    expect((await postProof(inv.ref, form(proofFields()))).status).toBe(403);
    const wrong = `${accessCookieName(inv.ref)}=${accessToken(env().authSecret, "b".repeat(24))}`;
    expect((await postProof(inv.ref, form(proofFields()), wrong)).status).toBe(403);
    const right = `${accessCookieName(inv.ref)}=${accessToken(env().authSecret, inv.ref)}`;
    expect((await postProof(inv.ref, form(proofFields()), right)).status).toBe(200);
  });

  it("full flow: issue, proof, admin verifies with the three checks, paid with a receipt", async () => {
    const inv = await issuedInvoice();
    await postProof(inv.ref, form(proofFields()));
    const [sub] = await db.select().from(paymentSubmissions).where(eq(paymentSubmissions.invoiceId, inv.id));
    signIn(ownerId, "owner@example.com");
    const missing = await actions.verifyProof(IDLE, form({ submissionId: sub!.id, amount: "1,500", receivedOn: "2026-12-22", checkMoney: "on", checkAmount: "on" }));
    expect(missing).toMatchObject({ status: "error", fieldErrors: { checkRef: "Tick all three checks first." } });
    const done = await actions.verifyProof(IDLE, form({ submissionId: sub!.id, amount: "1,500", receivedOn: "2026-12-22", checkMoney: "on", checkAmount: "on", checkRef: "on" }));
    expect(done).toMatchObject({ status: "ok" });
    const [paid] = await db.select().from(invoices).where(eq(invoices.id, inv.id));
    expect(paid).toMatchObject({ status: "paid", paidMinor: 150000 });
    const [p] = await db.select().from(payments).where(eq(payments.invoiceId, inv.id));
    expect(p).toMatchObject({ amountMinor: 150000, recordedBy: ownerId, submissionId: sub!.id });
    expect(p!.receiptNumber).toMatch(/^RC-\d{4}$/);
    await flushAfter();
    expect(state.sent.some((m) => m.template === "payment-receipt" && m.to === "ayesha@example.com")).toBe(true);
    // A paid invoice takes no more proofs.
    expect((await postProof(inv.ref, form(proofFields()))).status).toBe(409);
  });
});
