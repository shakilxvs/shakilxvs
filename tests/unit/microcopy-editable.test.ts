import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetRateLimits } from "@/modules/forms/rate-limit";
import { fmt, linkGaps, resolveStrings, STRING_DEFS, t, type StringKey } from "@/modules/site/strings";

// Visitor-facing words moved into Admin → Texts: the defaults are the old literals, and the
// public forms and pages use the edited words when there are any.
const state = vi.hoisted(() => {
  process.env.CONTENT_SOURCE = "seed";
  return { ip: "203.0.113.20", overrides: {} as Record<string, string>, turnstile: { ok: true } as { ok: boolean; reason?: string } };
});
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-real-ip": state.ip }) }));
vi.mock("@/modules/site/site-queries", () => ({ getStrings: async () => resolveStrings(state.overrides) }));
vi.mock("@/modules/forms/turnstile", () => ({ verifyTurnstile: async () => state.turnstile }));

const d = (key: StringKey) => STRING_DEFS[key].default;
const issues = (r: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) =>
  Object.fromEntries((r.error?.issues ?? []).map((i) => [String(i.path[0]), i.message]));

beforeEach(() => {
  resetRateLimits();
  state.overrides = {};
  state.turnstile = { ok: true };
  state.ip = `203.0.113.${Math.floor(Math.random() * 250)}`;
});

describe("new keys default to the old words", () => {
  it("keeps the exact text across areas", () => {
    const old: [StringKey, string][] = [
      ["form.common.err.rate_limit", "Too many attempts. Please try again in {minutes}."],
      ["form.common.err.turnstile", "We could not confirm you are human. Please reload the page and try again."],
      ["form.contact.sending", "Sending..."],
      ["form.contact.review.not_specified", "Not specified"],
      ["contact.picker_title", "What can we help with?"],
      ["contact.form.required_note", "Every field without “optional” is needed."],
      ["careers.general.sent.title", "Application sent."],
      ["careers.general.err.email_limit", d("careers.general.err.email_limit")],
      ["careers.role.work", "The work"],
      ["careers.role.general_other", "Not this role? Send a general application"],
      ["careers.remote.onsite", "On-site"],
      ["careers.employment.contractor", "Contract"],
      ["careers.department.ai-automation", "AI & Automation"],
      ["apply.default.cv_help", "Only the hiring team can open it."],
      ["apply.file.err.off", "File uploads are not available right now."],
      ["shop.mast.wordmark", "shop"],
      ["shop.order.note.placed_cod", "Order placed. Cash on delivery."],
      ["shop.order.note.access_granted", "Access granted."],
      ["shop.download.err.expired", "This download link has expired. Open your order from the email to get a fresh one."],
      ["subscribe.unsub.title", "Unsubscribe from shakilxvs updates"],
      ["subscribe.unsub.no_token", "This page needs the link from one of our emails. Or reply to any email from us and we'll take you off the list."],
      ["subscribe.pending", "One moment…"],
      ["testimonial_request.never_shown", "(never shown)"],
      ["testimonial_request.sending", "Sending…"],
      ["testimonial_request.err.save", "We could not save it just now. Please try again in a minute."],
      ["announcement.aria", "Announcement"],
      ["announcement.learn_more", "Learn more"],
    ];
    for (const [key, text] of old) expect([key, d(key)]).toEqual([key, text]);
    expect(fmt(d("testimonial_request.rating_n"), { n: 5 })).toBe("5 of 5");
    expect(t({}, "form.common.err.rate_limit", { minutes: fmt(d("form.common.minutes_many"), { n: 10 }) })).toBe("Too many attempts. Please try again in 10 minutes.");
    expect(t({}, "form.common.err.rate_limit", { minutes: fmt(d("form.common.minutes_one"), { n: 1 }) })).toBe("Too many attempts. Please try again in 1 minute.");
  });

  it("has no default with outer spaces (admin save trims)", () => {
    for (const [key, def] of Object.entries(STRING_DEFS)) expect([key, def.default]).toEqual([key, def.default.trim()]);
  });

  it("rebuilds the consent sentences around their links", () => {
    const [lead, tail] = linkGaps(d("form.contact.consent_before"), d("form.contact.consent_after"));
    expect(`${lead}${d("form.contact.privacy_link")}${tail}`).toBe(d("form.contact.consent"));
    const [a, b] = linkGaps(d("apply.consent"), d("apply.consent_after"));
    expect(`${a}${d("apply.privacy_link")}${b}`).toBe("I agree that shakilxvs may store my application to consider me for this role. Read the privacy notice.");
    const [g1, g2] = linkGaps(d("careers.general.consent_before"), d("careers.general.consent_after"));
    expect(`${g1}${d("careers.general.privacy_link")}${g2}`).toMatch(/privacy notice\.$/);
  });

  it("keeps the recruitment labels, file kinds and default questions", async () => {
    const { departmentName, employmentLabel, remoteLabel } = await import("@/modules/recruitment");
    const { DEFAULT_FIELDS, defaultFields, fileTypesLabel } = await import("@/modules/recruitment/form-schema");
    expect([departmentName("design", {}), employmentLabel("FULL_TIME", {}), remoteLabel("hybrid", {})]).toEqual(["Design", "Full-time", "Hybrid"]);
    expect(departmentName("design", { "careers.department.design": "Product design" })).toBe("Product design");
    expect(departmentName("unknown-team", {})).toBe("unknown-team");
    expect(fileTypesLabel({ types: ["pdf", "word", "images"] })).toBe("PDF, Word or images");
    expect(fileTypesLabel({ types: ["pdf", "word"] }, { "apply.filetype.list": "{list} / {last}", "apply.filetype.word": "DOCX" })).toBe("PDF / DOCX");
    expect(defaultFields()).toEqual(DEFAULT_FIELDS);
    expect(DEFAULT_FIELDS.map((f) => [f.label, f.help])).toEqual([
      ["CV", "Only the hiring team can open it."],
      ["Portfolio, GitHub or LinkedIn", ""],
      ["Why this role?", "A few lines is plenty."],
    ]);
    expect(defaultFields({ "apply.default.note": "Why us?" })[2].label).toBe("Why us?");
  });

  it("names a missing address part in the edited words", async () => {
    const { applicationInput, buildApplicationSchema, fieldName } = await import("@/modules/recruitment/form-schema");
    const home = { key: "home", type: "address" as const, label: "Where?", help: "", required: true, options: [], config: { parts: "city" as const } };
    const fd = new FormData();
    fd.set("name", "A");
    fd.set("email", "a@example.com");
    fd.set("consent", "on");
    fd.set(`${fieldName("home")}.city`, "Dhaka");
    const msg = (copy: Record<string, string>) => {
      const r = buildApplicationSchema([home], { uploads: false, copy }).safeParse(applicationInput([home], fd));
      return r.success ? "" : r.error.issues[0].message;
    };
    expect(msg({})).toBe("Add the country for “Where?”.");
    expect(msg({ "apply.address.word.country": "land", "apply.address.missing_one": "your {part}" })).toBe("Add your land for “Where?”.");
  });
});

