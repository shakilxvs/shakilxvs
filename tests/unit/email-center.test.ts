import { describe, expect, it, vi } from "vitest";
import { filterRecipients, type Candidate } from "@/modules/email/audiences";
import { hashRecipient } from "@/modules/email/privacy";
import type { SuppressionReason } from "@/modules/email/schema";
import { createEmailSender, suppressionBlocks, type OutgoingEmail, type SendEmailInput } from "@/modules/email/send";
import { createMemoryEmailStore } from "@/modules/email/store";
import { createConfirmToken, createUnsubscribeToken, hashConfirmToken, testRecipient, verifyUnsubscribeToken } from "@/modules/email/tokens";
import { suppressionFromEvent } from "@/modules/email/webhook";

const KEY = "k".repeat(40);
const SECRET = "s".repeat(40);
const quiet = { info: () => {}, warn: () => {} };

function sender(opts: { suppressed?: Map<string, SuppressionReason>; clock?: () => Date; daily?: number; reserve?: number; broadcast?: number; monthly?: number } = {}) {
  const now = opts.clock ?? (() => new Date("2026-12-22T09:00:00Z"));
  const sent: OutgoingEmail[] = [];
  const transport = vi.fn(async (e: OutgoingEmail) => {
    sent.push(e);
    return { id: `re_${sent.length}` };
  });
  const mem = createMemoryEmailStore(now);
  const s = createEmailSender({
    from: "shakilxvs <hey@shakilxvs.com>",
    hashKey: KEY,
    store: mem.store,
    transport,
    now,
    logger: quiet,
    dailyLimit: opts.daily ?? 100,
    criticalReserve: opts.reserve ?? 10,
    broadcastDailyLimit: opts.broadcast,
    monthlyLimit: opts.monthly,
    suppression: async (hash) => opts.suppressed?.get(hash) ?? null,
  });
  return { s, sent, ...mem };
}

const note = (to: string, n = 1, tags?: Record<string, string>): SendEmailInput => ({
  template: "announcement",
  to,
  props: { heading: `News ${n}`, preview: "p", markdown: "Hello" },
  tags,
});
const broadcastMail = (to: string, id = "b1") => note(to, 1, { broadcast: id, kind: "broadcast" });
const signIn = (to: string): SendEmailInput => ({ template: "magic-link", to, props: { url: "https://shakilxvs.com/v?t=1", expiresInMinutes: 10 } });

describe("suppression policy", () => {
  it("never blocks critical mail, blocks broadcasts on unsubscribe only, and everything else on hard reasons", () => {
    for (const reason of ["bounced", "complained", "unsubscribed", "manual"] as const) {
      expect(suppressionBlocks(reason, { critical: true, broadcast: false })).toBe(false);
      expect(suppressionBlocks(reason, { critical: false, broadcast: true })).toBe(true);
      expect(suppressionBlocks(reason, { critical: false, broadcast: false })).toBe(reason !== "unsubscribed");
    }
    expect(suppressionBlocks(null, { critical: false, broadcast: true })).toBe(false);
  });

  it("send() skips suppressed addresses and logs why, without the address", async () => {
    const bad = "bounced@example.com";
    const { s, sent, logs } = sender({ suppressed: new Map([[hashRecipient(bad, KEY), "bounced"]]) });
    expect(await s.send(note(bad))).toEqual({ status: "suppressed", reason: "bounced" });
    expect(sent).toHaveLength(0);
    expect(logs[0]).toMatchObject({ status: "suppressed", error: "bounced", toDomain: "example.com" });
    expect(JSON.stringify(logs)).not.toContain(bad);
    // A sign-in link still goes: never lock someone out.
    expect((await s.send(signIn(bad))).status).toBe("sent");
  });

  it("an unsubscribe stops broadcasts but not one-to-one mail", async () => {
    const who = "left@example.com";
    const { s } = sender({ suppressed: new Map([[hashRecipient(who, KEY), "unsubscribed"]]) });
    expect(await s.enqueue(broadcastMail(who))).toBe("suppressed");
    expect((await s.send(note(who, 2))).status).toBe("sent");
  });

  it("broadcasts fail closed when the suppression list can't be read", async () => {
    const mem = createMemoryEmailStore();
    const s = createEmailSender({
      from: "shakilxvs <hey@shakilxvs.com>",
      hashKey: KEY,
      store: mem.store,
      transport: async () => ({ id: "re_1" }),
      logger: quiet,
      suppression: async () => {
        throw new Error("relation does not exist");
      },
    });
    expect(await s.enqueue(broadcastMail("a@example.com"))).toBe("suppressed");
    expect((await s.send(note("a@example.com"))).status).toBe("sent");
  });

  it("the drain re-checks suppression at send time and drops the queued copy", async () => {
    const who = "late@example.com";
    const suppressed = new Map<string, SuppressionReason>();
    const { s, sent, queue, logs } = sender({ suppressed });
    expect(await s.enqueue(broadcastMail(who))).toBe("queued");
    expect(queue).toHaveLength(1);
    suppressed.set(hashRecipient(who, KEY), "unsubscribed");
    expect(await s.drainQueue()).toEqual({ sent: 0, failed: 0, waiting: 0, suppressed: 1 });
    expect(sent).toHaveLength(0);
    expect(queue).toHaveLength(0);
    expect(logs[0]).toMatchObject({ status: "suppressed", error: "unsubscribed" });
  });
});

