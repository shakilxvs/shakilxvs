import { existsSync } from "node:fs";
import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { createEmailSender, EmailInputError, EmailSendError, resendTransport, type OutgoingEmail, type SendEmailInput } from "@/modules/email/send";
import { hashRecipient } from "@/modules/email/privacy";
import { createMemoryEmailStore } from "@/modules/email/store";
import { renderTemplate, TEMPLATE_NAMES, TEMPLATES, type TemplateName } from "@/modules/email/templates";
import { handleResendWebhook, nextStatus, verifySvixSignature } from "@/modules/email/webhook";

const HASH_KEY = "k".repeat(40);
const FROM = "shakilxvs <hey@shakilxvs.com>";

function magicLink(to = "member@example.com", token = "abc"): SendEmailInput {
  return { template: "magic-link", to, props: { url: `https://shakilxvs.com/verify?token=${token}`, expiresInMinutes: 10 } };
}

function announcement(n: number, to = "client@example.com"): SendEmailInput {
  return {
    template: "announcement",
    to,
    props: { heading: `News ${n}`, preview: "p", paragraphs: [`Update ${n}`] },
  };
}

function fakeTransport() {
  const sent: OutgoingEmail[] = [];
  const transport = vi.fn(async (email: OutgoingEmail) => {
    sent.push(email);
    return { id: `re_${sent.length}` };
  });
  return { sent, transport };
}

function silentLogger() {
  const lines: string[] = [];
  return { lines, logger: { info: (l: string) => void lines.push(l), warn: (l: string) => void lines.push(l) } };
}

describe("email templates", () => {
  it("covers every template the brief asks for", () => {
    expect(TEMPLATE_NAMES.sort()).toEqual(
      [
        "announcement",
        "application-alert",
        "application-received",
        "application-status",
        "compose",
        "contact-alert",
        "contact-received",
        "inquiry-alert",
        "inquiry-received",
        "interview-invite",
        "invoice-issued",
        "invoice-reminder",
        "magic-link",
        "offer",
        "password-reset",
        "payment-proof-alert",
        "payment-proof-received",
        "payment-proof-rejected",
        "payment-receipt",
        "portal-invite",
        "profile-approved",
        "profile-approved-alert",
        "profile-review-alert",
        "profile-submitted",
        "review-alert",
        "review-request",
        "security-alert",
        "shop-download-ready",
        "shop-order-alert",
        "shop-order-placed",
        "shop-order-status",
        "subscribe-confirm",
        "team-invite",
        "totp-enabled",
      ].sort(),
    );
  });

  it.each(TEMPLATE_NAMES)("%s renders on-brand HTML and a plain-text version", async (name: TemplateName) => {
    const props = TEMPLATES[name].component.PreviewProps;
    const { subject, html, text } = await renderTemplate(name, props as never);

    expect(html).toContain("#14112B"); // ink text
    expect(html).toContain("background-color:#FFFFFF"); // a plain white page
    expect(html).not.toContain("#FAF8FF"); // no grey canvas
    expect(html).not.toContain("#EFECFB"); // no tinted panels
    expect(html.match(/class="sx-btn"/g)?.length ?? 0).toBeLessThanOrEqual(1); // one button at most
    expect(html.match(/class="sx-hl"/g)?.length ?? 0).toBeLessThanOrEqual(1); // one highlight at most
    // One small drawing at most, and its PNG exists. Letters the owner writes carry none.
    const drawings = [...html.matchAll(/\/email\/illus\/([a-z-]+)\.png/g)].map((m) => m[1]!);
    expect(drawings.length).toBe(/^(announcement|compose)$/.test(name) ? 0 : 1);
    for (const d of drawings) expect(existsSync(`public/email/illus/${d}.png`)).toBe(true);
    expect(html).toContain("https://shakilxvs.com/icons/icon-192.png"); // logo mark
    expect(html).toMatch(/<html[^>]*lang="en"/);
    expect(html.length).toBeLessThan(102 * 1024); // Gmail clips larger messages
    for (const part of [subject, html, text]) expect(part).not.toMatch(/ShakilXVS|SHAKILXVS|ShakilXvs/);
    expect(text).toContain("shakilxvs");
    if (name !== "compose") expect(text).toMatch(/Best regards,\s+Shakil\s+@shakilxvs/);
    expect(text).not.toContain("Shakil Ahmed\n\nshakilxvs");
    expect(text).not.toMatch(/<[a-z]/i);

    expect({ subject, text }).toMatchSnapshot();
  });

  it("picks the drawing that fits: one per security event, a seedling for a declined application", async () => {
    const drawing = (html: string) => /\/email\/illus\/([a-z-]+)\.png/.exec(html)?.[1];
    const base = TEMPLATES["security-alert"].component.PreviewProps;
    for (const [event, want] of [["new-sign-in", "signin"], ["password-changed", "key"], ["totp-disabled", "shield"], ["backup-codes-regenerated", "shield"]] as const) {
      const { html } = await renderTemplate("security-alert", { ...base, event } as never);
      expect(drawing(html)).toBe(want);
    }
    const { html } = await renderTemplate("application-status", { ...TEMPLATES["application-status"].component.PreviewProps, status: "rejected" } as never);
    expect(drawing(html)).toBe("seedling");
  });

  it("escapes user-supplied text", async () => {
    const { html } = await renderTemplate("inquiry-alert", {
      ...TEMPLATES["inquiry-alert"].component.PreviewProps,
      message: "<script>alert(1)</script>",
    });
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;");
  });
});

