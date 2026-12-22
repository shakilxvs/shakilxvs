import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_EMAIL_BRAND, setEmailBrand } from "../../emails/_components/brand";
import { setEmailCopy } from "../../emails/_components/copy";

// The site's footer facts and the saved email text, as loadEmailBrand reads them.
const state = vi.hoisted(() => ({ layout: undefined as Record<string, string> | undefined }));

vi.mock("@/modules/settings", () => ({
  getSiteSettings: async () => ({ contactEmail: "studio@example.com" }),
  getSocialProfiles: async () => [{ label: "Dribbble", href: "https://dribbble.com/example" }],
}));
vi.mock("@/modules/site/site-queries", () => ({
  getSiteGlobals: async () => ({
    footer: { tagline: "Design and code from Dhaka." },
    contact: { city: "Dhaka", country: "Bangladesh", address: "House 12, Road 4", phone: "+880 1700 000000" },
  }),
}));
vi.mock("@/modules/content/source", () => ({
  CONTENT_TAGS: { email: "email" },
  readContent: async () => (state.layout ? { _layout: state.layout } : {}),
}));

const { loadEmailBrand, renderEmail } = await import("@/modules/email");
const { clean, saveEmailCopy } = await import("@/modules/email/copy-store");

beforeEach(() => {
  state.layout = undefined;
});
afterEach(() => {
  setEmailBrand(undefined);
  setEmailCopy(undefined);
});

const ALL_OFF = { show_tagline: "off", show_address: "off", show_email: "off", show_phone: "off", show_socials: "off" };

describe("email footer switches", () => {
  it("shows only the contact email while the switches are untouched", async () => {
    expect(await loadEmailBrand()).toEqual({ ...DEFAULT_EMAIL_BRAND, tagline: "", addressLines: [], phone: "", email: "studio@example.com", socials: [] });
  });

  it("shows every line once all switches are on", async () => {
    state.layout = { show_tagline: "on", show_address: "on", show_email: "on", show_phone: "on", show_socials: "on" };
    expect(await loadEmailBrand()).toEqual({
      ...DEFAULT_EMAIL_BRAND,
      tagline: "Design and code from Dhaka.",
      addressLines: ["House 12, Road 4", "Dhaka, Bangladesh"],
      phone: "+880 1700 000000",
      email: "studio@example.com",
      socials: [{ label: "Dribbble", href: "https://dribbble.com/example" }],
    });
  });

  it("leaves switched-off lines out, without falling back to the built-in tagline or email", async () => {
    state.layout = ALL_OFF;
    const brand = await loadEmailBrand();
    expect(brand).toEqual({ ...DEFAULT_EMAIL_BRAND, tagline: "", addressLines: [], phone: "", email: "", socials: [] });
    expect(brand.company).toBe("shakilxvs");
  });

  it("hides only the lines that are off", async () => {
    state.layout = { show_phone: "off", show_socials: "off", show_tagline: "on", show_address: "on" };
    const brand = await loadEmailBrand();
    expect(brand.phone).toBe("");
    expect(brand.socials).toEqual([]);
    expect(brand.tagline).toBe("Design and code from Dhaka.");
    expect(brand.email).toBe("studio@example.com");
    expect(brand.addressLines).toEqual(["House 12, Road 4", "Dhaka, Bangladesh"]);
  });

  it("renders the email without those lines and their separators, keeping the required ones", async () => {
    state.layout = ALL_OFF;
    const { html, text } = await renderEmail("announcement", {
      subject: "Studio news",
      heading: "Studio news",
      markdown: "Hello.",
      unsubscribeUrl: "https://shakilxvs.com/unsubscribe?t=x",
    } as never);
    for (const gone of ["Design and code from Dhaka.", "House 12", "Bangladesh", "+880", "studio@example.com", "Dribbble", DEFAULT_EMAIL_BRAND.tagline, DEFAULT_EMAIL_BRAND.email]) {
      expect(html).not.toContain(gone);
      expect(text).not.toContain(gone);
    }
    expect(html).not.toContain("shakilxvs · "); // no tagline separator
    expect(text).toMatch(/Unsubscribe.*·.*Privacy/);
    expect(text).toContain("shakilxvs");
    expect(text).toContain("Privacy");
    expect(text).toContain("Unsubscribe");
  });

  it("previews unsaved switches", async () => {
    const { html } = await renderEmail("announcement", { subject: "s", heading: "s", markdown: "Hi." } as never, {
      template: "_layout",
      copy: { show_email: "off", show_tagline: "on" },
    });
    expect(html).not.toContain("studio@example.com");
    expect(html).toContain("Design and code from Dhaka.");
  });

  it("stores a switch only when it differs from its default", async () => {
    expect(clean("_layout", { show_email: "off", show_phone: "on", show_tagline: "maybe", footer_extra: "Hi" })).toEqual({ show_email: "off", show_phone: "on", footer_extra: "Hi" });
    const saved: unknown[] = [];
    const db = {
      insert: () => ({ values: (v: unknown) => ({ onConflictDoUpdate: async () => void saved.push(v) }) }),
      delete: () => ({ where: async () => void saved.push("deleted") }),
    };
    expect(await saveEmailCopy(db as never, "_layout", { show_email: "off", show_phone: "on" }, null)).toEqual({ show_email: "off", show_phone: "on" });
    expect(await saveEmailCopy(db as never, "_layout", { show_email: "on", show_phone: "off" }, null)).toEqual({});
    expect(saved.at(-1)).toBe("deleted");
  });
});
