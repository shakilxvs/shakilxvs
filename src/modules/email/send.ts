import { z } from "zod";
import { deriveIdempotencyKey, hashRecipient, recipientDomain } from "./privacy";
import type { EmailStore } from "./store";
import { renderTemplate, templateMeta, type TemplateName, type TemplateProps } from "./templates";

/** Resend free tier: 100 emails a day. */
export const DAILY_LIMIT = 100;
/** Part of the cap kept for critical mail (sign-in, security, new-brief alerts). */
export const CRITICAL_RESERVE = 10;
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
  };
}[TemplateName];

export type SendResult =
  | { status: "sent"; id: string }
  | { status: "queued" }
  | { status: "skipped"; reason: "no-api-key" }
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

const errorCode = (err: unknown) => (err instanceof EmailSendError ? `${err.status} ${err.code}` : "transport_error");

export function createEmailSender(config: SenderConfig) {
  const now = config.now ?? (() => new Date());
  const logger = config.logger ?? console;
  const limit = config.dailyLimit ?? DAILY_LIMIT;
  const reserve = config.criticalReserve ?? CRITICAL_RESERVE;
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

  const capFor = (critical: boolean) => (critical ? limit : limit - reserve);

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

  async function send(input: SendEmailInput): Promise<SendResult> {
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
    const at = now();
    const base = {
      template,
      category,
      toHash: hashRecipient(to, config.hashKey),
      toDomain: recipientDomain(to),
      idempotencyKey,
      tags: input.tags ?? {},
    };

    const existing = await safe(
      "find",
      () => store.findActive(idempotencyKey, new Date(at.getTime() - DAY_MS)),
      undefined,
    );
    if (existing) return { status: "duplicate", id: existing.providerMessageId };

    if (!transport) {
      logger.info(`[email] not sent (RESEND_API_KEY unset): template=${template} to=*@${base.toDomain}`);
      if (config.devLinks) for (const link of actionLinks(props)) logger.info(`[email] dev link: ${link}`);
      await safe("log", () => store.insertLog({ ...base, status: "skipped" }), "");
      return { status: "skipped", reason: "no-api-key" };
    }

    const queue = async (): Promise<SendResult | undefined> => {
      const logId = await safe("log", () => store.insertLog({ ...base, status: "queued" }), "");
      if (!logId) return undefined;
      const payload = { props, replyTo: input.replyTo, tags: input.tags };
      const ok = await safe("queue", () => store.enqueue({ logId, template, toAddress: to, payload }).then(() => true), false);
      if (!ok) return undefined;
      logger.info(`[email] queued (daily cap): template=${template}`);
      return { status: "queued" };
    };

    const sentToday = await safe("count", () => store.countSentSince(new Date(at.getTime() - DAY_MS)), 0);
    if (sentToday >= capFor(critical)) {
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
   * Sends queued overflow while there is room under the cap. Meant for a scheduled job
   * (Vercel Cron); safe to run often, it stops at the cap.
   */
  async function drainQueue({ max = 50 }: { max?: number } = {}) {
    const result = { sent: 0, failed: 0, waiting: 0 };
    if (!transport) return result;
    const at = now();
    let sentToday = await store.countSentSince(new Date(at.getTime() - DAY_MS));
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
      if (sentToday >= capFor(meta.critical)) {
        result.waiting++;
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
        });
        await store.markSent(item.logId, id, now());
        await store.removeQueued(item.id); // drops the address and props
        sentToday++;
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

  return { send, drainQueue };
}

export type EmailSender = ReturnType<typeof createEmailSender>;