describe("sendEmail without RESEND_API_KEY", () => {
  it("sends nothing, logs only the template and recipient domain, and succeeds", async () => {
    const { store, logs } = createMemoryEmailStore();
    const { lines, logger } = silentLogger();
    const sender = createEmailSender({ from: FROM, hashKey: HASH_KEY, store, logger });

    const result = await sender.send(magicLink("jane.doe@example.com", "secret-token"));

    expect(result).toEqual({ status: "skipped", reason: "no-api-key" });
    expect(lines).toEqual(["[email] not sent (RESEND_API_KEY unset): template=magic-link to=*@example.com"]);
    const output = lines.join("\n");
    expect(output).not.toContain("jane.doe");
    expect(output).not.toContain("secret-token");

    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ status: "skipped", template: "magic-link", toDomain: "example.com" });
    expect(logs[0].toHash).toBe(hashRecipient("Jane.Doe@example.com", HASH_KEY));
    expect(JSON.stringify(logs)).not.toContain("jane.doe");
  });

  it("prints action links (never the address) only when dev links are on", async () => {
    const { lines, logger } = silentLogger();
    const sender = createEmailSender({ from: FROM, hashKey: HASH_KEY, store: createMemoryEmailStore().store, logger, devLinks: true });
    await sender.send(magicLink("jane.doe@example.com", "dev-token"));
    expect(lines).toContain("[email] dev link: https://shakilxvs.com/verify?token=dev-token");
    expect(lines.join("\n")).not.toContain("jane.doe");
  });

  it("still succeeds when the log tables don't exist yet", async () => {
    const broken = createMemoryEmailStore().store;
    broken.insertLog = async () => {
      throw new Error("relation \"email_log\" does not exist: params member@example.com");
    };
    broken.findActive = broken.insertLog as never;
    const { lines, logger } = silentLogger();
    const sender = createEmailSender({ from: FROM, hashKey: HASH_KEY, store: broken, logger });
    await expect(sender.send(magicLink())).resolves.toMatchObject({ status: "skipped" });
    expect(lines.join("\n")).not.toContain("member@example.com");
  });

  it("rejects malformed addresses", async () => {
    const sender = createEmailSender({ from: FROM, hashKey: HASH_KEY, store: createMemoryEmailStore().store, logger: silentLogger().logger });
    await expect(sender.send(magicLink("not-an-email"))).rejects.toBeInstanceOf(EmailInputError);
    await expect(sender.send({ ...magicLink(), replyTo: "nope" })).rejects.toBeInstanceOf(EmailInputError);
  });
});

