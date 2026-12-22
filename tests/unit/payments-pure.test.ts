import { describe, expect, it } from "vitest";
import { DEFAULT_PAYMENT_METHODS, fillMethodText, hasPlaceholders, methodsFor, paymentMethodsSchema } from "@/modules/payments/methods";
import {
  amountDue,
  computeTotals,
  formatMoney,
  formatQuantity,
  lineTotal,
  MAX_MINOR,
  parseAmount,
  parsePercent,
  parseQuantity,
  roundDiv,
} from "@/modules/payments/money";
import { base32, invoiceNumber, isInvoiceRef, newInvoiceRef, numberSeq, receiptNumber, REF_LENGTH } from "@/modules/payments/ref";
import { dhakaDay } from "@/lib/format";
import { blockedReason, deriveStatus, INVOICE_STATUSES, MAX_PENDING_PROOFS, type StatusInput } from "@/modules/payments/status";
import { ACCESS_TTL_SEC, accessToken, hasAccess, sameEmail } from "@/modules/payments/access";
import { checkProofFile, MAX_PROOF_BYTES, proofDownloadUrl, sniffProof } from "@/modules/payments/proof-file";
import { sentOnProblem } from "@/modules/payments/public-schema";

describe("money", () => {
  it("parses amounts exactly, with thousands separators, per currency", () => {
    expect(parseAmount("1,200.50", "USD")).toBe(120050);
    expect(parseAmount("45000", "BDT")).toBe(4500000);
    expect(parseAmount("0.1")).toBe(10);
    expect(parseAmount(" 12.3 ")).toBe(1230);
    // 0.1 + 0.2 style float errors can't happen: everything is integer minor units.
    expect(parseAmount("0.29")! + parseAmount("0.01")!).toBe(30);
  });

  it("rejects negatives, too many decimals, junk and huge values", () => {
    for (const bad of ["-5", "1.234", "abc", "", "1e5", "12,34.00", "1..2"]) expect(parseAmount(bad)).toBeNull();
    expect(parseAmount(String(MAX_MINOR))).toBeNull();
  });

  it("rounds half away from zero", () => {
    expect(roundDiv(5, 10)).toBe(1);
    expect(roundDiv(4, 10)).toBe(0);
    expect(roundDiv(-5, 10)).toBe(-1);
    expect(() => roundDiv(1, 0)).toThrow();
  });

  it("multiplies fractional quantities without float drift", () => {
    expect(lineTotal({ quantity: parseQuantity("1.5")!, unitMinor: 3333 })).toBe(5000); // 49.995 -> 50.00
    expect(lineTotal({ quantity: parseQuantity("3")!, unitMinor: 1999 })).toBe(5997);
    expect(lineTotal({ quantity: parseQuantity("0.33")!, unitMinor: 100 })).toBe(33);
  });

  it("computes subtotal, clamped discount, tax after discount and total", () => {
    const lines = [
      { quantity: 100, unitMinor: 120000 },
      { quantity: 100, unitMinor: 30000 },
    ];
    expect(computeTotals(lines, 10000, 750)).toEqual({ subtotalMinor: 150000, discountMinor: 10000, taxMinor: 10500, totalMinor: 150500 });
    expect(computeTotals(lines, 999999, 750)).toMatchObject({ discountMinor: 150000, taxMinor: 0, totalMinor: 0 });
    expect(computeTotals([], 0, 0).totalMinor).toBe(0);
    // 15% VAT on BDT 33,333.33 rounds once: 4,999.9995 -> 5,000.00
    expect(computeTotals([{ quantity: 100, unitMinor: 3333333 }], 0, 1500).taxMinor).toBe(500000);
  });

  it("formats with the currency code and two decimals", () => {
    expect(formatMoney(150000, "USD")).toBe("USD 1,500.00");
    expect(formatMoney(4500000, "BDT")).toBe("BDT 45,000.00");
    expect(formatMoney(5, "USD")).toBe("USD 0.05");
    expect(formatQuantity(150)).toBe("1.5");
    expect(formatQuantity(100)).toBe("1");
    expect(formatQuantity(133)).toBe("1.33");
  });

  it("parses quantities and percentages", () => {
    expect(parseQuantity("0")).toBeNull();
    expect(parseQuantity("2.555")).toBeNull();
    expect(parsePercent("7.5")).toBe(750);
    expect(parsePercent("")).toBe(0);
    expect(parsePercent("101")).toBeNull();
  });

  it("never reports a negative amount due", () => {
    expect(amountDue(1000, 400)).toBe(600);
    expect(amountDue(1000, 1200)).toBe(0);
  });
});

