import { index, pgTable, smallint, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
// Relative paths: drizzle-kit doesn't read tsconfig aliases.
import { users } from "../../lib/db/schema/auth";
import { testimonials } from "../../lib/db/schema/content";
import { clients } from "../payments/schema";

/**
 * Client reviews (src/modules/reviews): the owner asks one client for a review from their record,
 * which emails a personal link; or the client leaves one from the portal. One row per ask or
 * portal review, and the link between a client and the testimonial they sent.
 *
 * The link's token is never stored: only its sha256 (`tokenHash`) and a random `salt`. The token
 * is an HMAC of the row id and salt under the app secret (token.ts), so the owner can copy the
 * link again later while a database copy alone can't open it. Portal rows have neither.
 */
export const reviewRequests = pgTable(
  "review_requests",
  {
    id: uuid("id").primaryKey(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    /** "email" (the owner asked) or "portal" (the client left one unasked). */
    channel: text("channel").notNull().default("email"),
    /** Where the ask went (the client's billing email then). */
    email: text("email").notNull(),
    tokenHash: text("token_hash"),
    salt: text("salt"),
    requestedBy: uuid("requested_by").references(() => users.id, { onDelete: "set null" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    remindedAt: timestamp("reminded_at", { withTimezone: true }),
    reminders: smallint("reminders").notNull().default(0),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    testimonialId: uuid("testimonial_id").references(() => testimonials.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("review_requests_token_key").on(t.tokenHash),
    index("review_requests_client_idx").on(t.clientId, t.createdAt),
    index("review_requests_testimonial_idx").on(t.testimonialId),
  ],
);
