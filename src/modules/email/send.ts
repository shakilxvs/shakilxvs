import { z } from "zod";
import { deriveIdempotencyKey, hashRecipient, recipientDomain } from "./privacy";
import type { SuppressionReason } from "./schema";
import type { EmailStore } from "./store";
import { renderTemplate, templateMeta, type TemplateName, type TemplateProps } from "./templates";

/** Resend free tier: 100 emails a day. */
export const DAILY_LIMIT = 100;
/** Resend free tier: 3,000 emails a month. */
export const MONTHLY_LIMIT = 3000;
/** Part of the cap kept for critical mail (sign-in, security, new-brief alerts). */
export const CRITICAL_RESERVE = 10;
/**
 * Broadcast mail may use at most this much of the daily cap, so a big announcement leaves room
 * for the day's transactional mail (briefs, invoices) as well as the critical reserve.
 */
export const BROADCAST_DAILY_LIMIT = 60;
/** A queued message is dropped from the drain after this many failed tries (it stays visible in the table). */
export const MAX_QUEUE_ATTEMPTS = 5;
const DAY_MS = 24 * 60 * 60 * 1000;

export type SendEmailInput = {
  [N in TemplateName]: {
    template: N;
    to: string;
    props: TemplateProps<N>;
    replyTo?: string;
    /** Extra Resend tags (letters, numbers, _ and - only; other characters become _). */
    tags?: Record<string, string>;
    /** Defaults to a hash of template + recipient + props: the same email isn't sent twice within 24 hours. */
    idempotencyKey?: string;
    /** Extra headers, e.g. List-Unsubscribe on broadcasts. */
    headers?: Record<string, string>;
  };
}[TemplateName];

export type SendResult =
  | { status: "sent"; id: string }
  | { status: "queued" }
  | { status: "skipped"; reason: "no-api-key" }
  | { status: "suppressed"; reason: SuppressionReason }
  | { status: "duplicate"; id: string | null };

export type OutgoingEmail = {
  from: string;
  to: string;
  replyTo?: string;
  subject: string;
  html: string;
  text: string;
  tags: { name: string; value: string }[];
  idempotencyKey: string;
  headers?: Record<string, string>;
};

export type Transport = (email: OutgoingEmail) => Promise<{ id: string }>;

/** A rejected send. Carries only the status and Resend's error name (never the message body). */
export class EmailSendError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
  ) {
    super(`Resend rejected the email (${status} ${code})`);
    this.name = "EmailSendError";
  }
  get isQuota() {
    return this.code.endsWith("quota_exceeded");
  }
  get isRateLimit() {
    return this.status === 429 && !this.isQuota;
  }
}

export class EmailInputError extends Error {
  constructor(field: string) {
    super(`Invalid email ${field}`);
    this.name = "EmailInputError";
  }
}

/** Resend over plain HTTP (no SDK needed). Idempotency-Key makes Resend drop repeats within 24h too. */
export function resendTransport(apiKey: string, fetchImpl: typeof fetch = fetch): Transport {
  return async (email) => {
    const res = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": email.idempotencyKey,
      },
      body: JSON.stringify({
        from: email.from,
        to: [email.to],
        reply_to: email.replyTo,
        subject: email.subject,
        html: email.html,
        text: email.text,
        tags: email.tags,
        headers: email.headers,
      }),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; name?: string };
    if (!res.ok || !body.id) throw new EmailSendError(res.status, body.name ?? "unknown_error");
    return { id: body.id };
  };
}

export type SenderConfig = {
  apiKey?: string;
  /** "Name <address>". */
  from: string;
  /** Secret for hashing recipient addresses in the log. */
  hashKey: string;
  store: EmailStore;
  /** Defaults to Resend when apiKey is set. */
  transport?: Transport;
  dailyLimit?: number;
  criticalReserve?: number;
  monthlyLimit?: number;
  broadcastDailyLimit?: number;
  /**
   * Suppression lookup by address hash (email_suppressions). Without it nothing is suppressed.
   * Errors are treated as "not suppressed" only for critical mail; other mail fails closed.
   */
  suppression?: (toHash: string) => Promise<SuppressionReason | null>;
  now?: () => Date;
  logger?: Pick<Console, "info" | "warn">;
  /** Local dev only: print action links (never addresses) so sign-in works without Resend. */
  devLinks?: boolean;
  /** Pause before the single retry after a per-second rate limit. */
  retryDelayMs?: number;
};

