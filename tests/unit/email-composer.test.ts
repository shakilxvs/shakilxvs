import { describe, expect, it, vi } from "vitest";
import { composeFormSchema, invoiceEmailSchema, signatureFormSchema, splitAddresses } from "@/modules/email/composer-schema";
import { previewDoc } from "@/modules/email/preview";
import { hashRecipient } from "@/modules/email/privacy";
import { blocksToEditorHtml, blocksToText, cleanHref, firstLine, isLibraryImage, normalize, parseRichBody, textToBlocks, type Block } from "@/modules/email/rich";
import { createEmailSender, EmailInputError, normalizeRecipients, type OutgoingEmail, type SendEmailInput } from "@/modules/email/send";
import { createMemoryEmailStore } from "@/modules/email/store";
import { renderTemplate } from "@/modules/email/templates";

const HASH_KEY = "k".repeat(40);
const FROM = "shakilxvs <hey@shakilxvs.com>";
const IMG = "https://res.cloudinary.com/shakilxvs/image/upload/v1/work/cover.jpg";
const quiet = { info: () => {}, warn: () => {} };

const sample: Block[] = [
  { t: "h2", runs: [{ v: "Kickoff" }] },
  { t: "p", runs: [{ v: "Thanks for the " }, { v: "call", b: true }, { v: ". See " }, { v: "the brief", href: "https://shakilxvs.com/brief" }, { v: "." }] },
  { t: "ul", items: [[{ v: "Scope agreed" }], [{ v: "Wireframes next" }]] },
  { t: "button", label: "Open the proposal", href: "https://shakilxvs.com/p/1", align: "center" },
  { t: "image", src: IMG, alt: "Cover", width: 50, align: "center" },
  { t: "hr" },
];

function compose(to: string | string[], extra: Partial<SendEmailInput> = {}): SendEmailInput {
  return { template: "compose", to, props: { subject: "Kickoff", preheader: "Notes", blocks: sample, signature: null }, ...extra } as SendEmailInput;
}

function sender(opts: { now?: () => Date; dailyLimit?: number; criticalReserve?: number; suppressed?: string[] } = {}) {
  const sent: OutgoingEmail[] = [];
  const transport = vi.fn(async (e: OutgoingEmail) => {
    sent.push(e);
    return { id: `re_${sent.length}` };
  });
  const mem = createMemoryEmailStore(opts.now);
  const blocked = new Set((opts.suppressed ?? []).map((a) => hashRecipient(a, HASH_KEY)));
  const s = createEmailSender({
    apiKey: "re_test",
    from: FROM,
    hashKey: HASH_KEY,
    store: mem.store,
    transport,
    now: opts.now,
    dailyLimit: opts.dailyLimit,
    criticalReserve: opts.criticalReserve,
    suppression: async (h) => (blocked.has(h) ? "bounced" : null),
    logger: quiet,
  });
  return { s, sent, ...mem };
}

