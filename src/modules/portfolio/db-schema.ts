
import { boolean, date, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { users } from "../../lib/db/schema/auth";
import { people } from "../../lib/db/schema/content";
import type { PortfolioData } from "./data";

/**
 * Member portfolios at <username>.shakilxvs.com. Exported from src/lib/db/schema for drizzle-kit.
 * Relative imports: drizzle-kit doesn't read tsconfig aliases.
 */
export const portfolios = pgTable(
  "portfolios",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** The owner. One portfolio per account. */
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The member's team profile, if any (for the /team link both ways). */
    personId: uuid("person_id").references(() => people.id, { onDelete: "set null" }),
    username: text("username").notNull(),
    data: jsonb("data").$type<PortfolioData>().notNull(),
    published: boolean("published").notNull().default(false),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    /** Set by the owner (admin) to take a page down. A disabled page is a 404 whatever `published` says. */
    disabledAt: timestamp("disabled_at", { withTimezone: true }),
    disabledReason: text("disabled_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex("portfolios_user_key").on(t.userId),
    uniqueIndex("portfolios_username_key").on(t.username),
    index("portfolios_person_idx").on(t.personId),
  ],
);

/**
 * Privacy-friendly counts: one row per portfolio, day, kind ("view" or "click") and target
 * (the link id for clicks, "" for views). No IP, cookie or user agent is stored.
 */
export const portfolioStats = pgTable(
  "portfolio_stats",
  {
    portfolioId: uuid("portfolio_id")
      .notNull()
      .references(() => portfolios.id, { onDelete: "cascade" }),
    day: date("day", { mode: "string" }).notNull(),
    kind: text("kind").notNull(),
    target: text("target").notNull().default(""),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.portfolioId, t.day, t.kind, t.target] }), index("portfolio_stats_day_idx").on(t.day)],
);