describe("contact routes and brief choices", () => {
  it("shows every route in its old words by default", async () => {
    const { CONTACT_ROUTES } = await import("@/modules/inquiries/routes");
    const { localizeRoute } = await import("@/modules/inquiries/route-copy");
    for (const r of CONTACT_ROUTES) {
      const l = localizeRoute(r, {});
      const plain = { ...l, fields: l.fields.map((f) => ("optionLabels" in f ? (({ optionLabels, ...rest }) => (expect(optionLabels).toEqual(f.options), rest))(f) : f)) };
      // Undefined hints/placeholders the localizer adds are not text.
      expect(JSON.parse(JSON.stringify(plain))).toEqual(JSON.parse(JSON.stringify(r)));
    }
    const partnership = CONTACT_ROUTES.find((r) => r.slug === "partnership")!;
    expect(localizeRoute(partnership, { "contact.route.partnership.title": "Partner with us" })).toMatchObject({ slug: "partnership", title: "Partner with us" });
  });

  it("maps each brief choice to a key whose default is the stored value", async () => {
    const { BUDGET_KEYS, BUDGETS, PROJECT_TYPES, SCOPE_KEYS, SCOPES, TIMELINE_IDS, TIMELINES } = await import("@/modules/inquiries/options");
    for (const p of PROJECT_TYPES) {
      expect(t({}, `form.contact.type.${p.value}`)).toBe(p.label);
      expect(t({}, `form.contact.type_hint.${p.value}`)).toBe(p.hint);
    }
    for (const v of SCOPES) expect(t({}, SCOPE_KEYS[v])).toBe(v);
    for (const v of BUDGETS) expect(t({}, BUDGET_KEYS[v])).toBe(v);
    for (const v of TIMELINES) {
      expect(t({}, `form.contact.timeline.${TIMELINE_IDS[v.value]}`)).toBe(v.value);
      expect(t({}, `form.contact.timeline_hint.${TIMELINE_IDS[v.value]}`)).toBe(v.hint);
    }
  });
});

