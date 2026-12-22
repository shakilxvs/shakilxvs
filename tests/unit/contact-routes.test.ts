import { describe, expect, it } from "vitest";
import { INQUIRY_TYPES } from "@/lib/db/schema";
import { contactFromFormData, normalizeUrl, parseContact } from "@/modules/inquiries/contact-schema";
import { contactEmailProps } from "@/modules/inquiries/notify";
import { CONTACT_ROUTES, INQUIRY_TYPE_LABELS, SHORT_ROUTES, contactHref, contactRoute, inquiryTypeLabel, routeFromPath } from "@/modules/inquiries/routes";
import { contactToInquiry } from "@/modules/inquiries/store";

const BASE = { name: "Ayesha Rahman", email: "ayesha@example.com", company: "", message: "Hello there.", consent: "on" };

function fd(values: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
}

describe("contact routes", () => {
  it("has the six routes the directive lists, each with a stored inquiry type", () => {
    expect(CONTACT_ROUTES.map((r) => r.slug)).toEqual(["project", "general", "partnership", "consultation", "client-support", "project-support"]);
    for (const r of CONTACT_ROUTES) expect(INQUIRY_TYPES).toContain(r.type);
    expect(new Set(CONTACT_ROUTES.map((r) => r.type)).size).toBe(6);
  });

  it("keeps the older types valid and labels every type", () => {
    for (const t of ["project", "partnership", "consultation", "support", "general"]) expect(INQUIRY_TYPES).toContain(t);
    for (const t of INQUIRY_TYPES) expect(INQUIRY_TYPE_LABELS[t]).toBeTruthy();
    expect(inquiryTypeLabel("project_support")).toBe("Existing project support");
    expect(inquiryTypeLabel("made_up")).toBe("Made up");
  });

  it("maps paths and ?type= values to routes", () => {
    expect(routeFromPath("/contact").slug).toBe("project");
    expect(routeFromPath("/contact/partnership").slug).toBe("partnership");
    expect(routeFromPath("/contact/client-support/").slug).toBe("client-support");
    expect(routeFromPath("/contact/nope").slug).toBe("project");
    expect(contactRoute("partnership")?.slug).toBe("partnership");
    expect(contactRoute("client_support")?.slug).toBe("client-support");
    expect(contactRoute(" Project-Support ")?.slug).toBe("project-support");
    expect(contactRoute("support")).toBeUndefined();
    expect(contactRoute(null)).toBeUndefined();
    expect(contactHref("project")).toBe("/contact");
    expect(contactHref("consultation")).toBe("/contact/consultation");
  });

  it("never names a field after the honeypot", () => {
    for (const r of CONTACT_ROUTES) for (const f of r.fields) expect(f.name).not.toBe("website");
  });
});

describe("normalizeUrl", () => {
  it("accepts web addresses and adds https:// when missing", () => {
    expect(normalizeUrl("example.com")).toBe("https://example.com/");
    expect(normalizeUrl(" https://shop.example.co.uk/a?b=1 ")).toBe("https://shop.example.co.uk/a?b=1");
    expect(normalizeUrl("http://example.com")).toBe("http://example.com/");
  });

  it("rejects other schemes, bare words and credentials", () => {
    for (const bad of ["", "javascript:alert(1)", "ftp://example.com", "localhost", "not a url", "https://user:pw@example.com", "mailto:a@b.com"]) {
      expect(normalizeUrl(bad), bad).toBeNull();
    }
  });
});

