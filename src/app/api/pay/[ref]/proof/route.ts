import { randomUUID } from "node:crypto";
import { NextResponse, after, type NextRequest } from "next/server";
import { env } from "@/env";
import { getDb } from "@/lib/db";
import { guardSubmission } from "@/modules/forms/guard";
import { mediaConfig } from "@/modules/media/config";
import { accessCookieName, hasAccess } from "@/modules/payments/access";
import { methodsFor } from "@/modules/payments/methods";
import { MAX_MINOR, parseAmount } from "@/modules/payments/money";
import { notifyProofReceived } from "@/modules/payments/notify";
import { checkProofFile, deleteProof, MAX_PROOF_BYTES, uploadProof, type StoredProof } from "@/modules/payments/proof-file";
import { makeProofSchema, sentOnProblem, type ProofResponse } from "@/modules/payments/public-schema";
import { getPaymentMethods, getPublicInvoice } from "@/modules/payments/queries";
import { isInvoiceRef } from "@/modules/payments/ref";
import { PaymentError, submitProof } from "@/modules/payments/service";
import { dhakaDay } from "@/lib/format";
import { blockedReason, isOpen } from "@/modules/payments/status";
import { getStrings } from "@/modules/site/site-queries";
import { STRING_DEFS } from "@/modules/site/strings";

export const dynamic = "force-dynamic";