describe("schema factories use the edited messages", () => {
  it("contact route", async () => {
    const { CONTACT_ROUTES } = await import("@/modules/inquiries/routes");
    const { contactSchemaFor, makeContactSchemaFor } = await import("@/modules/inquiries/contact-schema");
    const general = CONTACT_ROUTES.find((r) => r.slug === "general")!;
    const bad = { name: "", email: "x", message: "", consent: "" };
    expect(issues(contactSchemaFor(general).safeParse(bad)).name).toBe(d("form.contact.err.name"));
    expect(issues(makeContactSchemaFor(general, { "form.contact.err.name": "Who are you?" }).safeParse(bad)).name).toBe("Who are you?");
  });

  it("project brief", async () => {
    const { briefSchema, makeBriefSchema } = await import("@/modules/inquiries/schema");
    expect(issues(briefSchema.safeParse({})).type).toBe(d("form.contact.err.type"));
    expect(issues(makeBriefSchema({ "form.contact.err.type": "Pick one." }).safeParse({})).type).toBe("Pick one.");
  });

  it("general application", async () => {
    const { generalApplicationSchema, makeGeneralApplicationSchema } = await import("@/modules/recruitment/schema");
    expect(issues(generalApplicationSchema.safeParse({ name: "" })).name).toBe(d("careers.general.err.name"));
    expect(issues(makeGeneralApplicationSchema({ "careers.general.err.consent": "Tick it." }).safeParse({})).consent).toBe("Tick it.");
  });

  it("testimonial request", async () => {
    const { makeRequestSchema, requestSchema } = await import("@/modules/showcase/testimonial-fields");
    const bad = { name: "Ann", email: "ann@example.com", quote: "short", consent: "on" };
    expect(issues(requestSchema.safeParse(bad)).quote).toBe("Write a sentence or two (at least 20 characters).");
    expect(issues(makeRequestSchema({ "testimonial_request.err.quote": "A little more, please." }).safeParse(bad)).quote).toBe("A little more, please.");
  });
});

describe("form guard", () => {
  const fd = () => new FormData();

  it("uses the edited rate-limit words", async () => {
    const { guardSubmission } = await import("@/modules/forms/guard");
    state.overrides = { "form.common.err.rate_limit": "Easy there. Back in {minutes}.", "form.common.minutes_many": "{n} min" };
    for (let i = 0; i < 5; i++) expect(await guardSubmission("contact", fd(), { turnstile: false })).toEqual({ ok: true });
    const r = await guardSubmission("contact", fd(), { turnstile: false });
    expect(r).toMatchObject({ ok: false, message: expect.stringMatching(/^Easy there\. Back in \d+ min\.$/) });
  });

  it("never turns a person away when the human check fails: it logs and lets the form through", async () => {
    const { guardSubmission } = await import("@/modules/forms/guard");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    state.turnstile = { ok: false, reason: "challenge-failed" };
    expect(await guardSubmission("brief", fd())).toEqual({ ok: true });
    const line = JSON.parse(String(warn.mock.calls.at(-1)?.[0]));
    expect(line).toMatchObject({ event: "form.human_check_missed", form: "brief", reason: "challenge-failed" });
    warn.mockRestore();
  });
});

describe("error pages", () => {
  it("fills new fields from the defaults for error pages saved before they existed", async () => {
    const { DEFAULT_ERRORS, editableGlobal, resolveGlobal } = await import("@/modules/site/globals");
    const old = {
      notFound: { kicker: "Oops", lines: ["Gone."], lead: "Moved.", home: "Home", links: [{ label: "Work", href: "/work" }] },
      serverError: { kicker: "500", lines: ["Broken."], lead: "Sorry.", retry: "Again", home: "Home" },
    };
    const e = resolveGlobal("errorPages", old);
    expect(e.notFound).toMatchObject({ kicker: "Oops", lines: ["Gone."], metaTitle: "Page not found", linksLabel: "Suggested pages" });
    expect(e.serverError).toMatchObject({
      retry: "Again",
      reference: "If it keeps happening, quote reference {digest} when you contact us.",
      contact: "Contact",
    });
    expect(resolveGlobal("errorPages", null)).toEqual(DEFAULT_ERRORS);
    expect(resolveGlobal("errorPages", { notFound: { ...old.notFound, metaTitle: "Lost" } }).notFound.metaTitle).toBe("Lost");
    expect(editableGlobal("errorPages", old).notFound).toEqual([e.notFound]);
  });

  it("seeds the new fields from the built-in copy", async () => {
    const { SYSTEM_COPY } = await import("@/lib/copy/system");
    const { DEFAULT_ERRORS } = await import("@/modules/site/globals");
    expect(DEFAULT_ERRORS.notFound.metaTitle).toBe(SYSTEM_COPY.notFound.metaTitle);
    expect(DEFAULT_ERRORS.notFound.linksLabel).toBe(SYSTEM_COPY.notFound.linksLabel);
    expect(` ${DEFAULT_ERRORS.serverError.reference.replace("{digest}", "abc")}`).toBe(SYSTEM_COPY.error.reference("abc"));
    expect(SYSTEM_COPY.error.reference("abc")).toBe(" If it keeps happening, quote reference abc when you contact us.");
    expect(DEFAULT_ERRORS.serverError.contact).toBe("Contact");
  });
});
