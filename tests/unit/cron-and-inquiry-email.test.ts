import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  secret: undefined as string | undefined,
  drained: 0,
  sent: [] as unknown[],
  overdueRuns: 0,
  overdueFails: false,
  runs: [] as { ok: boolean; summary: string }[],
}));

vi.mock("@/env", () => ({ env: () => ({ CRON_SECRET: state.secret, ADMIN_EMAILS: ["owner@example.com", "ops@example.com"] }) }));
vi.mock("@/lib/site-url", () => ({ siteUrl: () => "https://preview.example.com" }));
vi.mock("@/modules/email", () => ({
  drainEmailQueue: async () => {
    state.drained += 1;
    return { sent: 2, failed: 0, waiting: 0 };
  },
  sendEmail: async (input: unknown) => void state.sent.push(input),
}));

vi.mock("@/lib/db", () => ({ getDb: () => ({}) }));
vi.mock("@/modules/system/queries", () => ({ recordCronRun: async (_db: unknown, run: { ok: boolean; summary: string }) => void state.runs.push(run) }));
vi.mock("@/modules/payments/service", () => ({
  runOverdueCheck: async () => {
    state.overdueRuns += 1;
    if (state.overdueFails) throw Object.assign(new Error("boom"), { code: "57P01" });
    return {
      checked: 1,
      markedOverdue: 1,
      reminders: [
        {
          invoice: { id: "i1", number: "SX-0007", ref: "a".repeat(24), currency: "USD", totalMinor: 150000, paidMinor: 0, dueDate: "2026-12-01", title: "", status: "overdue", reminderCount: 0 },
          client: { name: "Ayesha", email: "ayesha@example.com" },
        },
      ],
    };
  },
}));

const { GET } = await import("@/app/api/cron/email-queue/route");
const { inquiryEmailProps, notifyInquiry } = await import("@/modules/inquiries/notify");

const call = (auth?: string) => GET(new Request("https://x/api/cron/email-queue", { headers: auth ? { authorization: auth } : {} }));

beforeEach(() => {
  state.secret = undefined;
  state.drained = 0;
  state.sent = [];
  state.overdueRuns = 0;
  state.overdueFails = false;
  state.runs = [];
});

describe("cron: email queue", () => {
  it("refuses everything when CRON_SECRET is unset", async () => {
    expect((await call("Bearer anything")).status).toBe(503);
    expect(state.drained).toBe(0);
  });
  it("refuses a missing or wrong secret", async () => {
    state.secret = "s".repeat(32);
    expect((await call()).status).toBe(401);
    expect((await call(`Bearer ${"t".repeat(32)}`)).status).toBe(401);
    expect((await call("s".repeat(32))).status).toBe(401);
    expect(state.drained).toBe(0);
    expect(state.overdueRuns).toBe(0);
  });
  it("drains the queue with the right secret", async () => {
    state.secret = "s".repeat(32);
    const res = await call(`Bearer ${"s".repeat(32)}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, result: { sent: 2 }, invoices: { checked: 1, markedOverdue: 1, reminders: 1 } });
    expect(state.drained).toBe(1);
    expect(state.overdueRuns).toBe(1);
    expect(state.sent).toEqual([expect.objectContaining({ template: "invoice-reminder", to: "ayesha@example.com", idempotencyKey: "invoice-reminder:i1:1" })]);
    // Admin → System shows the last run.
    expect(state.runs).toEqual([
      expect.objectContaining({ ok: true, summary: "1 invoice marked overdue, 1 reminder sent. Queue: 2 sent, 0 failed, 0 still waiting." }),
    ]);
  });
  it("still drains the queue when the invoice check fails", async () => {
    state.secret = "s".repeat(32);
    state.overdueFails = true;
    const res = await call(`Bearer ${"s".repeat(32)}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, invoices: { error: true } });
    expect(state.drained).toBe(1);
    expect(state.runs).toEqual([expect.objectContaining({ ok: false, summary: expect.stringMatching(/^Invoice check failed\. Queue: 2 sent/) })]);
  });
  it("records nothing for a refused call", async () => {
    state.secret = "s".repeat(32);
    await call();
    expect(state.runs).toEqual([]);
  });
});

describe("inquiry emails", () => {
  const brief = {
    type: "store",
    scope: ["Design", "Development"],
    budget: "5,000 to 15,000",
    timeline: "In 1 to 3 months",
    deadline: "",
    name: "Nadia",
    email: "nadia@example.com",
    company: "",
    message: "Hello",
    consent: "on",
  } as const;

  it("maps the brief to readable props with a link to the inbox item", () => {
    const p = inquiryEmailProps({ ...brief, scope: [...brief.scope] }, "abc", "https://site");
    expect(p.received).toEqual({ name: "Nadia", projectType: "Online store", budget: "USD 5,000 to 15,000", timeline: "In 1 to 3 months" });
    expect(p.alert).toMatchObject({ scope: "Design, Development", adminUrl: "https://site/admin/inquiries/abc", company: undefined, deadline: undefined });
  });

  it("confirms to the sender and sends the owner one alert with reply-to set", async () => {
    await notifyInquiry({ ...brief, scope: [...brief.scope] }, "CO-1", null);
    expect(state.sent).toHaveLength(2);
    expect(state.sent[0]).toMatchObject({ template: "inquiry-received", to: "nadia@example.com" });
    expect(state.sent[1]).toMatchObject({ template: "inquiry-alert", to: "owner@example.com", replyTo: "nadia@example.com" });
    expect(state.sent.some((e) => (e as { to?: string }).to === "ops@example.com")).toBe(false);
    expect((state.sent[1] as { props: { adminUrl: string } }).props.adminUrl).toBe("https://preview.example.com/admin/inquiries");
  });
});
