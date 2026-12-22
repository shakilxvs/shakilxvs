import { sql } from "drizzle-orm";
import { boolean, check, date, index, integer, jsonb, pgTable, smallint, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "../../lib/db/schema/auth";

/**
 * Site assistant (Phase 10). Three small tables:
 * - assistant_settings: one row, the owner's switches (on/off, daily cap, answer length, log retention)
 *   and the widget's editable text.
 * - assistant_usage: one row per day (Asia/Dhaka). The daily cap is enforced here with one
 *   atomic upsert, so every instance shares it and the free provider quota is never exceeded.
 * - assistant_conversations: an opt-out log for the owner, keyed by an anonymous session id,
 *   with a salted IP hash (never the IP). Purged after `retention_days`; deletable in admin.
 */

export const assistantSettings = pgTable(
  "assistant_settings",
  {
    /** Always 1: a single row. */
    id: smallint("id").primaryKey().default(1),
    enabled: boolean("enabled").notNull().default(true),
    /** Most model answers per day (all visitors together). Past it the assistant answers with links only. */
    dailyCap: integer("daily_cap").notNull().default(150),
    /** Upper bound on the length of one model answer. */
    maxOutputTokens: integer("max_output_tokens").notNull().default(400),
    /** Keep conversation logs at all. Off: nothing is stored beyond the daily counters. */
    logConversations: boolean("log_conversations").notNull().default(true),
    retentionDays: integer("retention_days").notNull().default(30),
    /**
     * Visitor-facing text, the model's tone block and the widget accent (D-022: editable in
     * admin). Partial JSON: missing or invalid fields fall back to DEFAULT_COPY in ./copy.ts.
     */
    copy: jsonb("copy").$type<Record<string, unknown>>().notNull().default({}),
    /**
     * What the assistant may not answer from: whole content types (`kinds`) and single pages by
     * path (`urls`). Empty = everything public (src/modules/assistant/exclude.ts).
     */
    exclude: jsonb("exclude").$type<Record<string, unknown>>().notNull().default({}),
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [check("assistant_settings_single_row", sql`${t.id} = 1`)],
);

export const assistantUsage = pgTable("assistant_usage", {
  /** Calendar day in Asia/Dhaka. */
  day: date("day").primaryKey(),
  /** Model answers started (each one took a slot under the daily cap). */
  llmAnswers: integer("llm_answers").notNull().default(0),
  /** Answers given from site search alone (no model, cap reached, provider down, or off-topic). */
  fallbackAnswers: integer("fallback_answers").notNull().default(0),
  /** Model calls that failed (quota, auth, timeout). */
  llmErrors: integer("llm_errors").notNull().default(0),
  inputTokens: integer("input_tokens").notNull().default(0),
  outputTokens: integer("output_tokens").notNull().default(0),
  leads: integer("leads").notNull().default(0),
  /** Short, secret-free reason of the latest provider error today. */
  lastError: text("last_error"),
  lastErrorAt: timestamp("last_error_at", { withTimezone: true }),
});

export type AssistantTurn = {
  role: "user" | "assistant";
  content: string;
  /** "llm" or "fallback" for assistant turns. */
  mode?: "llm" | "fallback";
  /** Pages linked in the answer. */
  links?: string[];
  at: string;
};

export const assistantConversations = pgTable(
  "assistant_conversations",
  {
    /** The widget's random session id (crypto.randomUUID in the browser). Not linked to any account. */
    id: uuid("id").primaryKey(),
    /** HMAC of the IP with a server secret, truncated: groups abuse without storing the address. */
    ipHash: text("ip_hash").notNull(),
    turns: jsonb("turns").$type<AssistantTurn[]>().notNull().default([]),
    turnCount: integer("turn_count").notNull().default(0),
    /** Inquiry ref when the visitor sent a brief from the widget. */
    leadRef: text("lead_ref"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [index("assistant_conversations_updated_idx").on(t.updatedAt)],
);