describe("throttling", () => {
  it("enqueue never sends; the drain sends broadcasts only up to their own daily share", async () => {
    const { s, sent, queue } = sender({ daily: 10, reserve: 2, broadcast: 3 });
    for (let i = 0; i < 5; i++) expect(await s.enqueue(broadcastMail(`r${i}@example.com`))).toBe("queued");
    expect(sent).toHaveLength(0);
    expect(await s.drainQueue()).toEqual({ sent: 3, failed: 0, waiting: 2, suppressed: 0 });
    expect(queue).toHaveLength(2);
    // Transactional mail still has room after the broadcast share is used.
    expect((await s.send(note("client@example.com"))).status).toBe("sent");
  });

  it("the broadcast share can never eat the critical reserve", async () => {
    const { s } = sender({ daily: 5, reserve: 2, broadcast: 60 });
    for (let i = 0; i < 6; i++) await s.enqueue(broadcastMail(`r${i}@example.com`));
    expect((await s.drainQueue()).sent).toBe(3);
  });

  it("stops non-critical mail at the monthly cap but lets sign-in through", async () => {
    const { s } = sender({ monthly: 2 });
    expect((await s.send(note("a@example.com", 1))).status).toBe("sent");
    expect((await s.send(note("a@example.com", 2))).status).toBe("sent");
    expect(await s.send(note("a@example.com", 3))).toEqual({ status: "queued" });
    expect((await s.send(signIn("a@example.com"))).status).toBe("sent");
  });

  it("enqueue dedupes on the idempotency key", async () => {
    const { s } = sender();
    const mail = { ...broadcastMail("x@example.com"), idempotencyKey: "broadcast/b1/abc" };
    expect(await s.enqueue(mail)).toBe("queued");
    expect(await s.enqueue(mail)).toBe("duplicate");
  });

  it("passes List-Unsubscribe headers through to the transport", async () => {
    const { s, sent } = sender();
    await s.enqueue({ ...broadcastMail("x@example.com"), headers: { "List-Unsubscribe": "<https://shakilxvs.com/api/email/unsubscribe?t=x>", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } });
    await s.drainQueue();
    expect(sent[0]?.headers).toMatchObject({ "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" });
  });
});