describe("status machine", () => {
  const base: StatusInput = { status: "sent", totalMinor: 150000, paidMinor: 0, pendingProofs: 0, dueDate: "2027-01-05", today: "2026-12-22" };

  it("keeps draft and void as they are", () => {
    expect(deriveStatus({ ...base, status: "draft", paidMinor: 150000 })).toBe("draft");
    expect(deriveStatus({ ...base, status: "void", pendingProofs: 2 })).toBe("void");
  });

  it("pending proofs give proof_received, never paid", () => {
    for (const status of ["sent", "overdue", "partially_paid", "proof_received"] as const) {
      expect(deriveStatus({ ...base, status, pendingProofs: 1 })).toBe("proof_received");
    }
    expect(deriveStatus({ ...base, pendingProofs: 1, paidMinor: 0 })).not.toBe("paid");
  });

  it("only the verified paid amount makes an invoice paid", () => {
    expect(deriveStatus({ ...base, paidMinor: 150000 })).toBe("paid");
    expect(deriveStatus({ ...base, paidMinor: 150000, pendingProofs: 1 })).toBe("paid");
    expect(deriveStatus({ ...base, paidMinor: 149999 })).toBe("partially_paid");
  });

  it("goes overdue after the due date, and back when a proof arrives", () => {
    expect(deriveStatus({ ...base, today: "2027-01-05" })).toBe("sent");
    expect(deriveStatus({ ...base, today: "2027-01-06" })).toBe("overdue");
    expect(deriveStatus({ ...base, today: "2027-01-06", paidMinor: 100 })).toBe("overdue");
    expect(deriveStatus({ ...base, today: "2027-01-06", pendingProofs: 1 })).toBe("proof_received");
  });

  it("allows actions only from the right states", () => {
    expect(blockedReason("edit", { status: "draft", paidMinor: 0 })).toBeNull();
    expect(blockedReason("issue", { status: "draft", paidMinor: 0, totalMinor: 0 })).toMatch(/at least one line/);
    for (const s of INVOICE_STATUSES.filter((x) => x !== "draft")) expect(blockedReason("edit", { status: s, paidMinor: 0 })).not.toBeNull();
    expect(blockedReason("void", { status: "sent", paidMinor: 0 })).toBeNull();
    expect(blockedReason("void", { status: "partially_paid", paidMinor: 10 })).not.toBeNull();
    expect(blockedReason("void", { status: "paid", paidMinor: 10 })).not.toBeNull();
    expect(blockedReason("submitProof", { status: "draft", paidMinor: 0 })).not.toBeNull();
    expect(blockedReason("submitProof", { status: "paid", paidMinor: 1 })).toMatch(/already paid/);
    expect(blockedReason("submitProof", { status: "sent", paidMinor: 0, pendingProofs: MAX_PENDING_PROOFS })).not.toBeNull();
    expect(blockedReason("submitProof", { status: "overdue", paidMinor: 0, pendingProofs: 0 })).toBeNull();
    expect(blockedReason("recordPayment", { status: "void", paidMinor: 0 })).not.toBeNull();
  });

  it("uses the Dhaka date", () => {
    expect(dhakaDay(new Date("2026-12-22T19:00:00Z"))).toBe("2026-12-23");
    expect(dhakaDay(new Date("2026-12-22T17:59:00Z"))).toBe("2026-12-22");
  });
});

describe("references", () => {
  it("are 24 lowercase base32 characters (120 bits) and unique", () => {
    const refs = new Set(Array.from({ length: 5000 }, () => newInvoiceRef()));
    expect(refs.size).toBe(5000);
    for (const r of refs) expect(isInvoiceRef(r)).toBe(true);
    expect(REF_LENGTH * 5).toBe(120);
  });

  it("encode base32 correctly and use every byte of randomness", () => {
    expect(base32(new Uint8Array([0xff, 0xff, 0xff, 0xff, 0xff]))).toBe("77777777");
    expect(base32(new Uint8Array(5))).toBe("aaaaaaaa");
    const a = newInvoiceRef(() => new Uint8Array(15));
    const b = newInvoiceRef(() => Uint8Array.from({ length: 15 }, (_, i) => (i === 14 ? 1 : 0)));
    expect(a).not.toBe(b);
  });

  it("rejects invoice numbers and other shapes before any lookup", () => {
    for (const bad of ["SX-0001", "", "A".repeat(24), "abc", `${"a".repeat(23)}1`, "a".repeat(25)]) expect(isInvoiceRef(bad)).toBe(false);
  });

  it("numbers invoices and receipts", () => {
    expect(invoiceNumber(42)).toBe("SX-0042");
    expect(receiptNumber(7)).toBe("RC-0007");
    expect(numberSeq("SX-0042")).toBe(42);
    expect(numberSeq(null)).toBe(0);
    expect(numberSeq("nope")).toBe(0);
  });
});

