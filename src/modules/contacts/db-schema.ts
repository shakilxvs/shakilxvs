import { sql } from "drizzle-orm";
import { boolean, check, index, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { CONTACT_SOURCES, CONTACT_TYPES, type ContactSource, type ContactType } from "./types";

export { CONTACT_SOURCES, CONTACT_TYPES, type ContactSource, type ContactType };

/**
 * Contacts (src/modules/contacts): one email list of everyone the studio has been in touch with.
 * One row per email (stored lowercased). Filled automatically by every public form, order,
 * invoice and review (upsertContact), by CSV import, and by hand in /admin/contacts.
 *
 * `typeLockedByOwner`: the owner picked the type by hand, so automatic capture never changes it.
 * `klaviyoHold`: kept in Admin only. Never sent to Klaviyo by any path (capture, edit, bulk,
 * import, Sync all) until the owner sends it. Only the owner changes it; capture never does.
 */
export const contacts = pgTable(
  "contacts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    name: text("name").notNull().default(""),
    phone: text("phone").notNull().default(""),
    type: text("type").$type<ContactType>().notNull().default("general"),
    source: text("source").$type<ContactSource>().notNull().default("manual"),
    notes: text("notes").notNull().default(""),
    typeLockedByOwner: boolean("type_locked_by_owner").notNull().default(false),
    klaviyoHold: boolean("klaviyo_hold").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("contacts_email_key").on(t.email),
    index("contacts_type_seen_idx").on(t.type, t.lastSeenAt),
    index("contacts_seen_idx").on(t.lastSeenAt),
    check("contacts_type_check", sql`${t.type} in ('general', 'applicant', 'client')`),
    check("contacts_email_lower_check", sql`${t.email} = lower(${t.email})`),
  ],
);
