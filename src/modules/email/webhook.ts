import { createHmac, timingSafeEqual } from "node:crypto";
import type { EmailStatus, SuppressionReason } from "./schema";
import type { EmailStore } from "./store";

/** Resend signs webhooks with Svix. Reject anything older or newer than this. */
export const WEBHOOK_TOLERANCE_SECONDS = 5 * 60;

export type SvixHeaders = { id: string | null; timestamp: string | null; signature: string | null };

/**
 * Verifies a Svix signature (the scheme Resend uses): HMAC-SHA256 over `${id}.${timestamp}.${body}`
 * with the base64 key after the `whsec_` prefix, compared in constant time against each `v1,` entry.
 */
export function verifySvixSignature(opts: {
  secret: string;
  headers: SvixHeaders;
  body: string;
  now?: Date;
  toleranceSeconds?: number;
}): boolean {
  const { id, timestamp, signature } = opts.headers;
  if (!id || !timestamp || !signature) return false;
  if (!/^\d+$/.test(timestamp)) return false;
  const nowSeconds = Math.floor((opts.now ?? new Date()).getTime() / 1000);
  if (Math.abs(nowSeconds - Number(timestamp)) > (opts.toleranceSeconds ?? WEBHOOK_TOLERANCE_SECONDS)) return false;

  const key = Buffer.from(opts.secret.replace(/^whsec_/, ""), "base64");
  if (key.length === 0) return false;
  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${opts.body}`).digest();

  return signature.split(" ").some((part) => {
    const [version, value] = part.split(",", 2);
    if (version !== "v1" || !value) return false;
    const given = Buffer.from(value, "base64");
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}

/** Resend event type → log status. Other events (scheduled, received, contacts) are acknowledged and ignored. */
export const EVENT_STATUS: Record<string, EmailStatus> = {
  "email.sent": "sent",
  "email.delivery_delayed": "delivery_delayed",
  "email.delivered": "delivered",
  "email.opened": "opened",
  "email.clicked": "clicked",
  "email.bounced": "bounced",
  "email.complained": "complained",
  "email.failed": "failed",
};

/** Higher wins, so a late "delivered" never overwrites "opened", and a complaint always shows. */
const RANK: Record<EmailStatus, number> = {
  queued: 0,
  scheduled: 0,
  cancelled: 0,
  skipped: 0,
  suppressed: 0,
  sent: 1,
  delivery_delayed: 2,
  delivered: 3,
  opened: 4,
  clicked: 5,
  failed: 6,
  bounced: 7,
  complained: 8,
};

export function nextStatus(current: EmailStatus, incoming: EmailStatus): EmailStatus {
  return RANK[incoming] >= RANK[current] ? incoming : current;
}

/**
 * Which addresses an event should suppress: every complaint, and bounces that are permanent
 * (Resend's `bounce.type` "Permanent"; a missing type is treated as permanent).
 * Transient bounces (mailbox full, greylisting) are retried by the next email and not suppressed.
 */
export function suppressionFromEvent(event: {
  type?: unknown;
  data?: { to?: unknown; bounce?: { type?: unknown } };
}): { reason: SuppressionReason; addresses: string[] } | null {
  const to = event.data?.to;
  const addresses = (Array.isArray(to) ? to : typeof to === "string" ? [to] : []).filter(
    (a): a is string => typeof a === "string" && a.includes("@"),
  );
  if (!addresses.length) return null;
  if (event.type === "email.complained") return { reason: "complained", addresses };
  if (event.type === "email.bounced") {
    const kind = typeof event.data?.bounce?.type === "string" ? event.data.bounce.type.toLowerCase() : "permanent";
    return kind === "transient" || kind === "undetermined" ? null : { reason: "bounced", addresses };
  }
  return null;
}

export type WebhookOutcome = { status: number; body: { ok: boolean; result?: string; error?: string } };

/**
 * Verifies and applies one Resend webhook delivery. Answers 2xx for events we don't track, so
 * Resend doesn't retry them; 401 for bad signatures; 503 when the secret isn't configured.
 */
export async function handleResendWebhook(opts: {
  secret: string | undefined;
  headers: SvixHeaders;
  body: string;
  store: EmailStore;
  now?: Date;
  /** Adds bounced / complaining addresses to email_suppressions (only the hash is kept). */
  suppress?: (addresses: string[], reason: SuppressionReason, note: string) => Promise<void>;
}): Promise<WebhookOutcome> {
  if (!opts.secret) return { status: 503, body: { ok: false, error: "webhook_not_configured" } };
  if (!verifySvixSignature({ secret: opts.secret, headers: opts.headers, body: opts.body, now: opts.now })) {
    return { status: 401, body: { ok: false, error: "invalid_signature" } };
  }

  let event: { type?: unknown; created_at?: unknown; data?: { email_id?: unknown; to?: unknown; bounce?: { type?: unknown } } };
  try {
    event = JSON.parse(opts.body);
  } catch {
    return { status: 400, body: { ok: false, error: "invalid_json" } };
  }

  const type = typeof event.type === "string" ? event.type : "";
  const status = EVENT_STATUS[type];
  if (!status) return { status: 200, body: { ok: true, result: "ignored" } };

  const emailId = typeof event.data?.email_id === "string" ? event.data.email_id : "";
  if (!emailId) return { status: 400, body: { ok: false, error: "missing_email_id" } };

  // Suppress first, even for mail we didn't log: a bounce is a fact about the address.
  const suppression = opts.suppress ? suppressionFromEvent(event) : null;
  if (suppression && opts.suppress) await opts.suppress(suppression.addresses, suppression.reason, type);

  const row = await opts.store.findByProviderId(emailId);
  // Unknown id: sent before logging existed, or from another app on the same Resend account.
  if (!row) return { status: 200, body: { ok: true, result: "unknown_email" } };

  const createdAt = typeof event.created_at === "string" ? new Date(event.created_at) : new Date(NaN);
  const at = Number.isNaN(createdAt.getTime()) ? (opts.now ?? new Date()) : createdAt;
  const applied = await opts.store.applyEvent(row.id, nextStatus(row.status, status), {
    id: opts.headers.id as string,
    type,
    at: at.toISOString(),
  });
  return { status: 200, body: { ok: true, result: applied ? "applied" : "duplicate" } };
}