describe("sendEmail with a key", () => {
  it("sends from hey@, with reply-to, tags and a stable idempotency key", async () => {
    const { sent, transport } = fakeTransport();
    const { store, logs } = createMemoryEmailStore();
    const sender = createEmailSender({ apiKey: "re_test", from: FROM, hashKey: HASH_KEY, store, transport, logger: silentLogger().logger });

    const result = await sender.send({ ...magicLink(), replyTo: "hey@shakilxvs.com", tags: { flow: "sign in" } });

    expect(result).toEqual({ status: "sent", id: "re_1" });
    expect(sent[0]).toMatchObject({
      from: FROM,
      to: ["member@example.com"],
      replyTo: "hey@shakilxvs.com",
      subject: "Your shakilxvs sign-in link",
    });
    expect(sent[0].tags).toEqual([
      { name: "flow", value: "sign_in" },
      { name: "template", value: "magic-link" },
      { name: "category", value: "auth" },
    ]);
    expect(sent[0].idempotencyKey).toMatch(/^magic-link\/[0-9a-f]{40}$/);
    expect(sent[0].text).toContain("https://shakilxvs.com/verify?token=abc");
    expect(logs[0]).toMatchObject({ status: "sent", providerMessageId: "re_1" });
  });

  it("does not send the same email twice within 24 hours", async () => {
    const { transport } = fakeTransport();
    const sender = createEmailSender({ apiKey: "re_test", from: FROM, hashKey: HASH_KEY, store: createMemoryEmailStore().store, transport, logger: silentLogger().logger });

    expect(await sender.send(magicLink())).toEqual({ status: "sent", id: "re_1" });
    expect(await sender.send(magicLink())).toEqual({ status: "duplicate", id: "re_1" });
    expect(await sender.send(magicLink("member@example.com", "another"))).toEqual({ status: "sent", id: "re_2" });
    expect(await sender.send({ ...magicLink(), idempotencyKey: "custom-1" })).toEqual({ status: "sent", id: "re_3" });
    expect(transport).toHaveBeenCalledTimes(3);
  });

  it("logs failures without personal data and rethrows", async () => {
    const { store, logs } = createMemoryEmailStore();
    const transport = vi.fn(async () => {
      throw new EmailSendError(422, "validation_error");
    });
    const sender = createEmailSender({ apiKey: "re_test", from: FROM, hashKey: HASH_KEY, store, transport, logger: silentLogger().logger });
    await expect(sender.send(magicLink())).rejects.toThrow(/422 validation_error/);
    expect(logs[0]).toMatchObject({ status: "failed", error: "422 validation_error" });
  });
});

describe("daily free-tier guard", () => {
  it("queues past the cap, keeps a reserve for critical mail, and drains the next day", async () => {
    let clock = new Date("2026-12-22T09:00:00Z");
    const now = () => clock;
    const { sent, transport } = fakeTransport();
    const { store, logs, queue } = createMemoryEmailStore(now);
    const sender = createEmailSender({
      apiKey: "re_test",
      from: FROM,
      hashKey: HASH_KEY,
      store,
      transport,
      now,
      dailyLimit: 3,
      criticalReserve: 1,
      logger: silentLogger().logger,
    });

    expect((await sender.send(announcement(1))).status).toBe("sent");
    expect((await sender.send(announcement(2))).status).toBe("sent");
    // 2 sent = cap minus reserve: non-critical mail now queues…
    expect(await sender.send(announcement(3))).toEqual({ status: "queued" });
    // …but a sign-in link can still use the reserve.
    expect((await sender.send(magicLink())).status).toBe("sent");
    // At the hard cap even critical mail queues.
    expect(await sender.send(magicLink("other@example.com"))).toEqual({ status: "queued" });

    expect(sent).toHaveLength(3);
    expect(queue).toHaveLength(2);
    expect(logs.filter((l) => l.status === "queued")).toHaveLength(2);
    // A queued email isn't queued twice.
    expect(await sender.send(announcement(3))).toEqual({ status: "duplicate", id: null });

    // Same day: nothing drains.
    expect(await sender.drainQueue()).toEqual({ sent: 0, failed: 0, waiting: 2, suppressed: 0 });

    // 24 hours later the window has room again.
    clock = new Date("2026-12-23T09:30:00Z");
    expect(await sender.drainQueue()).toEqual({ sent: 2, failed: 0, waiting: 0, suppressed: 0 });
    expect(queue).toHaveLength(0); // address and props are gone once sent
    expect(logs.every((l) => l.status === "sent")).toBe(true);
    expect(sent.slice(3).map((e) => e.subject)).toEqual(["News 3", "Your shakilxvs sign-in link"]);
  });

  it("queues when Resend reports the daily quota is used up", async () => {
    const { store, queue } = createMemoryEmailStore();
    const transport = vi.fn(async () => {
      throw new EmailSendError(429, "daily_quota_exceeded");
    });
    const sender = createEmailSender({ apiKey: "re_test", from: FROM, hashKey: HASH_KEY, store, transport, logger: silentLogger().logger });
    expect(await sender.send(announcement(1))).toEqual({ status: "queued" });
    expect(queue).toHaveLength(1);
  });

  it("retries once after a per-second rate limit", async () => {
    let calls = 0;
    const transport = vi.fn(async () => {
      calls++;
      if (calls === 1) throw new EmailSendError(429, "rate_limit_exceeded");
      return { id: "re_ok" };
    });
    const sender = createEmailSender({
      apiKey: "re_test",
      from: FROM,
      hashKey: HASH_KEY,
      store: createMemoryEmailStore().store,
      transport,
      retryDelayMs: 1,
      logger: silentLogger().logger,
    });
    expect(await sender.send(announcement(1))).toEqual({ status: "sent", id: "re_ok" });
    expect(transport).toHaveBeenCalledTimes(2);
  });
});