const emailSchema = z.email();

function tagValue(value: string) {
  return value.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 256) || "_";
}

function toTags(template: string, category: string, extra: Record<string, string> = {}) {
  const tags: Record<string, string> = { ...extra, template, category };
  return Object.entries(tags).map(([name, value]) => ({ name: tagValue(name), value: tagValue(value) }));
}

/** URL-valued props (sign-in links, invite links) for local console output. */
function actionLinks(props: Record<string, unknown>): string[] {
  return Object.entries(props)
    .filter(([k, v]) => /url$/i.test(k) && typeof v === "string" && /^https?:\/\//.test(v))
    .map(([, v]) => v as string);
}

/** Broadcast mail carries a `broadcast` tag with the broadcast id. */
export function isBroadcast(tags: Record<string, string> | undefined): boolean {
  return Boolean(tags?.broadcast);
}

/**
 * Whether a suppression stops this email. Critical mail (sign-in, security) always goes:
 * Resend drops hard bounces itself, and locking someone out of their account is worse.
 * An unsubscribe stops broadcasts only; bounces, complaints and manual blocks stop the rest too.
 */
export function suppressionBlocks(reason: SuppressionReason | null, opts: { critical: boolean; broadcast: boolean }): boolean {
  if (!reason || opts.critical) return false;
  if (reason === "unsubscribed") return opts.broadcast;
  return true;
}

/** Start of the current calendar month (UTC), for the monthly cap. */
export function monthStart(at: Date): Date {
  return new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), 1));
}

const errorCode = (err: unknown) => (err instanceof EmailSendError ? `${err.status} ${err.code}` : "transport_error");

