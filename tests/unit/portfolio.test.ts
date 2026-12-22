import { describe, expect, it } from "vitest";
import { contactHref, portfolioDataSchema, visibleLinks, type PortfolioLink } from "@/modules/portfolio/data";
import { detectPlatform } from "@/modules/portfolio/icons";
import { mapPortfolioRequest, portfolioHost } from "@/modules/portfolio/proxy-map";
import { contrast, resolveTheme, themeWarnings } from "@/modules/portfolio/theme";
import { checkUsername, normalizeUsername, RESERVED_USERNAMES } from "@/modules/portfolio/username";
import { portfolioPublicUrl, portfolioUrl, subdomainsLive } from "@/modules/portfolio/urls";
import { buildVcard, vcardEscape } from "@/modules/portfolio/vcard";

describe("portfolio usernames", () => {
  it("accepts plain DNS-safe names", () => {
    for (const n of ["ana", "shakil", "maya-rahman", "dev2", "a1b2c3"]) expect(checkUsername(n)).toEqual({ ok: true });
  });

  it("refuses names of the wrong length", () => {
    expect(checkUsername("ab")).toMatchObject({ ok: false, reason: "length" });
    expect(checkUsername("a".repeat(31))).toMatchObject({ ok: false, reason: "length" });
  });

  it("refuses characters a subdomain cannot carry or that look odd", () => {
    for (const n of ["Ana", "ana_b", "1ana", "-ana", "ana-", "an--a", "xn--abc", "ana.b", "añá"]) {
      expect(checkUsername(n)).toMatchObject({ ok: false, reason: "chars" });
    }
  });

  it("reserves every name the zone and the studio use", () => {
    for (const n of ["www", "shop", "task", "mail", "send", "rsend", "admin", "api", "app", "hub", "portal", "dais", "status", "blog", "help", "support", "shakilxvs"]) {
      expect(RESERVED_USERNAMES.has(n)).toBe(true);
      expect(checkUsername(n)).toMatchObject({ ok: false, reason: "reserved" });
    }
  });

  it("normalizes what people type", () => {
    expect(normalizeUsername("  Maya Rahman ")).toBe("maya-rahman");
    expect(normalizeUsername("maya__rahman..dev")).toBe("maya-rahman-dev");
    expect(normalizeUsername("--Ünïcode!--")).toBe("ncode");
    expect(normalizeUsername("x".repeat(40))).toHaveLength(30);
  });
});

describe("portfolio proxy mapping", () => {
  const map = (url: string) => mapPortfolioRequest(url, "https://shakilxvs.com");

  it("maps a member's subdomain to /u/<name>", () => {
    expect(map("https://maya.shakilxvs.com/")).toEqual({ kind: "portfolio", username: "maya", url: "https://shakilxvs.com/u/maya" });
    expect(map("https://Maya.SHAKILXVS.com./")).toMatchObject({ kind: "portfolio", username: "maya" });
  });

  it("maps the vCard and OG image, and drops page query strings", () => {
    expect(map("https://maya.shakilxvs.com/vcard")).toMatchObject({ url: "https://shakilxvs.com/u/maya/vcard" });
    expect(map("https://maya.shakilxvs.com/?utm_source=ig")).toMatchObject({ url: "https://shakilxvs.com/u/maya" });
    expect(map("https://maya.shakilxvs.com/opengraph-image?v=3")).toMatchObject({ url: "https://shakilxvs.com/u/maya/opengraph-image?v=3" });
    expect(map("https://maya.shakilxvs.com/vcard/")).toMatchObject({ url: "https://shakilxvs.com/u/maya/vcard" });
  });

  it("passes shared assets, the view counter and BotID files straight through", () => {
    expect(map("https://maya.shakilxvs.com/_next/static/chunks/a.js?x=1")).toEqual({ kind: "asset", url: "https://shakilxvs.com/_next/static/chunks/a.js?x=1" });
    expect(map("https://maya.shakilxvs.com/api/portfolio/hit")).toEqual({ kind: "asset", url: "https://shakilxvs.com/api/portfolio/hit" });
    expect(map("https://maya.shakilxvs.com/favicon.ico")).toMatchObject({ kind: "asset" });
    expect(map("https://maya.shakilxvs.com/fonts/sora.woff2")).toMatchObject({ kind: "asset" });
    expect(map("https://maya.shakilxvs.com/149e9513-01fa-4fb0-aad4-566afd725d1b/2d206a39-8ed7-437e-a3be-862e0f06eea3/a-4-a/c.js")).toMatchObject({ kind: "asset" });
  });

  it("never reaches the rest of the app through a member's address", () => {
    for (const p of ["/admin", "/hub", "/api/auth/session", "/u/other", "/team", "/login", "/../admin"]) {
      expect(map(`https://maya.shakilxvs.com${p}`)).toMatchObject({ kind: "not-found", reason: "path" });
    }
  });

  it("returns not-found for reserved, invalid and nested names, and for other hosts", () => {
    expect(map("https://admin.shakilxvs.com/")).toMatchObject({ kind: "not-found", reason: "username", username: "admin" });
    expect(map("https://www.shakilxvs.com/")).toMatchObject({ kind: "not-found", reason: "username" });
    expect(map("https://ab.shakilxvs.com/")).toMatchObject({ kind: "not-found", reason: "username" });
    expect(map("https://a.b.shakilxvs.com/")).toMatchObject({ kind: "not-found", reason: "host" });
    expect(map("https://shakilxvs.com/")).toMatchObject({ kind: "not-found", reason: "host" });
    expect(map("https://maya.example.com/")).toMatchObject({ kind: "not-found", reason: "host" });
    expect(map("https://evilshakilxvs.com/")).toMatchObject({ kind: "not-found", reason: "host" });
  });

  it("builds the public host", () => {
    expect(portfolioHost("maya")).toBe("maya.shakilxvs.com");
  });
});

