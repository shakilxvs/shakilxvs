import { sql } from "drizzle-orm";
import { boolean, index, integer, jsonb, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
// Relative path: drizzle-kit doesn't read tsconfig aliases.
import { users } from "../../lib/db/schema/auth";

/**
 * Email tables. Exported from src/lib/db/schema so drizzle-kit picks them up.
 *
 * Privacy: email_log never stores the address or the rendered content, only an HMAC of the
 * address (to_hash, for lookups) and its domain. The address and props live in email_queue
 * only while a message waits to be sent, and the row is deleted once it is.
 */

export const EMAIL_STATUSES = [
  "queued", // over the daily cap, waiting in email_queue
  "skipped", // no RESEND_API_KEY: logged, not sent
  "sent", // accepted by Resend
  "delivery_delayed",
  "delivered",
  "opened",
  "clicked",
  "bounced",
  "complained",
  "failed",
  "suppressed", // not sent: the address is on email_suppressions (bounce, complaint, unsubscribe, manual)
  "scheduled", // accepted by Resend with a send time (composer "Schedule"); webhooks move it on
  "cancelled", // a scheduled email cancelled before its time
] as const;
export type EmailStatus = (typeof EMAIL_STATUSES)[number];
export const emailStatusEnum = pgEnum("email_status", EMAIL_STATUSES);

/** One Resend webhook event, as kept on the log row (no payload, so no personal data). */
export type EmailLogEvent = { id: string; type: string; at: string };

export const emailLog = pgTable(
  "email_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Resend's email id. Null until sent. */
    providerMessageId: text("provider_message_id").unique(),
    template: text("template").notNull(),
    category: text("category").notNull(),
    /** HMAC-SHA256 of the lowercased address, keyed with the auth secret. */
    toHash: text("to_hash").notNull(),
    toDomain: text("to_domain").notNull(),
    status: emailStatusEnum("status").notNull(),
    /** People this one message went to (to + cc + bcc). The daily cap counts each of them. */
    recipientCount: integer("recipient_count").notNull().default(1),
    idempotencyKey: text("idempotency_key").notNull(),
    tags: jsonb("tags").$type<Record<string, string>>().notNull().default(sql`'{}'::jsonb`),
    events: jsonb("events").$type<EmailLogEvent[]>().notNull().default(sql`'[]'::jsonb`),
    /** Short, PII-free failure reason (status code or error name). */
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    lastEventAt: timestamp("last_event_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    index("email_log_idempotency_key_idx").on(t.idempotencyKey),
    index("email_log_sent_at_idx").on(t.sentAt),
    index("email_log_to_hash_idx").on(t.toHash),
    index("email_log_created_at_idx").on(t.createdAt),
    // Broadcast stats group the log by tags->>'broadcast'.
    index("email_log_broadcast_idx").on(sql`(${t.tags}->>'broadcast')`),
  ],
);

/** What a queued message needs to be rendered and sent later. */
export type EmailQueuePayload = {
  props: Record<string, unknown>;
  replyTo?: string;
  tags?: Record<string, string>;
  /** Extra headers (List-Unsubscribe on broadcasts). */
  headers?: Record<string, string>;
  /** More "To" addresses after the first (to_address), and copies. */
  to?: string[];
  cc?: string[];
  bcc?: string[];
  attachments?: EmailAttachment[];
};

/** A file sent with an email. Resend fetches it from `url` (a media library file). */
export type EmailAttachment = { filename: string; url: string; bytes: number };

/** Overflow past the daily free-tier cap. Drained by drainEmailQueue(); rows are deleted once sent. */
export const emailQueue = pgTable(
  "email_queue",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    logId: uuid("log_id")
      .notNull()
      .references(() => emailLog.id, { onDelete: "cascade" }),
    template: text("template").notNull(),
    toAddress: text("to_address").notNull(),
    payload: jsonb("payload").$type<EmailQueuePayload>().notNull(),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [index("email_queue_created_at_idx").on(t.createdAt)],
);

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
};

