import { index, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { users } from "../../lib/db/schema/auth";
import { people } from "../../lib/db/schema/content";
import { applications } from "../recruitment/db-schema";

/**
 * Team onboarding tables (Phase 6). Exported from src/lib/db/schema for drizzle-kit.
 * Relative imports: drizzle-kit doesn't read tsconfig aliases.
 */

/**
 * Team invites. Only the SHA-256 of the 32-byte token is stored. An invite is used once:
 * accepting sets `accepted_at` in the same statement that checks it is still open.
 */
export const invites = pgTable(
  "invites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tokenHash: text("token_hash").notNull(),
    email: text("email").notNull(),
    name: text("name").notNull().default(""),
    /** Role title shown in the email and copied to the profile. */
    role: text("role").notNull().default(""),
    /** The hire this invite came from (traceability). */
    applicationId: uuid("application_id").references(() => applications.id, { onDelete: "set null" }),
    /** Set when the invite is accepted. */
    personId: uuid("person_id").references(() => people.id, { onDelete: "set null" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    invitedBy: uuid("invited_by").references(() => users.id, { onDelete: "set null" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("invites_token_hash_key").on(t.tokenHash),
    index("invites_email_idx").on(t.email),
    index("invites_application_idx").on(t.applicationId),
  ],
);

/** Short notes for the team hub. Archived, never deleted. */
export const announcements = pgTable(
  "announcements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
    publishedAt: timestamp("published_at", { withTimezone: true }).defaultNow().notNull(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("announcements_published_idx").on(t.publishedAt)],
);