describe("rich message blocks", () => {
  it("accepts only safe links", () => {
    expect(cleanHref("shakilxvs.com/work")).toBe("https://shakilxvs.com/work");
    expect(cleanHref("hey@shakilxvs.com")).toBe("mailto:hey@shakilxvs.com");
    expect(cleanHref("+880 1700 000000")).toBe("tel:+8801700000000");
    expect(cleanHref("javascript:alert(1)")).toBeNull();
    expect(cleanHref("data:text/html,hi")).toBeNull();
    expect(cleanHref("")).toBeNull();
  });

  it("takes pictures only from the Cloudinary library", () => {
    expect(isLibraryImage(IMG)).toBe(true);
    expect(isLibraryImage("https://evil.example.com/x.png")).toBe(false);
    expect(isLibraryImage("http://res.cloudinary.com/shakilxvs/image/upload/x.jpg")).toBe(false);
  });

  it("parses the editor's JSON and rejects anything outside the allow-list", () => {
    expect(parseRichBody(JSON.stringify(sample))).toMatchObject({ ok: true });
    expect(parseRichBody('[{"t":"script","v":"x"}]').ok).toBe(false);
    expect(parseRichBody('[{"t":"p","runs":[{"v":"x","href":"javascript:alert(1)"}]}]').ok).toBe(false);
    expect(parseRichBody(JSON.stringify([{ t: "image", src: "https://x.example.com/a.png", alt: "", width: 100, align: "left" }])).ok).toBe(false);
    expect(parseRichBody('[{"t":"p","runs":[{"v":"x","style":"color:red"}]}]').ok).toBe(false);
    expect(parseRichBody("not json").ok).toBe(false);
  });

  it("normalizes: merges same-mark runs and trims empty paragraphs", () => {
    const out = normalize([
      { t: "p", runs: [] },
      { t: "p", runs: [{ v: "a" }, { v: "b" }, { v: "c", b: true }, { v: "\n" }] },
      { t: "ul", items: [[{ v: "" }]] },
      { t: "p", runs: [{ v: "  " }] },
    ]);
    expect(out).toEqual([{ t: "p", runs: [{ v: "ab" }, { v: "c", b: true }] }]);
  });

  it("gives a plain-text version and an inbox line", () => {
    const text = blocksToText(sample);
    expect(text).toContain("Thanks for the call. See the brief.");
    expect(text).toContain("- Scope agreed");
    expect(text).toContain("Open the proposal: https://shakilxvs.com/p/1");
    expect(firstLine(sample)).toBe("Kickoff");
    expect(textToBlocks("One\n\nTwo\nlines")).toEqual([
      { t: "p", runs: [{ v: "One" }] },
      { t: "p", runs: [{ v: "Two" }, { v: "\n" }, { v: "lines" }] },
    ]);
  });

  it("escapes text when loading blocks back into the editor", () => {
    const html = blocksToEditorHtml([{ t: "p", runs: [{ v: '<img src=x onerror="alert(1)">' }] }]);
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
  });
});

describe("compose email", () => {
  it("renders the blocks in the shared layout with a signature", async () => {
    const { subject, html, text } = await renderTemplate("compose", {
      subject: "Kickoff",
      preheader: "Notes from today",
      blocks: sample,
      signature: {
        fullName: "Sam Rivera",
        title: "Founder",
        company: "shakilxvs",
        imageUrl: "",
        imageShape: "round",
        phone: "+880 1700 000000",
        email: "hey@shakilxvs.com",
        website: "https://shakilxvs.com",
        links: [{ label: "Book a call", href: "https://shakilxvs.com/contact" }],
        socials: [{ label: "Dribbble", href: "https://dribbble.com/shakilxvs" }],
      },
    });
    expect(subject).toBe("Kickoff");
    expect(html).toContain("Notes from today");
    expect(html).toContain("Open the proposal");
    expect(html).toContain(IMG);
    expect(html).toContain("Sam Rivera");
    expect(html).toContain("Book a call");
    expect(html).toContain("prefers-color-scheme: dark");
    expect(html).toContain("max-width:480px");
    expect(text).toContain("Sam Rivera");
    expect(text).not.toMatch(/ShakilXVS/);
  });

  it("previews the phone layout and dark mode without any <style>", async () => {
    const { html } = await renderTemplate("compose", { subject: "s", preheader: "", blocks: sample, signature: null });
    const doc = previewDoc(html, "dark", "mobile");
    expect(doc).not.toMatch(/<style/);
    expect(doc).toMatch(/padding:24px 20px/);
  });
});

describe("recipients", () => {
  it("dedupes across To, Cc and Bcc and checks every address", () => {
    expect(normalizeRecipients(["A@x.com", "b@y.com"], ["a@x.com", "c@z.com"], ["b@y.com", "d@w.com"])).toEqual({
      to: ["A@x.com", "b@y.com"],
      cc: ["c@z.com"],
      bcc: ["d@w.com"],
    });
    expect(() => normalizeRecipients(["not-an-address"])).toThrow(EmailInputError);
    expect(() => normalizeRecipients([])).toThrow(EmailInputError);
    expect(() => normalizeRecipients(Array.from({ length: 51 }, (_, i) => `p${i}@example.com`))).toThrow(EmailInputError);
  });

  it("splits typed lists and reports bad addresses", () => {
    expect(splitAddresses("Ana <ana@x.com>, b@y.com; b@y.com\nnope")).toEqual({ valid: ["ana@x.com", "b@y.com"], invalid: ["nope"] });
    expect(splitAddresses('["a@x.com","b@y.com"]').valid).toEqual(["a@x.com", "b@y.com"]);
  });
});

