import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
// Relative paths: drizzle-kit doesn't read tsconfig aliases.
import { users } from "../../lib/db/schema/auth";
import { inquiries, projects } from "../../lib/db/schema/content";
import { CURRENCIES } from "./money";
import { INVOICE_STATUSES, SUBMISSION_STATUSES } from "./status";

/**
 * Phase 7: clients, invoices and payments (docs/DATABASE-PLAN.md "Clients & money").
 * Amounts are integer minor units. `payment_submissions` hold what a client reports and never
 * change what is paid; `payments` are written only by an admin action.
 */

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
};

export const currencyEnum = pgEnum("currency", CURRENCIES);
export const invoiceStatusEnum = pgEnum("invoice_status", INVOICE_STATUSES);
export const submissionStatusEnum = pgEnum("payment_submission_status", SUBMISSION_STATUSES);

// ---------------------------------------------------------------- clients

export const clients = pgTable(
  "clients",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    company: text("company").notNull().default(""),
    /** Billing email: invoices, receipts and the optional pay-page check use it. */
    email: text("email").notNull(),
    phone: text("phone").notNull().default(""),
    country: text("country").notNull().default(""),
    address: text("address").notNull().default(""),
    /** Private notes for the owner console. */
    notes: text("notes").notNull().default(""),
    /** The inquiry this client came from, if any. */
    inquiryId: uuid("inquiry_id").references(() => inquiries.id, { onDelete: "set null" }),
    /** The portal account (client role) that sees this client's invoices and projects. Set by an accepted invite. */
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [index("clients_email_idx").on(t.email), index("clients_name_idx").on(t.name), index("clients_user_idx").on(t.userId)],
);

/**
 * Client portal invites: single use, 72 hours, only the SHA-256 of the token is stored. Accepting
 * one makes or links a passwordless account with the `client` role (clients sign in by magic link).
 */
export const clientInvites = pgTable(
  "client_invites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    tokenHash: text("token_hash").notNull(),
    invitedBy: uuid("invited_by").references(() => users.id, { onDelete: "set null" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("client_invites_token_key").on(t.tokenHash), index("client_invites_client_idx").on(t.clientId)],
);

/** Case studies a client sees in their portal. */
export const clientProjects = pgTable(
  "client_projects",
  {
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.clientId, t.projectId] }), index("client_projects_project_idx").on(t.projectId)],
);

// ---------------------------------------------------------------- invoices

export const invoices = pgTable(
  "invoices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Human number, e.g. SX-0042. Shown on the invoice; never opens the pay page. */
    number: text("number").notNull(),
    /** Unguessable public reference for /pay/<ref> (120 bits). */
    ref: text("ref").notNull(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "restrict" }),
    title: text("title").notNull().default(""),
    currency: currencyEnum("currency").notNull().default("USD"),
    status: invoiceStatusEnum("status").notNull().default("draft"),
    issueDate: date("issue_date", { mode: "string" }).notNull(),
    dueDate: date("due_date", { mode: "string" }).notNull(),
    subtotalMinor: integer("subtotal_minor").notNull().default(0),
    discountMinor: integer("discount_minor").notNull().default(0),
    /** Basis points: 750 = 7.5%. Applied after the discount. */
    taxRateBp: integer("tax_rate_bp").notNull().default(0),
    taxMinor: integer("tax_minor").notNull().default(0),
    totalMinor: integer("total_minor").notNull().default(0),
    /** Sum of verified payments (cache of `payments`, updated in the same transaction). */
    paidMinor: integer("paid_minor").notNull().default(0),
    /** Shown to the client on the invoice. */
    notes: text("notes").notNull().default(""),
    /** Ask for the billing email before the pay page shows anything. */
    emailCheck: boolean("email_check").notNull().default(false),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    voidReason: text("void_reason").notNull().default(""),
    lastReminderAt: timestamp("last_reminder_at", { withTimezone: true }),
    reminderCount: smallint("reminder_count").notNull().default(0),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("invoices_number_key").on(t.number),
    uniqueIndex("invoices_ref_key").on(t.ref),
    index("invoices_client_idx").on(t.clientId),
    index("invoices_status_due_idx").on(t.status, t.dueDate),
    check("invoices_amounts_non_negative", sql`${t.totalMinor} >= 0 and ${t.paidMinor} >= 0 and ${t.discountMinor} >= 0`),
    check("invoices_tax_rate_range", sql`${t.taxRateBp} between 0 and 10000`),
  ],
);

export const invoiceItems = pgTable(
  "invoice_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    invoiceId: uuid("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    description: text("description").notNull(),
    /** Hundredths: 150 = 1.5. */
    quantity: integer("quantity").notNull().default(100),
    unitMinor: integer("unit_minor").notNull(),
    amountMinor: integer("amount_minor").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("invoice_items_invoice_idx").on(t.invoiceId, t.sortOrder), check("invoice_items_quantity_positive", sql`${t.quantity} > 0`)],
);

// ---------------------------------------------------------------- payment_submissions (client proof)

export const paymentSubmissions = pgTable(
  "payment_submissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    invoiceId: uuid("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    /** Payment method key from site_settings.payment_methods. */
    method: text("method").notNull(),
    methodLabel: text("method_label").notNull().default(""),
    /** What the client says they sent, in the invoice currency. A claim, not a payment. */
    amountMinor: integer("amount_minor").notNull(),
    transactionId: text("transaction_id").notNull(),
    sentOn: date("sent_on", { mode: "string" }).notNull(),
    payerName: text("payer_name").notNull().default(""),
    note: text("note").notNull().default(""),
    /** Private Cloudinary asset (authenticated delivery); null when uploads aren't configured. */
    filePublicId: text("file_public_id"),
    fileFormat: text("file_format"),
    fileBytes: integer("file_bytes"),
    fileType: text("file_type").notNull().default(""),
    status: submissionStatusEnum("status").notNull().default("pending"),
    reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    rejectReason: text("reject_reason").notNull().default(""),
    rejectMessage: text("reject_message").notNull().default(""),
    ...timestamps,
  },
  (t) => [index("payment_submissions_invoice_idx").on(t.invoiceId, t.status), index("payment_submissions_status_idx").on(t.status, t.createdAt)],
);

// ---------------------------------------------------------------- payments (admin-verified only)

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    invoiceId: uuid("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "restrict" }),
    /** The proof this payment confirms, if it came from one. */
    submissionId: uuid("submission_id").references(() => paymentSubmissions.id, { onDelete: "set null" }),
    receiptNumber: text("receipt_number").notNull(),
    amountMinor: integer("amount_minor").notNull(),
    currency: currencyEnum("currency").notNull(),
    method: text("method").notNull(),
    methodLabel: text("method_label").notNull().default(""),
    reference: text("reference").notNull().default(""),
    receivedOn: date("received_on", { mode: "string" }).notNull(),
    /** Always an admin. Never null on insert: the app has no other path that writes here. */
    recordedBy: uuid("recorded_by").references(() => users.id, { onDelete: "set null" }),
    note: text("note").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("payments_receipt_key").on(t.receiptNumber),
    uniqueIndex("payments_submission_key").on(t.submissionId),
    index("payments_invoice_idx").on(t.invoiceId),
    check("payments_amount_positive", sql`${t.amountMinor} > 0`),
  ],
);