// ---------------------------------------------------------------- Phase 8: email center

/**
 * Why an address gets no more mail. Bounces and complaints come from the Resend webhook and
 * stop all non-critical mail; an unsubscribe stops broadcasts only; manual is the admin's call.
 */
export const SUPPRESSION_REASONS = ["bounced", "complained", "unsubscribed", "manual"] as const;
export type SuppressionReason = (typeof SUPPRESSION_REASONS)[number];
export const suppressionReasonEnum = pgEnum("email_suppression_reason", SUPPRESSION_REASONS);

/** Addresses that must not be emailed. Keyed by the same HMAC as email_log, so no address is stored. */
export const emailSuppressions = pgTable(
  "email_suppressions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    addressHash: text("address_hash").notNull(),
    domain: text("domain").notNull(),
    /** Masked address for recognition in the admin list, e.g. "n•••@example.com". */
    hint: text("hint").notNull(),
    reason: suppressionReasonEnum("reason").notNull(),
    /** Short, PII-free note (webhook event type, admin note). */
    note: text("note").notNull().default(""),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [uniqueIndex("email_suppressions_address_hash_key").on(t.addressHash)],
);

/** Where a subscriber's consent came from. */
export const SUBSCRIBER_SOURCES = ["footer", "inquiry", "shop"] as const;
export type SubscriberSource = (typeof SUBSCRIBER_SOURCES)[number];
export const subscriberSourceEnum = pgEnum("subscriber_source", SUBSCRIBER_SOURCES);
export const SUBSCRIBER_STATUSES = ["pending", "confirmed", "unsubscribed"] as const;
export type SubscriberStatus = (typeof SUBSCRIBER_STATUSES)[number];
export const subscriberStatusEnum = pgEnum("subscriber_status", SUBSCRIBER_STATUSES);

/**
 * The consent ledger for broadcasts (double opt-in). Only `confirmed` rows are ever mailed.
 * Inquiry and shop opt-ins land here too, so consent is checked in one place.
 */
export const subscribers = pgTable(
  "subscribers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Lowercased address. Needed to send; erased (with the row) on request. */
    email: text("email").notNull(),
    emailHash: text("email_hash").notNull(),
    name: text("name").notNull().default(""),
    source: subscriberSourceEnum("source").notNull(),
    /** The inquiry or order that carried the opt-in, if any. */
    sourceRef: text("source_ref"),
    status: subscriberStatusEnum("status").notNull().default("pending"),
    /** sha256 of the single-use confirm token. Cleared once confirmed. */
    confirmTokenHash: text("confirm_token_hash"),
    confirmExpiresAt: timestamp("confirm_expires_at", { withTimezone: true }),
    /** When they ticked the box (the start of consent). */
    consentAt: timestamp("consent_at", { withTimezone: true }).defaultNow().notNull(),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    unsubscribedAt: timestamp("unsubscribed_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("subscribers_email_hash_key").on(t.emailHash),
    uniqueIndex("subscribers_confirm_token_key").on(t.confirmTokenHash),
    index("subscribers_status_source_idx").on(t.status, t.source),
  ],
);

export const BROADCAST_STATUSES = ["draft", "queued", "cancelled"] as const;
export type BroadcastStatus = (typeof BROADCAST_STATUSES)[number];
export const broadcastStatusEnum = pgEnum("broadcast_status", BROADCAST_STATUSES);

/**
 * One announcement to an opted-in audience. Sending enqueues one email_queue row per
 * recipient (tag broadcast=<id>); the drain sends them under the daily cap.
 */