describe("parseContact", () => {
  it("accepts a valid form for each short route and returns its extras", () => {
    const extras: Record<string, Record<string, string>> = {
      general: { subject: "" },
      partnership: { partnershipType: "Referral", companyUrl: "northwind.example" },
      consultation: { topic: "Code or security review", stack: "Next.js" },
      "client-support": { reference: "INV-1001", urgency: "Normal" },
      "project-support": { projectUrl: "https://example.com", urgency: "Urgent" },
    };
    for (const r of SHORT_ROUTES) {
      const res = parseContact(r.slug, { ...BASE, ...extras[r.slug] });
      expect(res.ok, r.slug).toBe(true);
      if (res.ok) {
        expect(res.data.route.slug).toBe(r.slug);
        expect(Object.keys(res.data.extras).sort()).toEqual(r.fields.map((f) => f.name).sort());
      }
    }
    const p = parseContact("partnership", { ...BASE, ...extras.partnership });
    expect(p.ok && p.data.extras.companyUrl).toBe("https://northwind.example/");
  });

  it("rejects the project route and unknown routes (the brief has its own schema)", () => {
    expect(parseContact("project", BASE)).toEqual({ ok: false, unknownRoute: true });
    expect(parseContact("nope", BASE)).toEqual({ ok: false, unknownRoute: true });
  });

  it("reports each problem against its field", () => {
    const res = parseContact("project-support", { name: " ", email: "nope", message: "", consent: "", projectUrl: "javascript:x", urgency: "Whenever" });
    expect(res.ok).toBe(false);
    if (res.ok || res.unknownRoute) return;
    const fields = res.error.issues.map((i) => String(i.path[0]));
    expect(fields).toEqual(expect.arrayContaining(["name", "email", "message", "consent", "projectUrl", "urgency"]));
  });

  it("requires a project address for existing project support but not a company site for partnerships", () => {
    expect(parseContact("project-support", { ...BASE, projectUrl: "", urgency: "Normal" }).ok).toBe(false);
    expect(parseContact("partnership", { ...BASE, partnershipType: "Referral", companyUrl: "" }).ok).toBe(true);
    expect(parseContact("partnership", { ...BASE, partnershipType: "", companyUrl: "" }).ok).toBe(false);
  });

  it("caps lengths", () => {
    expect(parseContact("general", { ...BASE, subject: "x".repeat(121) }).ok).toBe(false);
    expect(parseContact("general", { ...BASE, message: "x".repeat(4001) }).ok).toBe(false);
  });

  it("reads only the chosen route's fields from FormData, with a trimmed email", () => {
    const read = contactFromFormData(fd({ route: "consultation", ...BASE, email: "  a@example.com ", topic: "AI and automation", urgency: "Urgent", website: "bot" }));
    expect(read.route).toBe("consultation");
    expect(read.values.email).toBe("a@example.com");
    expect(read.values.topic).toBe("AI and automation");
    expect(read.values).not.toHaveProperty("urgency");
    expect(read.values).not.toHaveProperty("website");
  });
});

describe("saving and emails", () => {
  it("stores the route's type, the shared fields and only the filled extras", () => {
    const res = parseContact("client-support", { ...BASE, company: "Northwind", reference: "", urgency: "Urgent" });
    if (!res.ok) throw new Error("expected a valid form");
    const row = contactToInquiry(res.data, "CO-TEST1234");
    expect(row).toMatchObject({ ref: "CO-TEST1234", type: "client_support", source: "form", name: "Ayesha Rahman", company: "Northwind", message: "Hello there." });
    expect(row.details).toEqual({ urgency: "Urgent", consent: true });
  });

  it("builds the confirmation and alert props with the topic and a link to the inbox item", () => {
    const res = parseContact("partnership", { ...BASE, partnershipType: "Referral", companyUrl: "" });
    if (!res.ok) throw new Error("expected a valid form");
    const p = contactEmailProps(res.data, "CO-1", "abc", "https://site");
    expect(p.received).toEqual({ name: "Ayesha Rahman", topic: "Business partnership", support: false, reference: "CO-1", facts: [{ label: "Kind of partnership", value: "Referral" }] });
    expect(p.alert).toMatchObject({ topic: "Business partnership", email: "ayesha@example.com", company: undefined, adminUrl: "https://site/admin/inquiries/abc" });
    const s = parseContact("project-support", { ...BASE, projectUrl: "example.com", urgency: "Normal" });
    if (!s.ok) throw new Error("expected a valid form");
    expect(contactEmailProps(s.data, "CO-2", null, "https://site").received.support).toBe(true);
  });
});
