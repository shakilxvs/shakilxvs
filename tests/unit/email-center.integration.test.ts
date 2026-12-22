import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { auditLog, roles, users } from "@/lib/db/schema";
import { resolveAudiences } from "@/modules/email/audiences";
import { BroadcastError, cancelBroadcast, queueBroadcast, saveBroadcastDraft, type Actor } from "@/modules/email/broadcasts";
import { hashRecipient } from "@/modules/email/privacy";
import { broadcasts, emailLog, emailQueue, emailSuppressions, subscribers } from "@/modules/email/schema";
import { createEmailSender } from "@/modules/email/send";
import { createDbEmailStore } from "@/modules/email/store";
import { confirmSubscription, requestSubscription, unsubscribeHash } from "@/modules/email/subscribers";
import { lookupSuppression, suppressAddress } from "@/modules/email/suppressions";
import { verifyUnsubscribeToken } from "@/modules/email/tokens";

// Real Postgres (in-memory PGlite) with the generated migrations.
const KEY = "k".repeat(40);
let db: Db;
let admin: Actor;

beforeAll(async () => {
  const pg = createPgliteDb();
  await migratePglite(pg.client);
  db = pg.db;
  const [owner] = await db.insert(users).values({ name: "Owner", email: "owner@example.com", twoFactorEnabled: true }).returning();
  await db.insert(roles).values({ userId: owner.id, role: "admin" });
  admin = { db, actorId: owner.id, ip: "127.0.0.1", userAgent: "vitest" };
});

const inAudience = async (email: string) =>
  (await resolveAudiences(db, ["subscribers", "inquiries"], KEY)).recipients.some((r) => r.email === email);

async function subscribe(email: string, source: "footer" | "inquiry" = "footer", at = new Date()) {
  const r = await requestSubscription(db, KEY, { email, source }, at);
  if (r.kind !== "confirm") throw new Error("expected a confirm token");
  return r;
}

describe("double opt-in", () => {
  it("only confirmed subscribers reach an audience", async () => {
    const email = "nadia@example.com";
    const r = await subscribe(email);
    expect(await inAudience(email)).toBe(false);
    const [row] = await db.select().from(subscribers).where(eq(subscribers.id, r.id));
    expect(row.status).toBe("pending");
    expect(row.confirmTokenHash).not.toBe(r.token); // only the hash is stored

    expect(await confirmSubscription(db, "nope")).toEqual({ ok: false, reason: "invalid" });
    expect((await confirmSubscription(db, r.token)).ok).toBe(true);
    expect(await inAudience(email)).toBe(true);
    // Single use.
    expect(await confirmSubscription(db, r.token)).toEqual({ ok: false, reason: "invalid" });
    // Asking again once confirmed sends nothing.
    expect((await requestSubscription(db, KEY, { email: "NADIA@example.com", source: "footer" })).kind).toBe("noop");
  });

  it("confirm links expire", async () => {
    const r = await subscribe("late@example.com", "footer", new Date("2026-01-01T00:00:00Z"));
    expect(await confirmSubscription(db, r.token, new Date("2026-01-09T00:00:00Z"))).toEqual({ ok: false, reason: "expired" });
  });

  it("unsubscribing removes them; signing up again lifts only that suppression", async () => {
    const email = "tom@example.com";
    await confirmSubscription(db, (await subscribe(email, "inquiry")).token);
    const hash = hashRecipient(email, KEY);
    await unsubscribeHash(db, hash, "example.com");
    expect(await inAudience(email)).toBe(false);
    expect(await lookupSuppression(db, hash)).toBe("unsubscribed");

    await confirmSubscription(db, (await subscribe(email, "inquiry", new Date(Date.now() + 60 * 60 * 1000))).token);
    expect(await lookupSuppression(db, hash)).toBeNull();
    expect(await inAudience(email)).toBe(true);
  });

  it("a bounce stays in force even after the person re-confirms", async () => {
    const email = "bouncy@example.com";
    await confirmSubscription(db, (await subscribe(email)).token);
    await suppressAddress(db, KEY, { address: email, reason: "bounced", note: "email.bounced" });
    // A later unsubscribe never weakens it.
    await unsubscribeHash(db, hashRecipient(email, KEY), "example.com");
    expect(await lookupSuppression(db, hashRecipient(email, KEY))).toBe("bounced");
    await confirmSubscription(db, (await subscribe(email, "footer", new Date(Date.now() + 60 * 60 * 1000))).token);
    expect(await lookupSuppression(db, hashRecipient(email, KEY))).toBe("bounced");
    expect(await inAudience(email)).toBe(false);
  });
});

