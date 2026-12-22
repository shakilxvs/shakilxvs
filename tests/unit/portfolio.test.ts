import { afterEach, describe, expect, it, vi } from "vitest";
import worker from "../../workers/portfolio-proxy/worker";
import { contactHref, normalizeSections, portfolioDataSchema, SECTION_KEYS, visibleLinks, type PortfolioLink } from "@/modules/portfolio/data";
import { detectPlatform, hasIcon } from "@/modules/portfolio/icons";
import { mapPortfolioRequest, portfolioHost } from "@/modules/portfolio/proxy-map";
import { contrast, readableLightBg, resolveTheme, themeWarnings } from "@/modules/portfolio/theme";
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

  it("never routes a reserved name: it goes to that host's own origin", () => {
    for (const n of ["www", "shop", "mail", "task", "api", "admin", "hub", "portal", "dais", "rsend"]) {
      expect(map(`https://${n}.shakilxvs.com/`)).toEqual({ kind: "pass", label: n });
      expect(map(`https://${n}.shakilxvs.com/u/${n}`)).toEqual({ kind: "pass", label: n });
    }
  });

  it("works on another apex (the e2e suite's *.localhost)", () => {
    expect(mapPortfolioRequest("http://maya.localhost:3101/", "http://localhost:3100", "localhost")).toEqual({
      kind: "portfolio",
      username: "maya",
      url: "http://localhost:3100/u/maya",
    });
    expect(mapPortfolioRequest("http://www.localhost:3101/", "http://localhost:3100", "localhost")).toEqual({ kind: "pass", label: "www" });
  });

  it("returns not-found for invalid and nested names, and for other hosts", () => {
    expect(map("https://ab.shakilxvs.com/")).toMatchObject({ kind: "not-found", reason: "username" });
    expect(map("https://9lives.shakilxvs.com/")).toMatchObject({ kind: "not-found", reason: "username", username: "9lives" });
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

  it("gives website links the globe, and every address an icon of its own drawing", () => {
    // The studio's own pages read as a website (globe), never a plus.
    expect(detectPlatform("https://shakilxvs.com").key).toBe("link");
    expect(detectPlatform("https://shakilxvs.com/contact").key).toBe("link");
    expect(detectPlatform("https://www.maya.design/").key).toBe("link");
    expect(detectPlatform("sms:+8801711000000").key).toBe("chat");
    const urls = [
      "https://instagram.com/a", "https://linkedin.com/in/a", "https://lnkd.in/a", "https://x.com/a", "https://twitter.com/a",
      "https://github.com/a", "https://gitlab.com/a", "https://youtube.com/@a", "https://youtu.be/a", "https://tiktok.com/@a",
      "https://facebook.com/a", "https://fb.me/a", "https://dribbble.com/a", "https://behance.net/a", "https://wa.me/1",
      "https://t.me/a", "https://open.spotify.com/a", "https://medium.com/@a", "https://a.substack.com", "https://figma.com/@a",
      "https://calendly.com/a", "https://cal.com/a", "https://threads.net/@a", "https://pinterest.com/a", "https://bsky.app/profile/a",
      "https://discord.gg/a", "https://twitch.tv/a", "https://mastodon.social/@a", "https://soundcloud.com/a", "https://notion.site/a",
      "https://docs.google.com/a", "https://shakilxvs.com", "https://example.org", "mailto:a@b.co", "tel:+1", "sms:+1", "not a url", "",
    ];
    for (const u of urls) expect(hasIcon(detectPlatform(u).key), u).toBe(true);
  });
});