const reply = (body: ProofResponse, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const fail = (message: string, status = 400, fieldErrors?: Record<string, string>) => reply({ ok: false, message, fieldErrors }, status);

/**
 * A client's payment proof for /pay/<ref>: multipart form with the transaction details and a
 * screenshot or PDF. Guarded by the honeypot, the per-IP rate limit and Turnstile. The file's
 * type is checked from its bytes, then stored as a private (authenticated) Cloudinary asset.
 *
 * This only records a claim: the invoice moves to "proof received" and the owner is alerted.
 * Nothing here can mark an invoice paid (see submitProof).
 */
/** Refusals a proof can meet, as Admin → Texts keys (defaults match blockedReason's words). */
const BLOCKED_KEYS = ["pay.proof.err.already_paid", "pay.proof.err.not_open", "pay.proof.err.queue_full"] as const;

/** The proof file plus room for the form fields. */
const MAX_BODY_BYTES = MAX_PROOF_BYTES + 64 * 1024;

/** Reads a request body, giving up as soon as it passes `max` bytes. */
async function readCapped(stream: ReadableStream<Uint8Array> | null, max: number): Promise<Uint8Array<ArrayBuffer> | "too-large"> {
  if (!stream) return new Uint8Array(new ArrayBuffer(0));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => undefined);
      return "too-large";
    }
    chunks.push(value);
  }
  const out = new Uint8Array(new ArrayBuffer(size));
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.byteLength;
  }
  return out;
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  // Payer-facing messages come from Admin → Texts (defaults: today's copy).
  const s = await getStrings();
  if (!isInvoiceRef(ref)) return fail(s["pay.err.bad_link"], 404);
  const tooLarge = () => fail(s["pay.proof.err.file_large"], 413, { file: s["pay.proof.err.file_large_field"] });
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return tooLarge();

  // A chunked body has no length up front, so read it with a cap: nothing large is buffered.
  const body = await readCapped(req.body, MAX_BODY_BYTES);
  if (body === "too-large") return tooLarge();
  let fd: FormData;
  try {
    fd = await new Response(body, { headers: { "content-type": req.headers.get("content-type") ?? "" } }).formData();
  } catch {
    return fail(s["pay.proof.err.unreadable"]);
  }

  const guard = await guardSubmission("pay-proof", fd);
  if (!guard.ok) return fail(guard.message, 429);
  if (guard.bot) return reply({ ok: true, status: "proof_received" });

  const db = getDb();
  const pub = await getPublicInvoice(db, ref);
  if (!pub) return fail(s["pay.err.bad_link"], 404);
  const inv = pub.invoice;
  if (inv.emailCheck && !hasAccess(env().authSecret, ref, req.cookies.get(accessCookieName(ref))?.value)) {
    return fail(s["pay.proof.err.confirm_email"], 403);
  }
  const pendingProofs = pub.submissions.filter((s) => s.status === "pending").length;
  const why = blockedReason("submitProof", { status: inv.status, paidMinor: inv.paidMinor, pendingProofs });
  if (why) {
    // Same cases as blockedReason("submitProof"), in the payer's words.
    const key = !isOpen(inv.status) ? (inv.status === "paid" ? "pay.proof.err.already_paid" : "pay.proof.err.not_open") : "pay.proof.err.queue_full";
    return fail(s[key], 409);
  }

  const text = (k: string) => {
    const v = fd.get(k);
    return typeof v === "string" ? v : undefined;
  };
  const parsed = makeProofSchema(s).safeParse({
    method: text("method"),
    amount: text("amount"),
    sentOn: text("sentOn"),
    transactionId: text("transactionId"),
    payerName: text("payerName"),
    note: text("note"),
  });
  const fieldErrors: Record<string, string> = {};
  if (!parsed.success) for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;

  const methods = methodsFor(await getPaymentMethods(db), inv.currency);
  const method = parsed.success ? methods.find((m) => m.key === parsed.data.method) : undefined;
  if (parsed.success && !method) fieldErrors.method = s["pay.proof.err.method_unknown"];
  const amountMinor = parsed.success ? parseAmount(parsed.data.amount, inv.currency) : null;
  if (parsed.success && (!amountMinor || amountMinor > MAX_MINOR)) fieldErrors.amount = s["pay.proof.err.amount_format"];
  if (parsed.success) {
    const p = sentOnProblem(parsed.data.sentOn, inv.issueDate, dhakaDay(), s);
    if (p) fieldErrors.sentOn = p;
  }
  const raw = fd.get("file");
  const file = await checkProofFile(raw instanceof File ? raw : null, s);
  if (!file.ok) fieldErrors.file = file.message;
  if (!parsed.success || !method || !amountMinor || !file.ok || Object.keys(fieldErrors).length) {
    // Field errors are shown inline; answer 200 so the browser logs no failed request.
    return fail(s["pay.proof.err.fields"], 200, fieldErrors);
  }

  const cfg = mediaConfig();
  let stored: StoredProof | null = null;
  if (cfg.uploads && cfg.apiKey && cfg.apiSecret) {
    try {
      stored = await uploadProof({ cloud: cfg.cloud, apiKey: cfg.apiKey, apiSecret: cfg.apiSecret, folder: cfg.folder }, file, `proof-${randomUUID()}`);
    } catch {
      console.error(JSON.stringify({ event: "payment.proof_upload_failed", invoice: inv.number }));
      return fail(s["pay.proof.err.store_failed"], 502);
    }
  }

  const ip = req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  const proof = {
    invoiceId: inv.id,
    method: method.key,
    methodLabel: method.label,
    amountMinor,
    transactionId: parsed.data.transactionId,
    sentOn: parsed.data.sentOn,
    payerName: parsed.data.payerName,
    note: parsed.data.note,
    file: stored,
    fileType: file.kind.mime,
  };
  try {
    await submitProof({ db, actorId: null, ip, userAgent: req.headers.get("user-agent")?.slice(0, 300) ?? null }, proof);
  } catch (err) {
    // The claim was refused (e.g. a parallel upload filled the queue): don't keep an orphaned
    // copy of someone's payment screenshot that no record points to.
    if (stored && cfg.apiKey && cfg.apiSecret) {
      const s = { cloud: cfg.cloud, apiKey: cfg.apiKey, apiSecret: cfg.apiSecret, folder: cfg.folder };
      const publicId = stored.publicId;
      after(async () => {
        if (!(await deleteProof(s, publicId))) console.error(JSON.stringify({ event: "payment.proof_cleanup_failed", invoice: inv.number }));
      });
    }
    if (err instanceof PaymentError) {
      // submitProof's refusals are blockedReason's built-in words: show the payer's version.
      const key = BLOCKED_KEYS.find((k) => STRING_DEFS[k].default === err.message);
      return fail(key ? s[key] : err.message, 409);
    }
    throw err;
  }
  after(() => notifyProofReceived(inv, { name: pub.clientName, email: pub.clientEmail }, proof));
  return reply({ ok: true, status: "proof_received" });
}
