import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AnswerSnapshot } from "@/lib/db/schema";

// Application emails: the applicant's confirmation and one alert to the owner (not one per ADMIN_EMAILS address).
// Nothing is sent: sendEmail is replaced by a recorder.
const state = vi.hoisted(() => ({
  sent: [] as { template: string; to: string; replyTo?: string; props: Record<string, unknown>; tags?: Record<string, string> }[],
  failFor: null as string | null,
  throwNow: false,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/env", () => ({ env: () => ({ ADMIN_EMAILS: ["owner@example.com", "ops@example.com"] }) }));
vi.mock("@/lib/site-url", () => ({ siteUrl: () => "https://shakilxvs.com" }));
vi.mock("@/modules/email", () => ({
  sendEmail: (input: (typeof state.sent)[number]) => {
    if (state.throwNow) throw new Error("boom");
    state.sent.push(input);
    return input.to === state.failFor ? Promise.reject(new Error("smtp down")) : Promise.resolve({ status: "sent" });
  },
}));

const { applicationAlertProps, notifyApplication } = await import("@/modules/recruitment/notify");
const { renderTemplate } = await import("@/modules/email/templates");

const answers: AnswerSnapshot[] = [
  { key: "platform", label: "Which platform do you know best?", type: "select", value: "Instagram" },
  { key: "tools", label: "Tools you use", type: "multiselect", value: ["Canva", "CapCut"] },
  { key: "years", label: "Years of experience", type: "number", value: 3 },
  { key: "phone", label: "Phone number", type: "phone", value: "+880 1711 000000" },
  { key: "home", label: "Where do you live?", type: "address", value: { line1: "Road 5", city: "Dhaka", country: "Bangladesh" } },
  { key: "cv", label: "CV", type: "file", value: "farhana-cv.pdf" },
  { key: "site", label: "Portfolio", type: "url", value: "https://example.com/farhana" },
  { key: "odd", label: "Website", type: "url", value: "javascript:alert(1)" },
  { key: "extra", label: "Anything else?", type: "textarea", value: "" },
];

const roleApp = {
  id: "11111111-2222-3333-4444-555555555555",
  ref: "AP-1A2B3C4D",
  role: "Social Media & Marketing",
  general: false,
  name: "Farhana Akter",
  email: "farhana@example.com",
  answers,
  files: [{ id: "f0000000-0000-0000-0000-000000000001", fieldKey: "cv", name: "farhana-cv.pdf" }],
};

beforeEach(() => {
  state.sent = [];
  state.failFor = null;
  state.throwNow = false;
});

describe("notifyApplication", () => {
  it("confirms to the applicant and sends the owner one alert, with reply-to set to the applicant", async () => {
    await notifyApplication(roleApp);
    expect(state.sent).toHaveLength(2);
    expect(state.sent[0]).toMatchObject({ template: "application-received", to: "farhana@example.com", props: { name: "Farhana", role: "Social Media & Marketing", reference: "AP-1A2B3C4D" } });
    const alerts = state.sent.filter((e) => e.template === "application-alert");
    expect(alerts.map((e) => e.to)).toEqual(["owner@example.com"]);
    for (const a of alerts) {
      expect(a.replyTo).toBe("farhana@example.com");
      expect(a.tags).toEqual({ ref: "AP-1A2B3C4D" });
      expect(a.props).toMatchObject({ role: "Social Media & Marketing", reference: "AP-1A2B3C4D", adminUrl: `https://shakilxvs.com/admin/applications/${roleApp.id}` });
    }
  });

  it("alerts the owner for a general application too", async () => {
    await notifyApplication({ ...roleApp, role: "General application", general: true, files: [] });
    const alerts = state.sent.filter((e) => e.template === "application-alert");
    expect(alerts).toHaveLength(1);
    expect(alerts[0].props).toMatchObject({ role: "General application", general: true });
  });

  it("never throws, and logs only the reference when a send fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    state.failFor = "owner@example.com";
    await expect(notifyApplication(roleApp)).resolves.toBeUndefined();
    expect(state.sent.filter((e) => e.template === "application-alert")).toHaveLength(1);
    state.throwNow = true;
    await expect(notifyApplication(roleApp)).resolves.toBeUndefined();
    const lines = log.mock.calls.map((c) => String(c[0]));
    expect(lines).toHaveLength(2);
    for (const l of lines) {
      expect(JSON.parse(l)).toMatchObject({ event: "application.email_failed", ref: "AP-1A2B3C4D" });
      expect(l).not.toMatch(/farhana|example\.com|Akter|1711/i);
    }
    log.mockRestore();
  });
});

describe("applicationAlertProps", () => {
  const p = applicationAlertProps(roleApp);

  it("moves phone and location up and keeps the other answered questions in order", () => {
    expect(p.phone).toBe("+880 1711 000000");
    expect(p.location).toContain("Dhaka");
    expect(p.answers.map((a) => a.label)).toEqual(["Which platform do you know best?", "Tools you use", "Years of experience", "CV", "Portfolio", "Website"]);
    expect(p.answers[1]).toEqual({ label: "Tools you use", value: "Canva, CapCut" });
    expect(p.answers[2]).toEqual({ label: "Years of experience", value: "3" });
  });

  it("links uploads through the admin file route and web links as themselves, never other schemes", () => {
    expect(p.answers[3]).toEqual({ label: "CV", links: [{ text: "farhana-cv.pdf", href: "https://shakilxvs.com/api/admin/applications/files/f0000000-0000-0000-0000-000000000001" }] });
    expect(p.answers[4]).toEqual({ label: "Portfolio", links: [{ text: "https://example.com/farhana", href: "https://example.com/farhana" }] });
    expect(p.answers[5]).toEqual({ label: "Website", value: "javascript:alert(1)" });
    expect(p.hasFiles).toBe(true);
  });

  it("finds a location in a text question when the form has no address", () => {
    const q = applicationAlertProps({
      ...roleApp,
      answers: [{ key: "city", label: "Which city are you based in?", type: "text", value: "Chattogram" }],
      files: [],
    });
    expect(q.location).toBe("Chattogram");
    expect(q.answers).toEqual([]);
    expect(q.phone).toBeUndefined();
  });
});

describe("application-alert email", () => {
  it("renders the role, the applicant, every answer and the admin link", async () => {
    const mail = await renderTemplate("application-alert", applicationAlertProps(roleApp));
    expect(mail.subject).toBe("New application: Farhana Akter for Social Media & Marketing [AP-1A2B3C4D]");
    for (const s of ["Farhana Akter", "farhana@example.com", "+880 1711 000000", "Dhaka", "AP-1A2B3C4D", "Instagram", "Canva, CapCut", "farhana-cv.pdf", "Their answers"]) {
      expect(mail.text).toContain(s);
    }
    expect(mail.html).toContain(`href="https://shakilxvs.com/admin/applications/${roleApp.id}"`);
    expect(mail.html).toContain('href="https://shakilxvs.com/api/admin/applications/files/f0000000-0000-0000-0000-000000000001"');
    expect(mail.html).not.toContain('href="javascript:');
  });

  it("has its own subject and heading for a general application", async () => {
    const mail = await renderTemplate("application-alert", applicationAlertProps({ ...roleApp, role: "General application", general: true, answers: [], files: [] }));
    expect(mail.subject).toBe("New general application: Farhana Akter [AP-1A2B3C4D]");
    expect(mail.text).toContain("New general application");
    expect(mail.text).toContain("No other answers.");
  });
});