describe("audiences (consent and suppression)", () => {
  const c = (email: string, audience: Candidate["audience"] = "subscribers"): Candidate => ({ email, name: "", audience });

  it("normalises, de-duplicates across audiences and drops every suppressed address", () => {
    const suppressed = new Map<string, SuppressionReason>([
      [hashRecipient("gone@example.com", KEY), "unsubscribed"],
      [hashRecipient("bad@example.com", KEY), "bounced"],
    ]);
    const r = filterRecipients(
      [c("Ana@Example.com"), c("ana@example.com", "inquiries"), c("gone@example.com"), c("BAD@example.com", "team"), c("not-an-address")],
      KEY,
      suppressed,
    );
    expect(r.recipients.map((x) => [x.email, x.audience])).toEqual([["ana@example.com", "subscribers"]]);
    expect(r.duplicates).toBe(1);
    expect(r.suppressed).toBe(2);
  });
});

describe("unsubscribe token", () => {
  const hash = hashRecipient("reader@example.com", KEY);

  it("round-trips the hash and domain, never the address", () => {
    const t = createUnsubscribeToken(hash, "example.com", SECRET);
    expect(t).not.toContain("reader");
    expect(verifyUnsubscribeToken(t, SECRET)).toEqual({ addressHash: hash, domain: "example.com" });
  });

  it("rejects tampering, forgery and the wrong secret", () => {
    const t = createUnsubscribeToken(hash, "example.com", SECRET);
    const other = hashRecipient("victim@example.com", KEY);
    expect(verifyUnsubscribeToken(t.replace(hash, other), SECRET)).toBeNull();
    expect(verifyUnsubscribeToken(t.replace("example.com", "example.org"), SECRET)).toBeNull();
    expect(verifyUnsubscribeToken(t, "x".repeat(40))).toBeNull();
    const sig = t.split(".").pop()!;
    const flipped = sig[0] === "A" ? `B${sig.slice(1)}` : `A${sig.slice(1)}`;
    expect(verifyUnsubscribeToken(t.slice(0, -sig.length) + flipped, SECRET)).toBeNull();
    for (const junk of ["", null, undefined, "v1", `v2.${hash}.example.com.${sig}`, `${t}.extra`, "x".repeat(500)]) {
      expect(verifyUnsubscribeToken(junk, SECRET)).toBeNull();
    }
  });

  it("refuses to sign something that isn't an address hash", () => {
    expect(() => createUnsubscribeToken("reader@example.com", "example.com", SECRET)).toThrow();
  });

  it("confirm tokens are random and stored only as a hash", () => {
    const a = createConfirmToken();
    const b = createConfirmToken();
    expect(a.token).not.toBe(b.token);
    expect(a.hash).toBe(hashConfirmToken(a.token));
    expect(a.hash).not.toContain(a.token);
  });
});

describe("test sends", () => {
  it("only go to an address on ADMIN_EMAILS", () => {
    const admins = ["hey@shakilxvs.com", "Owner@Example.com"];
    expect(testRecipient("hey@shakilxvs.com", admins)).toBe("hey@shakilxvs.com");
    expect(testRecipient(" owner@example.COM ", admins)).toBe("owner@example.com");
    expect(testRecipient("someone@else.com", admins)).toBeNull();
    expect(testRecipient("", admins)).toBeNull();
    expect(testRecipient("hey@shakilxvs.com", [])).toBeNull();
  });
});

describe("webhook → suppressions", () => {
  it("suppresses hard bounces and complaints, not soft bounces or deliveries", () => {
    const to = ["x@example.com"];
    expect(suppressionFromEvent({ type: "email.bounced", data: { to, bounce: { type: "Permanent" } } })).toEqual({ reason: "bounced", addresses: to });
    expect(suppressionFromEvent({ type: "email.bounced", data: { to } })).toEqual({ reason: "bounced", addresses: to });
    expect(suppressionFromEvent({ type: "email.bounced", data: { to, bounce: { type: "Transient" } } })).toBeNull();
    expect(suppressionFromEvent({ type: "email.complained", data: { to: "x@example.com" } })).toEqual({ reason: "complained", addresses: to });
    expect(suppressionFromEvent({ type: "email.delivered", data: { to } })).toBeNull();
    expect(suppressionFromEvent({ type: "email.bounced", data: { to: [] } })).toBeNull();
  });
});
