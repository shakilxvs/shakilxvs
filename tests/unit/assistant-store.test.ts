import { randomUUID } from "node:crypto";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { assistantConversations, assistantUsage } from "@/lib/db/schema";
import type { AssistantTurn } from "@/modules/assistant/schema";
import {
  DEFAULT_SETTINGS,
  appendTurns,
  deleteAllConversations,
  deleteConversation,
  getAssistantSettings,
  getConversation,
  listConversations,
  listUsage,
  purgeConversations,
  recordUsage,
  reserveModelAnswer,
  saveAssistantCopy,
  saveAssistantSettings,
  setLeadRef,
} from "@/modules/assistant/store";
import { NO_EXCLUDE } from "@/modules/assistant/exclude";
import { DEFAULT_COPY } from "@/modules/assistant/copy";
import { dhakaDay } from "@/lib/format";

// Real migrations on in-memory Postgres (PGlite).
let db: Db;
beforeAll(async () => {
  const pg = createPgliteDb();
  await migratePglite(pg.client);
  db = pg.db;
});
beforeEach(async () => {
  await db.delete(assistantUsage);
  await db.delete(assistantConversations);
});

const NOW = new Date("2026-12-22T10:00:00Z");
const turn = (role: AssistantTurn["role"], content: string): AssistantTurn => ({ role, content, at: NOW.toISOString() });

describe("settings", () => {
  it("defaults before anything is saved, then round-trips", async () => {
    expect(await getAssistantSettings(db)).toEqual(DEFAULT_SETTINGS);
    const v = { enabled: false, dailyCap: 20, maxOutputTokens: 300, logConversations: false, retentionDays: 7 };
    await saveAssistantSettings(db, v, null);
    expect(await getAssistantSettings(db)).toEqual({ ...v, copy: DEFAULT_COPY, exclude: NO_EXCLUDE });
    await saveAssistantSettings(db, DEFAULT_SETTINGS, null);
  });

  it("saves the text separately; saving the switches leaves it alone", async () => {
    const copy = { ...DEFAULT_COPY, greeting: "Salam! How can we help?", accent: "#0f766e" };
    await saveAssistantCopy(db, copy, null);
    await saveAssistantSettings(db, { ...DEFAULT_SETTINGS, dailyCap: 99 }, null);
    const s = await getAssistantSettings(db);
    expect(s.copy).toEqual(copy);
    expect(s.dailyCap).toBe(99);
    await saveAssistantCopy(db, DEFAULT_COPY, null);
    await saveAssistantSettings(db, DEFAULT_SETTINGS, null);
    expect(await getAssistantSettings(db)).toEqual(DEFAULT_SETTINGS);
  });
});

describe("daily cap", () => {
  it("reserves answers until the cap, then refuses", async () => {
    const got = [];
    for (let i = 0; i < 5; i++) got.push(await reserveModelAnswer(db, 3, NOW));
    expect(got).toEqual([true, true, true, false, false]);
    const [row] = await listUsage(db, 1, NOW);
    expect(row.llmAnswers).toBe(3);
  });

  it("holds under concurrent requests", async () => {
    const got = await Promise.all(Array.from({ length: 12 }, () => reserveModelAnswer(db, 5, NOW)));
    expect(got.filter(Boolean)).toHaveLength(5);
  });

  it("never calls the model with a cap of 0", async () => {
    expect(await reserveModelAnswer(db, 0, NOW)).toBe(false);
    expect(await listUsage(db, 1, NOW)).toEqual([]);
  });

  it("starts again on the next day (Asia/Dhaka)", async () => {
    expect(await reserveModelAnswer(db, 1, NOW)).toBe(true);
    expect(await reserveModelAnswer(db, 1, NOW)).toBe(false);
    // 18:00 UTC is midnight in Dhaka.
    expect(dhakaDay(new Date("2026-12-22T17:59:00Z"))).toBe("2026-12-22");
    expect(dhakaDay(new Date("2026-12-22T18:00:00Z"))).toBe("2026-12-23");
    expect(await reserveModelAnswer(db, 1, new Date("2026-12-22T18:00:00Z"))).toBe(true);
  });
});

describe("usage counters", () => {
  it("adds fallback, lead, token and error events to today's row", async () => {
    await recordUsage(db, { kind: "fallback" }, NOW);
    await recordUsage(db, { kind: "fallback" }, NOW);
    await recordUsage(db, { kind: "lead" }, NOW);
    await recordUsage(db, { kind: "tokens", input: 900, output: 120 }, NOW);
    await recordUsage(db, { kind: "tokens", input: 100, output: 30 }, NOW);
    await recordUsage(db, { kind: "error", reason: "429: the provider's free daily limit is used up" }, NOW);
    const [row] = await listUsage(db, 14, NOW);
    expect(row).toMatchObject({ fallbackAnswers: 2, leads: 1, inputTokens: 1000, outputTokens: 150, llmErrors: 1 });
    expect(row.lastError).toMatch(/^429/);
  });
});

describe("conversation log", () => {
  it("creates, appends, keeps the newest 40 turns and clips long text", async () => {
    const id = randomUUID();
    await appendTurns(db, { id, ipHash: "abc123", turns: [turn("user", "first"), turn("assistant", "x".repeat(5000))], retentionDays: 30 }, NOW);
    for (let i = 0; i < 25; i++)
      await appendTurns(db, { id, ipHash: "abc123", turns: [turn("user", `q${i}`), turn("assistant", `a${i}`)], retentionDays: 30 }, NOW);
    const c = (await getConversation(db, id))!;
    expect(c.turnCount).toBe(52);
    expect(c.turns).toHaveLength(40);
    expect(c.turns.at(-1)!.content).toBe("a24");
    expect(c.turns[0].content).toBe("q5");
    expect(c.ipHash).toBe("abc123");
  });

  it("clips the first turn too", async () => {
    const id = randomUUID();
    await appendTurns(db, { id, ipHash: "h", turns: [turn("user", "y".repeat(5000))], retentionDays: 30 }, NOW);
    expect((await getConversation(db, id))!.turns[0].content).toHaveLength(2000);
  });

  it("purges logs past retention, lists newest first, marks leads and deletes", async () => {
    const old = randomUUID();
    const fresh = randomUUID();
    await appendTurns(db, { id: old, ipHash: "h", turns: [turn("user", "old")], retentionDays: 30 }, new Date("2026-11-01T00:00:00Z"));
    await appendTurns(db, { id: fresh, ipHash: "h", turns: [turn("user", "new")], retentionDays: 30 }, NOW);
    expect(await getConversation(db, old)).toBeNull(); // purged by the second append

    await setLeadRef(db, fresh, "SX-TEST");
    expect((await listConversations(db, { leadsOnly: true })).map((c) => c.id)).toEqual([fresh]);

    // Two days past the real clock: setLeadRef stamps updatedAt with the current time, not NOW.
    expect(await purgeConversations(db, 1, new Date(Date.now() + 2 * 86400_000))).toBe(1);
    await appendTurns(db, { id: fresh, ipHash: "h", turns: [turn("user", "again")], retentionDays: 30 }, NOW);
    expect(await deleteConversation(db, fresh)).toBe(true);
    expect(await deleteConversation(db, fresh)).toBe(false);

    await appendTurns(db, { id: randomUUID(), ipHash: "h", turns: [turn("user", "a")], retentionDays: 30 }, NOW);
    await appendTurns(db, { id: randomUUID(), ipHash: "h", turns: [turn("user", "b")], retentionDays: 30 }, NOW);
    expect(await deleteAllConversations(db)).toBe(2);
  });
});