describe("sending to several people", () => {
  it("sends one message with To, Cc and Bcc, and logs how many people it reached", async () => {
    const { s, sent, logs } = sender();
    const r = await s.send(compose(["a@example.com", "b@example.com"], { cc: ["c@example.com"], bcc: ["d@example.com"] }));
    expect(r).toEqual({ status: "sent", id: "re_1" });
    expect(sent[0]).toMatchObject({ to: ["a@example.com", "b@example.com"], cc: ["c@example.com"], bcc: ["d@example.com"] });
    expect(logs[0]).toMatchObject({ status: "sent", recipientCount: 4, toDomain: "example.com" });
    expect(JSON.stringify(logs)).not.toContain("a@example.com");
  });

  it("counts every recipient toward the daily limit", async () => {
    const { s, sent } = sender({ dailyLimit: 5, criticalReserve: 1 });
    expect((await s.send(compose(["a@example.com", "b@example.com", "c@example.com"]))).status).toBe("sent");
    // 3 used, 1 non-critical slot left: a two-person message waits in the queue.
    expect((await s.send(compose(["d@example.com", "e@example.com"]))).status).toBe("queued");
    expect((await s.send(compose(["f@example.com"]))).status).toBe("sent");
    expect(sent).toHaveLength(2);
  });

  it("leaves suppressed addresses out, and never shows a Bcc to other Bcc recipients", async () => {
    const { s, sent } = sender({ suppressed: ["gone@example.com", "x@example.com"] });
    const r = await s.send(compose(["gone@example.com"], { cc: ["keep@example.com"] }));
    expect(r).toMatchObject({ status: "sent", skippedRecipients: 1 });
    expect(sent[0]).toMatchObject({ to: ["keep@example.com"], cc: [] });

    expect(await s.send(compose(["x@example.com"], { bcc: ["p@example.com", "q@example.com"] }))).toMatchObject({ status: "suppressed" });
    expect(await s.send(compose(["gone@example.com"]))).toEqual({ status: "suppressed", reason: "bounced" });
  });
});

describe("scheduling", () => {
  const now = () => new Date("2026-12-22T09:00:00Z");

  it("hands Resend a send time and logs it as scheduled", async () => {
    const { s, sent, logs } = sender({ now });
    const at = new Date("2026-12-23T08:00:00Z");
    const r = await s.send(compose(["a@example.com"], { scheduledAt: at }));
    expect(r).toEqual({ status: "scheduled", id: "re_1" });
    expect(sent[0].scheduledAt).toEqual(at);
    expect(logs[0]).toMatchObject({ status: "scheduled" });
  });

  it("refuses attachments on scheduled mail and times outside 1 minute to 30 days", async () => {
    const { s } = sender({ now });
    const file = { filename: "brief.pdf", url: "https://res.cloudinary.com/shakilxvs/raw/upload/v1/brief.pdf", bytes: 1000 };
    await expect(s.send(compose(["a@example.com"], { scheduledAt: new Date("2026-12-23T08:00:00Z"), attachments: [file] }))).rejects.toThrow(EmailInputError);
    await expect(s.send(compose(["a@example.com"], { scheduledAt: new Date("2026-12-22T09:00:30Z") }))).rejects.toThrow(EmailInputError);
    await expect(s.send(compose(["a@example.com"], { scheduledAt: new Date("2027-02-01T09:00:00Z") }))).rejects.toThrow(EmailInputError);
  });

  it("sends attachments by library URL", async () => {
    const { s, sent } = sender({ now });
    const file = { filename: "brief.pdf", url: "https://res.cloudinary.com/shakilxvs/raw/upload/v1/brief.pdf", bytes: 1000 };
    await s.send(compose(["a@example.com"], { attachments: [file] }));
    expect(sent[0].attachments).toEqual([file]);
  });
});