describe("resendTransport", () => {
  it("posts to Resend with the idempotency header and snake_case reply_to", async () => {
    const fetchImpl = vi.fn(async () => Response.json({ id: "re_abc" }));
    const send = resendTransport("re_key", fetchImpl as unknown as typeof fetch);
    const email: OutgoingEmail = {
      from: FROM,
      to: ["a@example.com"],
      replyTo: "b@example.com",
      subject: "s",
      html: "<p>h</p>",
      text: "h",
      tags: [{ name: "template", value: "offer" }],
      idempotencyKey: "offer/1",
    };
    await expect(send(email)).resolves.toEqual({ id: "re_abc" });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.headers).toMatchObject({ Authorization: "Bearer re_key", "Idempotency-Key": "offer/1" });
    expect(JSON.parse(init.body as string)).toMatchObject({ to: ["a@example.com"], reply_to: "b@example.com" });
  });

  it("turns error responses into EmailSendError with Resend's error name", async () => {
    const fetchImpl = async () => Response.json({ name: "daily_quota_exceeded", message: "x" }, { status: 429 });
    const err = await resendTransport("k", fetchImpl as typeof fetch)({} as OutgoingEmail).catch((e) => e);
    expect(err).toBeInstanceOf(EmailSendError);
    expect(err.isQuota).toBe(true);
  });
});

