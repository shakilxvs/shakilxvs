import { and, desc, eq, gte, lt, sql } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { dhakaDay } from "@/lib/format";
import { DEFAULT_COPY, resolveCopy, type AssistantCopy } from "./copy";
import { NO_EXCLUDE, resolveExclude, type AssistantExclude } from "./exclude";
import { assistantConversations, assistantSettings, assistantUsage, type AssistantTurn } from "./schema";

/**
 * Database side of the assistant: settings, the daily cap and usage counters, and the
 * conversation log. Plain functions taking a Db, so they are tested on PGlite.
 */

export type AssistantSettings = {
  enabled: boolean;
  dailyCap: number;
  maxOutputTokens: number;
  logConversations: boolean;
  retentionDays: number;
  copy: AssistantCopy;
  /** Content types and pages the assistant may not answer from. */
  exclude: AssistantExclude;
};

/** The switches the settings form edits (the text and the exclusions have their own forms). */
export type AssistantSwitches = Omit<AssistantSettings, "copy" | "exclude">;

export const DEFAULT_SETTINGS: AssistantSettings = {
  enabled: true,
  dailyCap: 150,
  maxOutputTokens: 400,
  logConversations: true,
  retentionDays: 30,
  copy: DEFAULT_COPY,
  exclude: NO_EXCLUDE,
};

/** Bounds the admin form also enforces. The cap never goes above what the free tiers cover. */
export const LIMITS = {
  dailyCap: { min: 0, max: 500 },
  maxOutputTokens: { min: 100, max: 800 },
  retentionDays: { min: 1, max: 90 },
} as const;


export async function getAssistantSettings(db: Db): Promise<AssistantSettings> {
  const [row] = await db.select().from(assistantSettings).where(eq(assistantSettings.id, 1)).limit(1);
  if (!row) return { ...DEFAULT_SETTINGS };
  return {
    enabled: row.enabled,
    dailyCap: row.dailyCap,
    maxOutputTokens: row.maxOutputTokens,
    logConversations: row.logConversations,
    retentionDays: row.retentionDays,
    copy: resolveCopy(row.copy),
    exclude: resolveExclude(row.exclude),
  };
}

export async function saveAssistantSettings(db: Db, input: AssistantSwitches, actorId: string | null) {
  // Only the switches: the text is saved by saveAssistantCopy.
  const { enabled, dailyCap, maxOutputTokens, logConversations, retentionDays } = input;
  const values = { enabled, dailyCap, maxOutputTokens, logConversations, retentionDays };
  await db
    .insert(assistantSettings)
    .values({ id: 1, ...values, updatedBy: actorId })
    .onConflictDoUpdate({ target: assistantSettings.id, set: { ...values, updatedBy: actorId, updatedAt: new Date() } });
}

/** Saves the widget text in full (pass DEFAULT_COPY to reset). */
export async function saveAssistantCopy(db: Db, copy: AssistantCopy, actorId: string | null) {
  const value = copy as unknown as Record<string, unknown>;
  await db
    .insert(assistantSettings)
    .values({ id: 1, copy: value, updatedBy: actorId })
    .onConflictDoUpdate({ target: assistantSettings.id, set: { copy: value, updatedBy: actorId, updatedAt: new Date() } });
}

/** Saves what the assistant may not use (pass NO_EXCLUDE to allow everything). */
export async function saveAssistantExclude(db: Db, exclude: AssistantExclude, actorId: string | null) {
  const value = resolveExclude(exclude) as unknown as Record<string, unknown>;
  await db
    .insert(assistantSettings)
    .values({ id: 1, exclude: value, updatedBy: actorId })
    .onConflictDoUpdate({ target: assistantSettings.id, set: { exclude: value, updatedBy: actorId, updatedAt: new Date() } });
}

/**
 * Takes one model answer from today's cap, atomically across instances. Returns false (and
 * takes nothing) once `llm_answers` has reached `cap`: the caller answers from site search.
 */
export async function reserveModelAnswer(db: Db, cap: number, now = new Date()): Promise<boolean> {
  if (cap <= 0) return false;
  const day = dhakaDay(now);
  const rows = await db
    .insert(assistantUsage)
    .values({ day, llmAnswers: 1 })
    .onConflictDoUpdate({
      target: assistantUsage.day,
      set: { llmAnswers: sql`${assistantUsage.llmAnswers} + 1` },
      setWhere: sql`${assistantUsage.llmAnswers} < ${cap}`,
    })
    .returning({ n: assistantUsage.llmAnswers });
  return rows.length > 0;
}

export type UsageEvent =
  | { kind: "fallback" }
  | { kind: "lead" }
  | { kind: "tokens"; input: number; output: number }
  | { kind: "error"; reason: string };