describe("composer forms", () => {
  const body = JSON.stringify([{ t: "p", runs: [{ v: "Hello" }] }]);

  it("needs a To address, a subject and a message to send", () => {
    const r = composeFormSchema.safeParse({ intent: "send", to: "[]", subject: "", body: "[]" });
    expect(r.success).toBe(false);
    const paths = r.error!.issues.map((i) => i.path[0]);
    expect(paths).toEqual(expect.arrayContaining(["to", "subject", "body"]));
  });

  it("saves a draft with nothing filled in", () => {
    expect(composeFormSchema.safeParse({ intent: "save" }).success).toBe(true);
  });

  it("reads typed addresses and rejects bad ones", () => {
    const ok = composeFormSchema.parse({ intent: "send", to: '["a@x.com"]', cc: "b@y.com, c@z.com", subject: "Hi", body });
    expect(ok.to).toEqual(["a@x.com"]);
    expect(ok.cc).toEqual(["b@y.com", "c@z.com"]);
    const bad = composeFormSchema.safeParse({ intent: "send", to: '["a@x.com","oops"]', subject: "Hi", body });
    expect(bad.success).toBe(false);
    expect(bad.error!.issues[0]!.message).toContain("oops");
  });

  it("won't schedule attachments, or a time in the past", () => {
    const files = JSON.stringify([{ filename: "a.pdf", url: "https://res.cloudinary.com/shakilxvs/raw/upload/v1/a.pdf", bytes: 10 }]);
    const later = new Date(Date.now() + 86_400_000).toISOString();
    expect(composeFormSchema.safeParse({ intent: "schedule", to: "a@x.com", subject: "s", body, attachments: files, scheduledFor: later }).success).toBe(false);
    expect(composeFormSchema.safeParse({ intent: "schedule", to: "a@x.com", subject: "s", body, scheduledFor: new Date(Date.now() - 1000).toISOString() }).success).toBe(false);
    expect(composeFormSchema.safeParse({ intent: "schedule", to: "a@x.com", subject: "s", body, scheduledFor: later }).success).toBe(true);
  });

  it("takes attachments only from the media library", () => {
    const outside = JSON.stringify([{ filename: "a.pdf", url: "https://example.com/a.pdf", bytes: 10 }]);
    expect(composeFormSchema.safeParse({ intent: "send", to: "a@x.com", subject: "s", body, attachments: outside }).success).toBe(false);
  });

  it("checks signature pictures and links", () => {
    expect(signatureFormSchema.safeParse({ label: "Founder", fullName: "Sam", imageUrl: "https://example.com/me.jpg" }).success).toBe(false);
    const ok = signatureFormSchema.parse({ label: "Founder", fullName: "Sam", imageUrl: IMG, website: "shakilxvs.com", links: '[{"label":"Book","href":"shakilxvs.com/contact"}]', isDefault: "on" });
    expect(ok).toMatchObject({ website: "https://shakilxvs.com", links: [{ label: "Book", href: "https://shakilxvs.com/contact" }], isDefault: true });
    expect(signatureFormSchema.safeParse({ label: "x", fullName: "y", links: '[{"label":"Bad","href":"javascript:x"}]' }).success).toBe(false);
  });

  it("emails an invoice to any address, with Cc", () => {
    const id = "6c8a6f0e-9a77-4c1a-9a43-2f0c2b8f0e11";
    expect(invoiceEmailSchema.parse({ id, to: "finance@acme.example, ops@acme.example", cc: "", mode: "link" })).toMatchObject({
      to: ["finance@acme.example", "ops@acme.example"],
      cc: [],
      mode: "link",
    });
    expect(invoiceEmailSchema.safeParse({ id, to: "" }).success).toBe(false);
  });
});

describe("invoice email", () => {
  const base = {
    clientName: "Acme",
    invoiceNumber: "SX-0042",
    total: "USD 1,500.00",
    subtotal: "USD 1,600.00",
    discount: "- USD 100.00",
    dueDate: "Jan 5, 2027",
    issueDate: "Dec 22, 2026",
    project: "Website build",
    lines: [{ description: "Design and build", amount: "USD 1,600.00" }],
    url: "https://shakilxvs.com/pay/abcdefghijklmnopqrstuvwx",
  };

  it("shows the summary, every line and a Pay invoice button", async () => {
    const { html, text } = await renderTemplate("invoice-issued", { ...base, message: "For the April retainer." });
    expect(html).toContain("Pay invoice");
    expect(html).toContain("Design and build");
    expect(html).toContain("- USD 100.00");
    expect(html).toContain("For the April retainer.");
    expect(text).toContain("https://shakilxvs.com/pay/abcdefghijklmnopqrstuvwx");
  });

  it("sends only the amount, due date and button in pay-link mode", async () => {
    const { html } = await renderTemplate("invoice-issued", { ...base, mode: "link" });
    expect(html).toContain("Pay invoice");
    expect(html).toContain("USD 1,500.00");
    expect(html).not.toContain("Design and build");
  });
});
