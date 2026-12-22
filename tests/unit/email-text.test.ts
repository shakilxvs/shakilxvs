import { afterEach, describe, expect, it } from "vitest";
import { setEmailCopy } from "../../emails/_components/copy";
import { EDITABLE_TEXT_NAMES, renderTemplate, TEMPLATE_NAMES, TEMPLATES, templateText, type TemplateName } from "@/modules/email/templates";

/** Emails whose words are written in the composer, so they have no fixed text. */
const COMPOSER = new Set<TemplateName>(["compose", "announcement"]);
const SYSTEM = TEMPLATE_NAMES.filter((n) => !COMPOSER.has(n));

function preview<N extends TemplateName>(name: N) {
  return renderTemplate(name, TEMPLATES[name].component.PreviewProps as never);
}

afterEach(() => setEmailCopy(undefined));

describe("editable email text", () => {
  it.each(SYSTEM)("%s declares its words, starting with the subject", (name) => {
    const defs = templateText(name);
    expect(defs).not.toBeNull();
    expect(defs!.copy.subject?.default).toBeTruthy();
    for (const [key, entry] of Object.entries(defs!.copy)) {
      expect(key).toMatch(/^[a-z][a-z0-9_]*$/);
      expect(entry.label.trim()).not.toBe("");
    }
    expect(EDITABLE_TEXT_NAMES).toContain(name);
  });

  it("composer emails have no fixed text", () => {
    for (const name of COMPOSER) expect(templateText(name)).toBeNull();
  });

  it.each([...SYSTEM, "_layout" as const])("%s lists every placeholder its defaults use", (name) => {
    const defs = templateText(name)!;
    for (const [key, entry] of Object.entries(defs.copy)) {
      for (const [, placeholder] of entry.default.matchAll(/\{(\w+)\}/g)) {
        expect(defs.vars, `${name}.${key} uses {${placeholder}}`).toContain(placeholder);
      }
    }
  });

  it("keeps the brand name lowercase in every default", () => {
    for (const name of [...SYSTEM, "_layout" as const]) {
      for (const entry of Object.values(templateText(name)!.copy)) expect(entry.default).not.toMatch(/ShakilXVS|SHAKILXVS|ShakilXvs/);
    }
  });

  it.each([
    ["magic-link", "heading"],
    ["invoice-issued", "button"],
    ["security-alert", "heading_new_sign_in"],
  ] as const)("%s uses the owner's wording, and a blank override keeps the default", async (name, key) => {
    const before = await preview(name);

    setEmailCopy({ [name]: { subject: "Owner subject {nope}", [key]: "Owner words here" } });
    const edited = await preview(name);
    expect(edited.subject).toBe("Owner subject {nope}");
    expect(edited.subject).not.toBe(before.subject);
    expect(edited.html).toContain("Owner words here");
    expect(edited.html).not.toBe(before.html);
    expect(edited.text).toContain("Owner words here");

    setEmailCopy({ [name]: { subject: "   ", [key]: "" } });
    const blank = await preview(name);
    expect(blank).toEqual(before);
  });

  it("fills placeholders in the owner's wording", async () => {
    setEmailCopy({ "magic-link": { subject: "Link for {minutes} min", intro: "Valid {minutes} minutes.\n\nSecond paragraph." } });
    const { subject, html, text } = await preview("magic-link");
    expect(subject).toBe("Link for 10 min");
    expect(html).toContain("Valid 10 minutes.");
    expect(text).toContain("Second paragraph.");
  });

  it("picks the variant for the case: support wording, new hire, overdue", async () => {
    setEmailCopy({
      "contact-received": { subject: "General", subject_support: "Support for {name}" },
      "team-invite": { subject: "Plain", subject_hired: "Hired as {role}" },
      "invoice-reminder": { subject: "Due", subject_overdue: "Overdue {invoice}" },
    });
    expect((await preview("contact-received")).subject).toBe("Support for Ayesha");
    const hired = await renderTemplate("team-invite", { ...TEMPLATES["team-invite"].component.PreviewProps, hired: {} });
    expect(hired.subject).toBe("Hired as Frontend engineer");
    expect((await preview("team-invite")).subject).toBe("Plain");
    expect((await preview("invoice-reminder")).subject).toBe("Overdue SX-0031");
  });

  it("shows the shared footer's extra line in a rendered email", async () => {
    const before = await preview("payment-receipt");
    expect(before.text).not.toContain("Registered in Dhaka");

    setEmailCopy({ _layout: { footer_extra: "Registered in Dhaka\nTrade licence 123" } });
    const { html, text } = await preview("payment-receipt");
    expect(html).toContain("Registered in Dhaka");
    expect(html).toContain("Trade licence 123");
    expect(text).toContain("Registered in Dhaka");
  });
});