describe("Resend webhook", () => {
  const rawKey = Buffer.from("resend-webhook-test-key-32-bytes!");
  const SECRET = `whsec_${rawKey.toString("base64")}`;
  const NOW = new Date("2026-12-22T10:00:00Z");
  const ts = String(Math.floor(NOW.getTime() / 1000));

  function sign(id: string, timestamp: string, body: string, key = rawKey) {
    return `v1,${createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest("base64")}`;
  }

  function event(type: string, emailId = "re_1", createdAt = "2026-12-22T09:59:00.000Z") {
    return JSON.stringify({ type, created_at: createdAt, data: { email_id: emailId, to: ["member@example.com"] } });
  }

  async function seeded() {
    const { store, logs } = createMemoryEmailStore();
    const id = await store.insertLog({
      template: "magic-link",
      category: "auth",
      toHash: "h",
      toDomain: "example.com",
      status: "sent",
      idempotencyKey: "k",
      tags: {},
      providerMessageId: "re_1",
      sentAt: NOW,
    });
    return { store, logs, id };
  }

  async function deliver(store: Awaited<ReturnType<typeof seeded>>["store"], svixId: string, body: string, signature?: string) {
    return handleResendWebhook({
      secret: SECRET,
      headers: { id: svixId, timestamp: ts, signature: signature ?? sign(svixId, ts, body) },
      body,
      store,
      now: NOW,
    });
  }

  it("verifies a valid Svix signature, including among several", () => {
    const body = event("email.delivered");
    const good = sign("msg_1", ts, body);
    expect(verifySvixSignature({ secret: SECRET, headers: { id: "msg_1", timestamp: ts, signature: good }, body, now: NOW })).toBe(true);
    expect(
      verifySvixSignature({ secret: SECRET, headers: { id: "msg_1", timestamp: ts, signature: `v1,AAAA ${good}` }, body, now: NOW }),
    ).toBe(true);
  });

  it("rejects a wrong key, a tampered body, missing headers and stale timestamps", () => {
    const body = event("email.delivered");
    const headers = { id: "msg_1", timestamp: ts, signature: sign("msg_1", ts, body) };
    const wrongKey = sign("msg_1", ts, body, Buffer.from("another-key-entirely-32-bytes!!!"));
    expect(verifySvixSignature({ secret: SECRET, headers: { ...headers, signature: wrongKey }, body, now: NOW })).toBe(false);
    expect(verifySvixSignature({ secret: SECRET, headers, body: body.replace("delivered", "opened"), now: NOW })).toBe(false);
    expect(verifySvixSignature({ secret: SECRET, headers: { ...headers, signature: null }, body, now: NOW })).toBe(false);
    expect(verifySvixSignature({ secret: SECRET, headers: { ...headers, signature: `v2,${headers.signature.slice(3)}` }, body, now: NOW })).toBe(false);
    const old = String(Number(ts) - 6 * 60);
    expect(
      verifySvixSignature({ secret: SECRET, headers: { id: "msg_1", timestamp: old, signature: sign("msg_1", old, body) }, body, now: NOW }),
    ).toBe(false);
  });

  it("answers 401 to bad signatures and 503 when the secret isn't set", async () => {
    const { store, logs } = await seeded();
    const body = event("email.bounced");
    expect((await deliver(store, "msg_1", body, "v1,bad")).status).toBe(401);
    const unset = await handleResendWebhook({ secret: undefined, headers: { id: "a", timestamp: ts, signature: "v1,x" }, body, store });
    expect(unset.status).toBe(503);
    expect(logs[0].status).toBe("sent");
  });

  it("updates the log status and keeps the event (without the payload)", async () => {
    const { store, logs } = await seeded();
    const res = await deliver(store, "msg_1", event("email.delivered"));
    expect(res).toEqual({ status: 200, body: { ok: true, result: "applied" } });
    expect(logs[0].status).toBe("delivered");
    expect(logs[0].events).toEqual([{ id: "msg_1", type: "email.delivered", at: "2026-12-22T09:59:00.000Z" }]);
    expect(JSON.stringify(logs)).not.toContain("member@example.com");

    await deliver(store, "msg_2", event("email.opened"));
    expect(logs[0].status).toBe("opened");
    // A late "delivered" doesn't move the status back.
    await deliver(store, "msg_3", event("email.delivered"));
    expect(logs[0].status).toBe("opened");
    await deliver(store, "msg_4", event("email.complained"));
    expect(logs[0].status).toBe("complained");
  });

  it("ignores retries of the same delivery, unknown emails and untracked event types", async () => {
    const { store, logs } = await seeded();
    await deliver(store, "msg_1", event("email.bounced"));
    expect((await deliver(store, "msg_1", event("email.bounced"))).body.result).toBe("duplicate");
    expect(logs[0].events).toHaveLength(1);
    expect((await deliver(store, "msg_9", event("email.delivered", "re_unknown"))).body.result).toBe("unknown_email");
    expect((await deliver(store, "msg_10", event("contact.created"))).body.result).toBe("ignored");
    expect((await deliver(store, "msg_11", "not json")).status).toBe(400);
  });

  it("ranks statuses so terminal problems win", () => {
    expect(nextStatus("sent", "delivered")).toBe("delivered");
    expect(nextStatus("clicked", "opened")).toBe("clicked");
    expect(nextStatus("delivered", "bounced")).toBe("bounced");
    expect(nextStatus("queued", "sent")).toBe("sent");
  });
});

describe("team invite after a hire", () => {
  const base = { name: "Rafi", inviterName: "Shakil Ahmed", role: "QA engineer", url: "https://shakilxvs.com/join?token=t", expiresInDays: 3 };

  it("congratulates a hired applicant and names their application", async () => {
    const mail = await renderTemplate("team-invite", { ...base, hired: { ref: "AP-1A2B3C4D" } });
    expect(mail.subject).toBe("Congratulations: you're joining shakilxvs as QA engineer");
    expect(mail.text).toContain("Congratulations, Rafi!");
    expect(mail.text).toContain("You got the QA engineer role.");
    expect(mail.text).toContain("AP-1A2B3C4D");
    expect(mail.text).toContain("https://shakilxvs.com/join?token=t");
  });

  it("keeps the plain invite for a direct invite", async () => {
    const mail = await renderTemplate("team-invite", base);
    expect(mail.subject).toBe("Shakil Ahmed invited you to join shakilxvs");
    expect(mail.text).not.toContain("Congratulations");
  });
});