describe("broadcasts", () => {
  it("queue one email per consented recipient with a working unsubscribe link, and cancel cleanly", async () => {
    await confirmSubscription(db, (await subscribe("aiko@example.com")).token);
    await subscribe("pending-only@example.com"); // never confirmed: must not be mailed

    const sent: string[] = [];
    const sender = createEmailSender({
      from: "shakilxvs <hey@shakilxvs.com>",
      hashKey: KEY,
      store: createDbEmailStore(db),
      transport: async (e) => {
        sent.push(...e.to);
        return { id: `re_${sent.length}` };
      },
      logger: { info: () => {}, warn: () => {} },
      suppression: (h) => lookupSuppression(db, h),
    });
    const id = await saveBroadcastDraft(admin, undefined, {
      subject: "Studio news",
      preview: "",
      bodyMarkdown: "We shipped **something**.",
      ctaLabel: "",
      ctaUrl: "",
      audiences: ["subscribers"],
    });
    const deps = { sender, secret: KEY, origin: "https://shakilxvs.com", replyTo: "hey@shakilxvs.com" };
    const r = await queueBroadcast(admin, id, deps);
    expect(sent).toEqual([]); // nothing goes out directly

    const queued = await db.select().from(emailQueue);
    const mine = queued.filter((q) => q.payload.tags?.broadcast === id);
    const to = mine.map((q) => q.toAddress).sort();
    expect(to).toContain("aiko@example.com");
    expect(to).toContain("nadia@example.com");
    expect(to).not.toContain("pending-only@example.com");
    expect(to).not.toContain("bouncy@example.com");
    expect(r.queued).toBe(mine.length);

    const q = mine.find((x) => x.toAddress === "aiko@example.com")!;
    const link = String((q.payload.props as { unsubscribeUrl?: string }).unsubscribeUrl);
    const token = new URL(link).searchParams.get("t");
    expect(verifyUnsubscribeToken(token, KEY)).toEqual({ addressHash: hashRecipient("aiko@example.com", KEY), domain: "example.com" });
    expect(q.payload.headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");

    // A second click can't queue it twice, and a sent broadcast can't be edited.
    await expect(queueBroadcast(admin, id, deps)).rejects.toBeInstanceOf(BroadcastError);
    await expect(
      saveBroadcastDraft(admin, id, { subject: "x", preview: "", bodyMarkdown: "x", ctaLabel: "", ctaUrl: "", audiences: ["team"] }),
    ).rejects.toBeInstanceOf(BroadcastError);

    // Someone unsubscribes before the drain: the drain drops their copy.
    await unsubscribeHash(db, hashRecipient("nadia@example.com", KEY), "example.com");
    const drained = await sender.drainQueue();
    expect(drained.suppressed).toBeGreaterThanOrEqual(1);
    expect(sent).toContain("aiko@example.com");
    expect(sent).not.toContain("nadia@example.com");

    const removed = await cancelBroadcast(admin, id);
    expect(removed).toBe(0);
    const [b] = await db.select().from(broadcasts).where(eq(broadcasts.id, id));
    expect(b.status).toBe("cancelled");

    const actions = (await db.select().from(auditLog).where(eq(auditLog.entityId, id))).map((a) => a.action).sort();
    expect(actions).toEqual(["broadcast.cancel", "broadcast.create", "broadcast.queue"]);
    // Nothing in the log or audit carries an address.
    const logs = await db.select().from(emailLog);
    expect(JSON.stringify(logs)).not.toMatch(/aiko@|nadia@/);
    expect(JSON.stringify(await db.select().from(auditLog))).not.toMatch(/aiko@|nadia@/);
    expect(await db.select().from(emailSuppressions)).not.toHaveLength(0);
  });
});