describe("portfolio theme", () => {
  it("keeps text readable on every preset in light and dark", () => {
    for (const preset of ["lilac", "peach", "sage", "mint", "butter", "rose", "night"] as const) {
      const r = resolveTheme({ preset, mode: "auto", panel: null, accent: null, background: null, font: "sora", shape: "rounded", fill: "soft" });
      for (const p of [r.light, r.dark]) {
        expect(contrast(p.text, p.bg)).toBeGreaterThanOrEqual(7);
        expect(contrast(p.panelInk, p.panel)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(p.accentInk, p.accent)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("warns about a custom colour that can't carry text", () => {
    const base = { preset: "lilac", mode: "light", panel: null, background: null, font: "sora", shape: "rounded", fill: "solid" } as const;
    expect(themeWarnings({ ...base, accent: "#FFFF66" })).toEqual(["Your accent is hard to see on the light background."]);
    expect(themeWarnings({ ...base, accent: "#3B2A8F" })).toEqual([]);
    expect(themeWarnings({ ...base, accent: null })).toEqual([]);
  });

  it("uses a custom page background, lightened only as far as text needs", () => {
    const base = { preset: "lilac", mode: "auto", panel: null, accent: null, font: "sora", shape: "rounded", fill: "soft" } as const;
    expect(resolveTheme({ ...base, background: "#FFF4E8" }).light.bg).toBe("#FFF4E8");
    expect(themeWarnings({ ...base, background: "#FFF4E8" })).toEqual([]);
    for (const bg of ["#000000", "#3B2A8F", "#FF0000", "#7F7F7F"]) {
      const r = resolveTheme({ ...base, background: bg });
      expect(contrast(r.light.muted, r.light.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(r.dark.text, r.dark.bg)).toBeGreaterThanOrEqual(7);
      expect(readableLightBg(bg)).not.toBe(bg);
      expect(themeWarnings({ ...base, background: bg })).toContain("Your page background was lightened so text stays readable.");
    }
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

describe("portfolio sections", () => {
  it("defaults to every section, in order, all shown", () => {
    const d = portfolioDataSchema.parse({ name: "Maya" });
    expect(d.sections).toEqual(SECTION_KEYS.map((key) => ({ key, hidden: false })));
  });

  it("keeps the member's order, drops repeats and adds missing sections at the end", () => {
    expect(
      normalizeSections([
        { key: "work" },
        { key: "links", hidden: true },
        { key: "work", hidden: true },
      ]),
    ).toEqual([
      { key: "work", hidden: false },
      { key: "links", hidden: true },
      { key: "contact", hidden: false },
      { key: "socials", hidden: false },
    ]);
    expect(portfolioDataSchema.safeParse({ name: "Maya", sections: [{ key: "about" }] }).success).toBe(false);
  });
});

describe("portfolio Worker", () => {
  afterEach(() => vi.unstubAllGlobals());
  const call = (url: string, init?: RequestInit) => worker.fetch(new Request(url, init));

  it("hands a reserved host to its own origin, untouched", async () => {
    const upstream = vi.fn(async () => new Response("the shop", { status: 200 }));
    vi.stubGlobal("fetch", upstream);
    const res = await call("https://shop.shakilxvs.com/cart");
    expect(await res.text()).toBe("the shop");
    expect((upstream.mock.calls[0] as unknown[])[0]).toBeInstanceOf(Request);
    expect(((upstream.mock.calls[0] as unknown[])[0] as Request).url).toBe("https://shop.shakilxvs.com/cart");
  });

  it("shows the branded 404 for a reserved host with no origin of its own", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 530 })));
    const res = await call("https://api.shakilxvs.com/");
    expect(res.status).toBe(404);
    const html = await res.text();
    expect(html).toContain("Nothing here yet");
    expect(html).toContain('href="https://shakilxvs.com"');
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("no route"))));
    expect((await call("https://api.shakilxvs.com/")).status).toBe(404);
  });

  it("proxies a member page to /u/<name> and brands its 404", async () => {
    const upstream = vi.fn(async (url: string) => new Response(url.endsWith("/u/maya") ? "maya" : "", { status: url.endsWith("/u/maya") ? 200 : 404 }));
    vi.stubGlobal("fetch", upstream);
    expect(await (await call("https://maya.shakilxvs.com/")).text()).toBe("maya");
    const init = (upstream.mock.calls[0] as unknown[])[1] as RequestInit;
    expect(new Headers(init.headers).get("x-forwarded-host")).toBe("maya.shakilxvs.com");
    expect(new Headers(init.headers).has("cookie")).toBe(false);
    const gone = await call("https://nobody.shakilxvs.com/");
    expect(gone.status).toBe(404);
    const html = await gone.text();
    expect(html).toContain("<strong>nobody.shakilxvs.com</strong>");
    expect(html).toContain("Go to shakilxvs.com");
  });

  it("escapes the name it shows and refuses writes other than the view beacon", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("ok")));
    expect(await (await call("https://x--y.shakilxvs.com/")).text()).toContain("x--y.shakilxvs.com");
    expect((await call("https://maya.shakilxvs.com/", { method: "POST", body: "x" })).status).toBe(405);
    expect((await call("https://maya.shakilxvs.com/api/portfolio/hit", { method: "POST", body: "{}" })).status).toBe(200);
  });
});