export function createEmailSender(config: SenderConfig) {
  const now = config.now ?? (() => new Date());
  const logger = config.logger ?? console;
  const limit = config.dailyLimit ?? DAILY_LIMIT;
  const reserve = config.criticalReserve ?? CRITICAL_RESERVE;
  const monthly = config.monthlyLimit ?? MONTHLY_LIMIT;
  const broadcastLimit = Math.min(config.broadcastDailyLimit ?? BROADCAST_DAILY_LIMIT, limit - reserve);
  const transport = config.transport ?? (config.apiKey ? resendTransport(config.apiKey) : undefined);
  const { store } = config;
  const warned = new Set<string>();

  /** Store calls never break sending: before the tables are migrated, the log is simply missing. */
  async function safe<T>(op: string, fn: () => Promise<T>, fallback: T): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (!warned.has(op)) {
        warned.add(op);
        // Error name only: driver errors can echo query parameters.
        logger.warn(`[email] log store unavailable (${op}: ${err instanceof Error ? err.name : "error"})`);
      }
      return fallback;
    }
  }

  const capFor = (critical: boolean, broadcast = false) => (critical ? limit : broadcast ? broadcastLimit : limit - reserve);

  /** Daily and monthly room for one more message of this kind. */
  async function hasRoom(at: Date, critical: boolean, broadcast: boolean, sentToday?: number): Promise<boolean> {
    const today = sentToday ?? (await safe("count", () => store.countSentSince(new Date(at.getTime() - DAY_MS)), 0));
    if (today >= capFor(critical, broadcast)) return false;
    if (critical) return true;
    const month = await safe("count", () => store.countSentSince(monthStart(at)), 0);
    return month < monthly;
  }

  /** null = may send. Lookup errors fail closed for non-critical mail. */
  async function suppressedBy(toHash: string, critical: boolean, broadcast: boolean): Promise<SuppressionReason | null> {
    if (!config.suppression || critical) return null;
    let reason: SuppressionReason | null;
    try {
      reason = await config.suppression(toHash);
    } catch (err) {
      if (!warned.has("suppression")) {
        warned.add("suppression");
        logger.warn(`[email] suppression list unavailable (${err instanceof Error ? err.name : "error"})`);
      }
      // Before the suppression table exists every lookup fails: only broadcasts must wait.
      return broadcast ? "manual" : null;
    }
    return suppressionBlocks(reason, { critical, broadcast }) ? reason : null;
  }

  async function deliver(email: OutgoingEmail): Promise<{ id: string }> {
    if (!transport) throw new Error("No email transport configured");
    try {
      return await transport(email);
    } catch (err) {
      if (err instanceof EmailSendError && err.isRateLimit) {
        await new Promise((r) => setTimeout(r, config.retryDelayMs ?? 1100));
        return transport(email);
      }
      throw err;
    }
  }

  /** Validation, rendering and the log row fields shared by send() and enqueue(). */
  async function prepare(input: SendEmailInput) {
    const to = input.to.trim();
    if (!emailSchema.safeParse(to).success) throw new EmailInputError("recipient");
    if (input.replyTo !== undefined && !emailSchema.safeParse(input.replyTo).success) {
      throw new EmailInputError("reply-to");
    }
    const { template } = input;
    const props = input.props as Record<string, unknown>;
    const { category, critical } = templateMeta(template);
    // Render first: a broken template fails loudly in dev and tests, with or without a key.
    const rendered = await renderTemplate(template, input.props as never);
    const idempotencyKey = input.idempotencyKey ?? deriveIdempotencyKey(template, to, props);
    const base = {
      template,
      category,
      toHash: hashRecipient(to, config.hashKey),
      toDomain: recipientDomain(to),
      idempotencyKey,
      tags: input.tags ?? {},
    };
    return { to, template, props, category, critical, rendered, idempotencyKey, base, broadcast: isBroadcast(input.tags) };
  }

  async function send(input: SendEmailInput): Promise<SendResult> {
    const { to, template, props, category, critical, rendered, idempotencyKey, base, broadcast } = await prepare(input);
    const at = now();

    const existing = await safe(
      "find",
      () => store.findActive(idempotencyKey, new Date(at.getTime() - DAY_MS)),
      undefined,
    );
    if (existing) return { status: "duplicate", id: existing.providerMessageId };

    const suppressed = await suppressedBy(base.toHash, critical, broadcast);
    if (suppressed) {
      await safe("log", () => store.insertLog({ ...base, status: "suppressed", error: suppressed }), "");
      return { status: "suppressed", reason: suppressed };
    }

    if (!transport) {
      logger.info(`[email] not sent (RESEND_API_KEY unset): template=${template} to=*@${base.toDomain}`);
      if (config.devLinks) for (const link of actionLinks(props)) logger.info(`[email] dev link: ${link}`);
      await safe("log", () => store.insertLog({ ...base, status: "skipped" }), "");
      return { status: "skipped", reason: "no-api-key" };
    }

    const queue = async (): Promise<SendResult | undefined> => {
      const logId = await safe("log", () => store.insertLog({ ...base, status: "queued" }), "");
      if (!logId) return undefined;
      const payload = { props, replyTo: input.replyTo, tags: input.tags, headers: input.headers };
      const ok = await safe("queue", () => store.enqueue({ logId, template, toAddress: to, payload }).then(() => true), false);
      if (!ok) return undefined;
      logger.info(`[email] queued (daily cap): template=${template}`);
      return { status: "queued" };
    };

    if (!(await hasRoom(at, critical, broadcast))) {
      const queued = await queue();
      if (queued) return queued;
    }

    const outgoing: OutgoingEmail = {
      from: config.from,
      to,
      replyTo: input.replyTo,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      tags: toTags(template, category, input.tags),
      idempotencyKey,
      headers: input.headers,
    };

    try {
      const { id } = await deliver(outgoing);
      await safe("log", () => store.insertLog({ ...base, status: "sent", providerMessageId: id, sentAt: now() }), "");
      return { status: "sent", id };
    } catch (err) {
      if (err instanceof EmailSendError && err.isQuota) {
        const queued = await queue();
        if (queued) return queued;
      }
      await safe("log", () => store.insertLog({ ...base, status: "failed", error: errorCode(err) }), "");
      throw err;
    }
  }

  /**
   * Puts one email straight on the queue (broadcasts), after the same checks as send():
   * valid input, the template renders, no duplicate within 24 hours, not suppressed.
   * The drain sends it later under the daily cap.
   */
  async function enqueue(input: SendEmailInput): Promise<"queued" | "duplicate" | "suppressed"> {
    const { to, template, props, critical, idempotencyKey, base, broadcast } = await prepare(input);
    const at = now();
    const existing = await store.findActive(idempotencyKey, new Date(at.getTime() - DAY_MS));
    if (existing) return "duplicate";
    const suppressed = await suppressedBy(base.toHash, critical, broadcast);
    if (suppressed) {
      await store.insertLog({ ...base, status: "suppressed", error: suppressed });
      return "suppressed";
    }
    const logId = await store.insertLog({ ...base, status: "queued" });
    await store.enqueue({
      logId,
      template,
      toAddress: to,
      payload: { props, replyTo: input.replyTo, tags: input.tags, headers: input.headers },
    });
    return "queued";
  }

  /**
   * Sends queued overflow while there is room under the cap. Meant for a scheduled job
   * (Vercel Cron); safe to run often, it stops at the cap.
   */
  async function drainQueue({ max = 50 }: { max?: number } = {}) {
    const result = { sent: 0, failed: 0, waiting: 0, suppressed: 0 };
    if (!transport) return result;
    const at = now();
    let sentToday = await store.countSentSince(new Date(at.getTime() - DAY_MS));
    let sentMonth = await store.countSentSince(monthStart(at));
    const items = await store.listQueued(max, MAX_QUEUE_ATTEMPTS);

    for (const item of items) {
      const name = item.template as TemplateName;
      let meta: ReturnType<typeof templateMeta>;
      try {
        meta = templateMeta(name);
      } catch {
        await store.recordQueueFailure(item.id, "unknown_template");
        result.failed++;
        continue;
      }
      const broadcast = isBroadcast(item.payload.tags);
      if (sentToday >= capFor(meta.critical, broadcast) || (!meta.critical && sentMonth >= monthly)) {
        result.waiting++;
        continue;
      }
      // Checked again at send time: someone may have unsubscribed or bounced since it was queued.
      const reason = await suppressedBy(hashRecipient(item.toAddress, config.hashKey), meta.critical, broadcast);
      if (reason) {
        await store.setStatus(item.logId, "suppressed", reason);
        await store.removeQueued(item.id);
        result.suppressed++;
        continue;
      }
      try {
        const rendered = await renderTemplate(name, item.payload.props as never);
        const idempotencyKey = `queue/${item.id}`;
        const { id } = await deliver({
          from: config.from,
          to: item.toAddress,
          replyTo: item.payload.replyTo,
          subject: rendered.subject,
          html: rendered.html,
          text: rendered.text,
          tags: toTags(name, meta.category, item.payload.tags),
          idempotencyKey,
          headers: item.payload.headers,
        });
        await store.markSent(item.logId, id, now());
        await store.removeQueued(item.id); // drops the address and props
        sentToday++;
        sentMonth++;
        result.sent++;
      } catch (err) {
        if (err instanceof EmailSendError && err.isQuota) {
          result.waiting++;
          break;
        }
        await store.recordQueueFailure(item.id, errorCode(err));
        if (item.attempts + 1 >= MAX_QUEUE_ATTEMPTS) await store.markFailed(item.logId, errorCode(err));
        result.failed++;
      }
    }
    return result;
  }

  return { send, enqueue, drainQueue, hasTransport: Boolean(transport) };
}

export type EmailSender = ReturnType<typeof createEmailSender>;