describe("portfolio data", () => {
  const link = (over: Partial<PortfolioLink>): PortfolioLink => ({ id: "abcdef12", label: "x", url: "https://x.com", thumb: null, hidden: false, startsAt: null, endsAt: null, ...over }) as PortfolioLink;

  it("shows only links that are visible right now", () => {
    const now = new Date("2026-12-22T12:00:00Z");
    const links = [
      link({ id: "aaaaaa01" }),
      link({ id: "aaaaaa02", hidden: true }),
      link({ id: "aaaaaa03", startsAt: "2026-12-23T00:00:00Z" }),
      link({ id: "aaaaaa04", endsAt: "2026-12-22T11:00:00Z" }),
      link({ id: "aaaaaa05", startsAt: "2026-12-01T00:00:00Z", endsAt: "2027-01-01T00:00:00Z" }),
    ];
    expect(visibleLinks(links, now).map((l) => l.id)).toEqual(["aaaaaa01", "aaaaaa05"]);
  });

  it("fills sensible defaults from a name alone", () => {
    const d = portfolioDataSchema.parse({ name: "Maya Rahman" });
    expect(d.theme).toMatchObject({ preset: "lilac", mode: "auto", font: "sora" });
    expect(d.links).toEqual([]);
    expect(d.vcard).toBe(true);
  });

  it("refuses unsafe link addresses and bad contact values", () => {
    expect(portfolioDataSchema.safeParse({ name: "M", links: [link({ url: "javascript:alert(1)" })] }).success).toBe(false);
    expect(portfolioDataSchema.safeParse({ name: "M", contact: { kind: "email", value: "nope" } }).success).toBe(false);
    expect(portfolioDataSchema.safeParse({ name: "M", contact: { kind: "booking", value: "http://cal.com/x" } }).success).toBe(false);
  });

  it("builds contact hrefs", () => {
    expect(contactHref({ kind: "whatsapp", value: "+880 1711-000000", label: "" })).toBe("https://wa.me/8801711000000");
    expect(contactHref({ kind: "email", value: "a@b.co", label: "" })).toBe("mailto:a@b.co");
    expect(contactHref({ kind: "none", value: "", label: "" })).toBeNull();
  });

  it("detects a link's platform from its address", () => {
    expect(detectPlatform("https://www.instagram.com/maya").key).toBe("instagram");
    expect(detectPlatform("https://github.com/maya").key).toBe("github");
    expect(detectPlatform("mailto:a@b.co").key).toBe("mail");
    expect(detectPlatform("https://example.org").key).toBe("link");
  });
});

describe("portfolio theme", () => {
  it("keeps text readable on every preset in light and dark", () => {
    for (const preset of ["lilac", "peach", "sage", "mint", "butter", "rose", "night"] as const) {
      const r = resolveTheme({ preset, mode: "auto", panel: null, accent: null, font: "sora", shape: "rounded", fill: "soft" });
      for (const p of [r.light, r.dark]) {
        expect(contrast(p.text, p.bg)).toBeGreaterThanOrEqual(7);
        expect(contrast(p.panelInk, p.panel)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(p.accentInk, p.accent)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("warns about a custom colour that can't carry text", () => {
    const base = { preset: "lilac", mode: "light", panel: null, font: "sora", shape: "rounded", fill: "solid" } as const;
    expect(themeWarnings({ ...base, accent: "#FFFF66" })).toEqual(["Your accent is hard to see on the light background."]);
    expect(themeWarnings({ ...base, accent: "#3B2A8F" })).toEqual([]);
    expect(themeWarnings({ ...base, accent: null })).toEqual([]);
  });
});

describe("portfolio vCard", () => {
  it("escapes and folds per RFC 2426", () => {
    expect(vcardEscape("a,b;c\\d\ne")).toBe("a\\,b\\;c\\\\d\\ne");
    const d = portfolioDataSchema.parse({ name: "Maya Rahman", title: "Designer", bio: "x".repeat(200), contact: { kind: "email", value: "maya@example.com" } });
    const card = buildVcard(d, "https://maya.shakilxvs.com");
    expect(card.startsWith("BEGIN:VCARD\r\nVERSION:3.0\r\nN:Rahman;Maya;;;\r\nFN:Maya Rahman\r\n")).toBe(true);
    expect(card).toContain("EMAIL;TYPE=INTERNET:maya@example.com\r\n");
    expect(card).toContain("URL:https://maya.shakilxvs.com\r\n");
    expect(card.endsWith("END:VCARD\r\n")).toBe(true);
    for (const line of card.split("\r\n")) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
  });
});

describe("portfolio addresses", () => {
  const prod = { VERCEL_ENV: "production" };
  it("stays on shakilxvs.com/u/<name> until subdomains are switched on", () => {
    expect(subdomainsLive(prod)).toBe(false);
    expect(portfolioPublicUrl("maya", prod)).toBe("https://shakilxvs.com/u/maya");
    expect(portfolioUrl("maya", "/vcard", { BETTER_AUTH_URL: "http://localhost:3100" })).toBe("http://localhost:3100/u/maya/vcard");
  });
  it("uses the subdomain in production once switched on", () => {
    const on = { ...prod, PORTFOLIO_SUBDOMAINS: "on" };
    expect(subdomainsLive(on)).toBe(true);
    expect(portfolioPublicUrl("maya", on)).toBe("https://maya.shakilxvs.com");
    expect(subdomainsLive({ VERCEL_ENV: "preview", PORTFOLIO_SUBDOMAINS: "on" })).toBe(false);
  });
});