describe("payment methods", () => {
  it("defaults validate and are labelled placeholders", () => {
    expect(paymentMethodsSchema.safeParse(DEFAULT_PAYMENT_METHODS).success).toBe(true);
    expect(DEFAULT_PAYMENT_METHODS.every(hasPlaceholders)).toBe(true);
  });

  it("filters by currency and enabled", () => {
    expect(methodsFor(DEFAULT_PAYMENT_METHODS, "BDT").map((m) => m.key)).toEqual(["bank", "bkash", "nagad"]);
    const off = DEFAULT_PAYMENT_METHODS.map((m) => ({ ...m, enabled: m.key !== "wise" }));
    expect(methodsFor(off, "USD").map((m) => m.key)).toEqual(["bank", "payoneer"]);
  });

  it("fills the reference and amount", () => {
    expect(fillMethodText("Add {ref} for {amount} in {currency}", { ref: "SX-0001", amount: "USD 5.00", currency: "USD" })).toBe("Add SX-0001 for USD 5.00 in USD");
  });

  it("refuses duplicate keys and bad keys", () => {
    const dup = [DEFAULT_PAYMENT_METHODS[0], DEFAULT_PAYMENT_METHODS[0]];
    expect(paymentMethodsSchema.safeParse(dup).success).toBe(false);
    expect(paymentMethodsSchema.safeParse([{ ...DEFAULT_PAYMENT_METHODS[0], key: "Bad Key" }]).success).toBe(false);
  });
});

describe("pay page email check token", () => {
  const secret = "x".repeat(40);
  const ref = "abcdefghijklmnopqrstuvwx";
  it("accepts its own ref before expiry only", () => {
    const now = Date.UTC(2026, 11, 22);
    const t = accessToken(secret, ref, now);
    expect(hasAccess(secret, ref, t, now)).toBe(true);
    expect(hasAccess(secret, ref, t, now + (ACCESS_TTL_SEC + 1) * 1000)).toBe(false);
    expect(hasAccess(secret, "b".repeat(24), t, now)).toBe(false);
    expect(hasAccess("y".repeat(40), ref, t, now)).toBe(false);
    expect(hasAccess(secret, ref, undefined, now)).toBe(false);
    expect(hasAccess(secret, ref, "123.abc", now)).toBe(false);
    const [exp, sig] = t.split(".");
    expect(hasAccess(secret, ref, `${Number(exp) + 9999}.${sig}`, now)).toBe(false);
  });
  it("compares emails case- and space-insensitively", () => {
    expect(sameEmail(" Ayesha@Example.com ", "ayesha@example.com")).toBe(true);
    expect(sameEmail("ayesha@example.co", "ayesha@example.com")).toBe(false);
  });
});

describe("proof files", () => {
  const bytes = (...b: number[]) => new Uint8Array([...b, ...new Array(16).fill(0)]);
  it("sniffs the real type from magic bytes", () => {
    expect(sniffProof(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))?.ext).toBe("png");
    expect(sniffProof(bytes(0xff, 0xd8, 0xff, 0xe0))?.ext).toBe("jpg");
    expect(sniffProof(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]))?.ext).toBe("webp");
    expect(sniffProof(bytes(0x25, 0x50, 0x44, 0x46, 0x2d))?.ext).toBe("pdf");
    expect(sniffProof(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
    expect(sniffProof(new TextEncoder().encode("GIF89a"))).toBeNull();
  });
  it("refuses empty, oversized and unknown files", async () => {
    expect(await checkProofFile(null)).toMatchObject({ ok: false });
    expect(await checkProofFile(new File([], "a.png"))).toMatchObject({ ok: false });
    expect(await checkProofFile(new File([new Uint8Array(MAX_PROOF_BYTES + 1)], "a.png"))).toMatchObject({ ok: false, message: expect.stringMatching(/4 MB/) });
    expect(await checkProofFile(new File(["hello"], "a.pdf"))).toMatchObject({ ok: false });
    expect(await checkProofFile(new File([bytes(0x25, 0x50, 0x44, 0x46, 0x2d)], "x.bin"))).toMatchObject({ ok: true, kind: { mime: "application/pdf" } });
  });
  it("signs a short-lived private download link", () => {
    const url = new URL(proofDownloadUrl({ cloud: "demo", apiKey: "k", apiSecret: "s", folder: "site" }, { publicId: "site/payment-proofs/proof-1", format: "png" }, 1_000_000_000_000, 300));
    expect(url.pathname).toBe("/v1_1/demo/image/download");
    expect(url.searchParams.get("type")).toBe("authenticated");
    expect(Number(url.searchParams.get("expires_at"))).toBe(1_000_000_000 + 300);
    expect(url.searchParams.get("signature")).toMatch(/^[0-9a-f]{40}$/);
  });
});

describe("proof sent date", () => {
  it("allows the week before issue up to today", () => {
    expect(sentOnProblem("2026-12-21", "2026-12-20", "2026-12-22")).toBeNull();
    expect(sentOnProblem("2026-12-13", "2026-12-20", "2026-12-22")).toBeNull();
    expect(sentOnProblem("2026-12-12", "2026-12-20", "2026-12-22")).toMatch(/before/);
    expect(sentOnProblem("2026-12-23", "2026-12-20", "2026-12-22")).toMatch(/future/);
  });
});