/** Adds to today's counters. Never throws: counters must not break an answer. */
export async function recordUsage(db: Db, ev: UsageEvent, now = new Date()): Promise<void> {
  const day = dhakaDay(now);
  const t = assistantUsage;
  const base = { day };
  try {
    if (ev.kind === "fallback")
      await db.insert(t).values({ ...base, fallbackAnswers: 1 }).onConflictDoUpdate({ target: t.day, set: { fallbackAnswers: sql`${t.fallbackAnswers} + 1` } });
    else if (ev.kind === "lead")
      await db.insert(t).values({ ...base, leads: 1 }).onConflictDoUpdate({ target: t.day, set: { leads: sql`${t.leads} + 1` } });
    else if (ev.kind === "tokens") {
      const input = Math.max(0, Math.round(ev.input || 0));
      const output = Math.max(0, Math.round(ev.output || 0));
      await db
        .insert(t)
        .values({ ...base, inputTokens: input, outputTokens: output })
        .onConflictDoUpdate({ target: t.day, set: { inputTokens: sql`${t.inputTokens} + ${input}`, outputTokens: sql`${t.outputTokens} + ${output}` } });
    } else {
      const reason = ev.reason.slice(0, 120);
      await db
        .insert(t)
        .values({ ...base, llmErrors: 1, lastError: reason, lastErrorAt: now })
        .onConflictDoUpdate({ target: t.day, set: { llmErrors: sql`${t.llmErrors} + 1`, lastError: reason, lastErrorAt: now } });
    }
  } catch (err) {
    console.error(JSON.stringify({ event: "assistant.usage_failed", kind: ev.kind, code: (err as { code?: string })?.code ?? null }));
  }
}

export type UsageRow = typeof assistantUsage.$inferSelect;

/** The last `days` days, newest first (days without traffic are absent). */
export async function listUsage(db: Db, days = 14, now = new Date()): Promise<UsageRow[]> {
  const from = dhakaDay(new Date(now.getTime() - (days - 1) * 86400_000));
  return db.select().from(assistantUsage).where(gte(assistantUsage.day, from)).orderBy(desc(assistantUsage.day));
}

const MAX_TURNS = 40;
const MAX_TURN_CHARS = 2000;

/**
 * Appends turns to a conversation (created on first use) and purges logs older than the
 * retention window. The IP is stored only as `ipHash`. Turns are clipped in count and length.
 */
export async function appendTurns(
  db: Db,
  opts: { id: string; ipHash: string; turns: AssistantTurn[]; retentionDays: number; leadRef?: string },
  now = new Date(),
): Promise<void> {
  const clipped = opts.turns.map((t) => ({ ...t, content: t.content.slice(0, MAX_TURN_CHARS) }));
  const c = assistantConversations;
  await db
    .insert(c)
    .values({
      id: opts.id,
      ipHash: opts.ipHash,
      turns: clipped.slice(-MAX_TURNS),
      turnCount: clipped.length,
      leadRef: opts.leadRef ?? null,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: c.id,
      set: {
        // Keep the newest MAX_TURNS turns.
        turns: sql`(SELECT COALESCE(jsonb_agg(e ORDER BY n), '[]'::jsonb) FROM (
          SELECT e, n FROM jsonb_array_elements(${c.turns} || ${JSON.stringify(clipped)}::jsonb) WITH ORDINALITY AS x(e, n)
          ORDER BY n DESC LIMIT ${MAX_TURNS}) s)`,
        turnCount: sql`${c.turnCount} + ${clipped.length}`,
        leadRef: opts.leadRef ? opts.leadRef : sql`${c.leadRef}`,
        updatedAt: now,
      },
    });
  await purgeConversations(db, opts.retentionDays, now);
}

/** Marks an existing conversation with the inquiry ref of its lead (no-op when not logged). */
export async function setLeadRef(db: Db, id: string, leadRef: string) {
  await db.update(assistantConversations).set({ leadRef }).where(eq(assistantConversations.id, id));
}

export async function purgeConversations(db: Db, retentionDays: number, now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - retentionDays * 86400_000);
  const rows = await db.delete(assistantConversations).where(lt(assistantConversations.updatedAt, cutoff)).returning({ id: assistantConversations.id });
  return rows.length;
}

export type ConversationRow = typeof assistantConversations.$inferSelect;

export async function listConversations(db: Db, opts: { limit?: number; leadsOnly?: boolean } = {}): Promise<ConversationRow[]> {
  const where = opts.leadsOnly ? sql`${assistantConversations.leadRef} IS NOT NULL` : undefined;
  return db
    .select()
    .from(assistantConversations)
    .where(where)
    .orderBy(desc(assistantConversations.updatedAt))
    .limit(opts.limit ?? 50);
}

export async function getConversation(db: Db, id: string): Promise<ConversationRow | null> {
  const [row] = await db.select().from(assistantConversations).where(eq(assistantConversations.id, id)).limit(1);
  return row ?? null;
}

export async function deleteConversation(db: Db, id: string): Promise<boolean> {
  const rows = await db.delete(assistantConversations).where(eq(assistantConversations.id, id)).returning({ id: assistantConversations.id });
  return rows.length > 0;
}

export async function deleteAllConversations(db: Db): Promise<number> {
  const rows = await db.delete(assistantConversations).where(and(sql`true`)).returning({ id: assistantConversations.id });
  return rows.length;
}
