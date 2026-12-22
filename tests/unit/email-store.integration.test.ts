import { beforeAll, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { createEmailSender, type OutgoingEmail, type SendEmailInput } from "@/modules/email/send";
import { emailLog, emailQueue, emailStatusEnum } from "@/modules/email/schema";
import { createDbEmailStore, type EmailStore } from "@/modules/email/store";

// The email tables have no committed migration yet (the lead generates one after merging), so
// this test builds them from the Drizzle schema in memory and runs the real store against PGlite.
let db: Db;
let store: EmailStore;

beforeAll(async () => {
  const { generateDrizzleJson, generateMigration } = await import("drizzle-kit/api");
  const empty = generateDrizzleJson({}, undefined, undefined, "snake_case");
  const next = generateDrizzleJson({ emailStatusEnum, emailLog, emailQueue }, empty.id, undefined, "snake_case");
  const statements = await generateMigration(empty, next);
  const pg = createPgliteDb();
  for (const statement of statements) await pg.client.exec(statement);
  db = pg.db;
  store = createDbEmailStore(db);
});

describe("Drizzle email store", () => {
  it("logs, dedupes, queues, drains and applies webhook events", async () => {
    let clock = new Date();
    const sent: OutgoingEmail[] = [];
    const sender = createEmailSender({
      apiKey: "re_test",
      from: "shakilxvs <hey@shakilxvs.com>",
      hashKey: "k".repeat(40),
      store,
      now: () => clock,
      dailyLimit: 2,
      criticalReserve: 0,
      logger: { info: () => {}, warn: () => {} },
      transport: async (email) => {
        sent.push(email);
        return { id: `re_${sent.length}` };
      },
    });
    const note = (n: number): SendEmailInput => ({
      template: "announcement",
      to: "client@example.com",
      props: { heading: `N${n}`, preview: "p", paragraphs: ["x"] },
    });

    expect(await sender.send(note(1))).toEqual({ status: "sent", id: "re_1" });
    expect(await sender.send(note(1))).toEqual({ status: "duplicate", id: "re_1" });
    expect(await sender.send(note(2))).toEqual({ status: "sent", id: "re_2" });
    expect(await sender.send(note(3))).toEqual({ status: "queued" });

    const rows = await db.select().from(emailLog);
    expect(rows.map((r) => r.status).sort()).toEqual(["queued", "sent", "sent"]);
    expect(JSON.stringify(rows)).not.toContain("client@example.com");
    expect(rows.every((r) => r.toDomain === "example.com" && /^[0-9a-f]{64}$/.test(r.toHash))).toBe(true);
    expect(await db.select().from(emailQueue)).toHaveLength(1);

    clock = new Date(clock.getTime() + 25 * 60 * 60 * 1000);
    expect(await sender.drainQueue()).toEqual({ sent: 1, failed: 0, waiting: 0, suppressed: 0 });
    expect(await db.select().from(emailQueue)).toHaveLength(0);

    const row = await store.findByProviderId("re_3");
    expect(row?.status).toBe("sent");
    const event = { id: "msg_1", type: "email.delivered", at: new Date().toISOString() };
    expect(await store.applyEvent(row!.id, "delivered", event)).toBe(true);
    expect(await store.applyEvent(row!.id, "delivered", event)).toBe(false);
    const after = await store.findByProviderId("re_3");
    expect(after).toMatchObject({ status: "delivered", events: [event] });
  });
});