export const broadcasts = pgTable(
  "broadcasts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    subject: text("subject").notNull(),
    preview: text("preview").notNull().default(""),
    bodyMarkdown: text("body_markdown").notNull(),
    ctaLabel: text("cta_label").notNull().default(""),
    ctaUrl: text("cta_url").notNull().default(""),
    audiences: text("audiences").array().notNull().default(sql`'{}'::text[]`),
    status: broadcastStatusEnum("status").notNull().default("draft"),
    /** Recipients enqueued when it was sent (after consent and suppression checks). */
    recipientCount: integer("recipient_count").notNull().default(0),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    queuedBy: uuid("queued_by").references(() => users.id, { onDelete: "set null" }),
    queuedAt: timestamp("queued_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("broadcasts_created_at_idx").on(t.createdAt)],
);

// ---------------------------------------------------------------- composer

/** A saved signature (Admin → Email → Signatures). One may be the default for new emails. */
export const emailSignatures = pgTable(
  "email_signatures",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** What the admin calls it, e.g. "Founder" or "Billing". */
    label: text("label").notNull(),
    fullName: text("full_name").notNull(),
    title: text("title").notNull().default(""),
    company: text("company").notNull().default(""),
    imageUrl: text("image_url").notNull().default(""),
    imageShape: text("image_shape").$type<"round" | "square">().notNull().default("round"),
    phone: text("phone").notNull().default(""),
    email: text("email").notNull().default(""),
    website: text("website").notNull().default(""),
    links: jsonb("links").$type<{ label: string; href: string }[]>().notNull().default(sql`'[]'::jsonb`),
    socials: jsonb("socials").$type<{ label: string; href: string }[]>().notNull().default(sql`'[]'::jsonb`),
    isDefault: boolean("is_default").notNull().default(false),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [uniqueIndex("email_signatures_one_default").on(t.isDefault).where(sql`${t.isDefault}`)],
);

export const COMPOSITION_KINDS = ["draft", "template"] as const;
export type CompositionKind = (typeof COMPOSITION_KINDS)[number];
export const compositionKindEnum = pgEnum("email_composition_kind", COMPOSITION_KINDS);
export const COMPOSITION_STATES = ["open", "scheduled", "cancelled"] as const;
export type CompositionState = (typeof COMPOSITION_STATES)[number];
export const compositionStateEnum = pgEnum("email_composition_state", COMPOSITION_STATES);

/**
 * Composer drafts and saved templates. Body is the editor's blocks (src/modules/email/rich.ts).
 * A draft is deleted once it is sent; a scheduled one stays (state "scheduled") so it can be
 * cancelled until its time.
 */
export const emailCompositions = pgTable(
  "email_compositions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: compositionKindEnum("kind").notNull(),
    state: compositionStateEnum("state").notNull().default("open"),
    /** Template name (templates only). */
    name: text("name").notNull().default(""),
    subject: text("subject").notNull().default(""),
    preheader: text("preheader").notNull().default(""),
    toList: text("to_list").array().notNull().default(sql`'{}'::text[]`),
    ccList: text("cc_list").array().notNull().default(sql`'{}'::text[]`),
    bccList: text("bcc_list").array().notNull().default(sql`'{}'::text[]`),
    body: jsonb("body").$type<unknown[]>().notNull().default(sql`'[]'::jsonb`),
    /** null = no signature. */
    signatureId: uuid("signature_id").references(() => emailSignatures.id, { onDelete: "set null" }),
    attachments: jsonb("attachments").$type<EmailAttachment[]>().notNull().default(sql`'[]'::jsonb`),
    scheduledFor: timestamp("scheduled_for", { withTimezone: true }),
    providerMessageId: text("provider_message_id"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [index("email_compositions_kind_idx").on(t.kind, t.state, t.updatedAt)],
);

/**
 * The owner's wording for a system email (Email → Templates): subject, preview line, heading,
 * paragraphs and button labels, keyed as in the template's COPY (emails/*.tsx). Missing or empty
 * keys keep the built-in text. `template` "_layout" holds the shared footer text.
 */
export const emailCopy = pgTable("email_copy", {
  template: text("template").primaryKey(),
  copy: jsonb("copy").$type<Record<string, string>>().notNull().default(sql`'{}'::jsonb`),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  ...timestamps,
});
