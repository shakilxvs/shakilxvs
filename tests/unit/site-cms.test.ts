import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SYSTEM_COPY } from "@/lib/copy/system";
import { draftSchema, sectionProblems } from "@/modules/site/admin-schema";
import { DEFAULT_ERRORS } from "@/modules/site/globals";
import { isSafeHref, parseProps } from "@/modules/site/fields";
import {
  DEFAULT_FOOTER,
  DEFAULT_NAV,
  GLOBAL_KEYS,
  GLOBALS,
  copyrightLine,
  editableGlobal,
  navRules,
  parseGlobal,
  resolveGlobal,
  visibleFooterColumns,
} from "@/modules/site/globals";
import { seedPage, seedSnapshot } from "@/modules/site/seed-pages";
import { toEmbedUrl } from "@/modules/site/sections/blocks.defs";
import { LIBRARY_TYPES, SECTION_DEFS, SYSTEM_PAGES, sectionDef, sectionTypesFor } from "@/modules/site/sections/registry";
import { ROUTE_SLUGS, RESERVED_SLUGS, slugProblem } from "@/modules/site/slugs";
import { STRING_DEFS, STRING_KEYS, fmt, resolveStrings, t } from "@/modules/site/strings";
import { DEFAULT_THEME, contrastIssues, contrastRatio, resolveTheme, themeCss, themeSchema } from "@/modules/site/theme";

describe("section schemas", () => {
  it("has unique section types", () => {
    const types = SECTION_DEFS.map((d) => d.type);
    expect(new Set(types).size).toBe(types.length);
  });

  it.each(SECTION_DEFS.map((d) => [d.type, d] as const))("%s: its defaults pass its own schema", (_type, def) => {
    const r = parseProps(def.fields, def.defaults, def.defaults);
    expect(r.ok ? [] : r.errors).toEqual([]);
  });

  it.each(SYSTEM_PAGES.map((p) => [p.slug, p] as const))("built-in page %s seeds only valid, known sections", (_slug, p) => {
    const snap = seedSnapshot(p);
    expect(snap.sections.length).toBeGreaterThan(0);
    for (const s of snap.sections) expect(sectionDef(s.type), s.type).toBeDefined();
    expect(sectionProblems(snap.sections.map((s) => ({ ...s, id: crypto.randomUUID() })))).toEqual([]);
  });

  it("has a seed for every public page and none for unknown slugs", () => {
    for (const slug of ["home", "services", "work", "about", "team", "careers", "insights", "log", "contact", "privacy", "terms", "shop", "identity"]) {
      expect(seedPage(slug), slug).not.toBeNull();
    }
    expect(seedPage("nope")).toBeNull();
  });

  it("offers library blocks on every page and a page's own types only on that page", () => {
    const lib = ["rich_text", "image_text", "gallery", "cta", "faq", "stats", "logos", "testimonials", "embed", "spacer"];
    for (const type of lib) expect(LIBRARY_TYPES).toContain(type);
    const home = sectionTypesFor("home").map((d) => d.type);
    expect(home).toContain("home.hero");
    expect(home).toContain("rich_text");
    expect(sectionTypesFor("my-landing").map((d) => d.type)).not.toContain("home.hero");
  });

  it("rejects unsafe links in section props", () => {
    const def = sectionDef("cta")!;
    const linkKey = def.fields.find((f) => f.kind === "link")?.key;
    expect(linkKey).toBeDefined();
    const bad = parseProps(def.fields, def.defaults, { [linkKey!]: { label: "Go", href: "javascript:alert(1)" } });
    expect(bad.ok).toBe(false);
    expect(isSafeHref("/about")).toBe(true);
    expect(isSafeHref("https://example.com/x")).toBe(true);
    expect(isSafeHref("mailto:hey@example.com")).toBe(true);
    expect(isSafeHref("//evil.example")).toBe(false);
    expect(isSafeHref("data:text/html,hi")).toBe(false);
  });

  it("validates a draft's shape but not its field content", () => {
    const sections = [{ id: crypto.randomUUID(), type: "rich_text", props: { body: 1 }, visible: true }];
    const ok = draftSchema.safeParse({ title: "Landing", seo: {}, sections });
    expect(ok.success).toBe(true);
    expect(sectionProblems(sections)).toHaveLength(1);
    expect(draftSchema.safeParse({ title: "x", seo: {}, sections: [{ ...sections[0], type: "made.up" }] }).success).toBe(false);
    expect(draftSchema.safeParse({ title: "x", seo: {}, sections: [sections[0], sections[0]] }).success).toBe(false);
  });
});

describe("embeds", () => {
  it("turns watch links into privacy-friendly players and refuses other hosts", () => {
    expect(toEmbedUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/);
    expect(toEmbedUrl("https://vimeo.com/76979871")).toMatch(/^https:\/\/player\.vimeo\.com\/video\/76979871/);
    expect(toEmbedUrl("https://evil.example/embed")).toBeNull();
    expect(toEmbedUrl("https://www.google.com/search?q=x")).toBeNull();
    expect(toEmbedUrl("javascript:alert(1)")).toBeNull();
  });
});

describe("nav rules", () => {
  it("accepts today's menus", () => {
    expect(navRules(DEFAULT_NAV, DEFAULT_FOOTER)).toEqual([]);
  });

  it("keeps Careers out of the header and in the footer", () => {
    const nav = { ...DEFAULT_NAV, items: [...DEFAULT_NAV.items, { label: "Careers", href: "/careers", children: [] }] };
    expect(navRules(nav, null)).toHaveLength(1);
    const footer = { ...DEFAULT_FOOTER, columns: DEFAULT_FOOTER.columns.map((c) => ({ ...c, links: c.links.filter((l) => l.href !== "/careers") })) };
    expect(navRules(null, footer)).toHaveLength(1);
  });

  it("keeps the shop link out of the header, including sub-items and the button", () => {
    const sub = { ...DEFAULT_NAV, items: [{ label: "More", href: "/about", children: [{ label: "Shop", href: "/shop" }] }] };
    expect(navRules(sub, null)).toHaveLength(1);
    expect(navRules({ ...DEFAULT_NAV, cta: { label: "Buy", href: "/shop/x" } }, null)).toHaveLength(1);
  });

  it("shows the footer shop link only while the shop is on, pointed at the shop home", () => {
    const off = visibleFooterColumns(DEFAULT_FOOTER, false, "https://shop.example.com/");
    expect(off.flatMap((c) => c.links).some((l) => l.label === "Shop")).toBe(false);
    const on = visibleFooterColumns(DEFAULT_FOOTER, true, "https://shop.example.com/");
    expect(on[0].links.at(-1)).toEqual({ label: "Shop", href: "https://shop.example.com/" });
  });

  it("refuses a saved menu that breaks a rule", () => {
    const r = parseGlobal("nav", { ...DEFAULT_NAV, items: [{ label: "Jobs", href: "/careers", children: [] }] });
    expect(r.ok).toBe(false);
  });

  it("fills {year} in the copyright line", () => {
    expect(copyrightLine(DEFAULT_FOOTER.copyright, 2031)).toBe("© 2031 shakilxvs. Founded by Shakil Ahmed.");
  });
});

describe("globals", () => {
  it.each(GLOBAL_KEYS)("%s: defaults round-trip through the editor and validation", (key) => {
    const r = parseGlobal(key, editableGlobal(key, null));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toEqual(GLOBALS[key].defaults);
  });

  it("falls back to the default for missing or broken stored values", () => {
    expect(resolveGlobal("nav", null)).toEqual(DEFAULT_NAV);
    expect(resolveGlobal("nav", { items: "garbage" })).toEqual(DEFAULT_NAV);
    expect(resolveGlobal("footer", { tagline: "New line" }).tagline).toBe("New line");
  });
});

describe("strings", () => {
  it("uses the default when there is no override or it is blank", () => {
    const s = resolveStrings({ "nav.menu_open": "   ", "form.newsletter.submit": "Join" });
    expect(s["nav.menu_open"]).toBe(STRING_DEFS["nav.menu_open"].default);
    expect(s["form.newsletter.submit"]).toBe("Join");
    expect(Object.keys(s)).toHaveLength(STRING_KEYS.length);
  });

  it("ignores unknown keys and falls back to the key itself in t()", () => {
    expect(resolveStrings({ "not.a.key": "x" } as Record<string, string>)).not.toHaveProperty("not.a.key");
    expect(t({}, "a11y.skip_to_content")).toBe("Skip to content");
    expect(t({}, "missing.key")).toBe("missing.key");
  });

  it("fills placeholders and leaves unknown ones", () => {
    expect(fmt("Step {n} of {total}", { n: 2, total: 5 })).toBe("Step 2 of 5");
    expect(fmt("Hi {name}", {})).toBe("Hi {name}");
  });
});

describe("theme", () => {
  it("emits no CSS for the default theme", () => {
    expect(themeCss(DEFAULT_THEME)).toBe("");
    expect(themeCss(resolveTheme(null))).toBe("");
  });

  it("emits only what changed", () => {
    const t1 = { ...DEFAULT_THEME, light: { ...DEFAULT_THEME.light, accent: "#cc0055" } };
    expect(themeCss(t1)).toBe("html:root{--accent:#cc0055}");
    const t2 = { ...DEFAULT_THEME, fonts: { display: "fraunces" as const, body: "inter" as const }, typeScale: 1.1 };
    expect(themeCss(t2)).toContain(`--f-display:"Fraunces","Fraunces Fallback"`);
    expect(themeCss(t2)).toContain("--type-scale:1.1");
    const t3 = { ...DEFAULT_THEME, dark: { ...DEFAULT_THEME.dark, bg: "#000000" } };
    expect(themeCss(t3)).toContain('html:root[data-theme="dark"]{--bg:#000000}');
    expect(themeCss(t3)).toContain("prefers-color-scheme:dark");
  });

  it("reads values saved under the pre-redesign defaults as unset", () => {
    const legacy = {
      light: { bg: "#faf8ff", accent: "#5B4BC8", ink: "#222222" },
      dark: { bg: "#0f0d20" },
      radius: { r1: 12, r2: 20, r3: 28, r4: 40 },
      fonts: { display: "sora", body: "inter" },
      typeScale: 1,
    };
    const t = resolveTheme(legacy);
    expect(t.light.bg).toBe(DEFAULT_THEME.light.bg);
    expect(t.light.accent).toBe(DEFAULT_THEME.light.accent);
    expect(t.light.ink).toBe("#222222");
    expect(t.dark.bg).toBe(DEFAULT_THEME.dark.bg);
    expect(t.radius).toEqual(DEFAULT_THEME.radius);
    expect(t.fonts).toEqual(DEFAULT_THEME.fonts);
    expect(themeCss(t)).toBe("html:root{--ink:#222222}");
    // A deliberate choice that is not the old default still wins.
    expect(resolveTheme({ fonts: { display: "fraunces", body: "inter" } }).fonts).toEqual({ display: "fraunces", body: "mona-sans" });
  });

  it("rejects values that could break out of the style tag", () => {
    const bad = { ...DEFAULT_THEME, light: { ...DEFAULT_THEME.light, accent: "red}</style><script>" } };
    expect(themeSchema.safeParse(bad).success).toBe(false);
    expect(resolveTheme(bad)).toEqual(DEFAULT_THEME);
  });

  it("computes WCAG contrast and flags pairs under AA", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 0);
    expect(contrastRatio("#777777", "#777777")).toBeCloseTo(1, 5);
    expect(contrastIssues(DEFAULT_THEME)).toEqual([]);
    const low = { ...DEFAULT_THEME, light: { ...DEFAULT_THEME.light, ink: "#bbbbbb" } };
    const issues = contrastIssues(low);
    expect(issues.some((i) => i.mode === "light" && i.fg === "ink" && i.ratio < 4.5)).toBe(true);
  });
});

describe("custom page slugs", () => {
  it("reserves every top-level route of the app", () => {
    const app = join(process.cwd(), "src/app");
    const dirs = readdirSync(app, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .flatMap((d) => (d.name.startsWith("(") ? readdirSync(join(app, d.name), { withFileTypes: true }).filter((x) => x.isDirectory()).map((x) => x.name) : [d.name]))
      .filter((n) => !n.startsWith("[") && !n.startsWith("_"));
    for (const d of dirs) expect(ROUTE_SLUGS as readonly string[], d).toContain(d);
  });

  it("refuses reserved, malformed and built-in slugs", () => {
    expect(slugProblem("launch-offer")).toBeNull();
    expect(slugProblem("admin")).not.toBeNull();
    expect(slugProblem("home")).not.toBeNull();
    expect(slugProblem("Bad Slug")).not.toBeNull();
    expect(slugProblem("a--b")).not.toBeNull();
    expect(RESERVED_SLUGS.has("about")).toBe(true);
  });

  it("refuses paths the legacy-site redirects answer", () => {
    for (const slug of ["projects", "blog", "reviews", "apps", "files"]) expect(slugProblem(slug), slug).not.toBeNull();
  });
});

describe("Phase 11 fold", () => {
  it("logo strips take the Settings heading unless a page sets its own", () => {
    expect(sectionDef("logos")!.defaults.title).toBe("");
    for (const slug of ["home", "about", "work"]) {
      const strip = seedPage(slug)!.sections.find((x) => x.type === "logos");
      expect(strip, slug).toBeDefined();
      expect((strip!.props as { title: string }).title, slug).toBe("");
    }
  });

  it("error-page defaults are the shared system copy", () => {
    expect(DEFAULT_ERRORS.notFound.lines).toEqual([...SYSTEM_COPY.notFound.titleLines]);
    expect(DEFAULT_ERRORS.notFound.links.map((l) => l.href)).toEqual(SYSTEM_COPY.notFound.links.map(([, h]) => h));
    expect(DEFAULT_ERRORS.serverError.lead).toBe(SYSTEM_COPY.error.lead);
  });
});

describe("theme fonts", () => {
  it("ships no @font-face for the default theme and only the chosen family otherwise", async () => {
    const { DEFAULT_THEME, themeCss } = await import("@/modules/site/theme");
    expect(themeCss(DEFAULT_THEME)).toBe("");
    const css = themeCss({ ...DEFAULT_THEME, fonts: { display: "fraunces", body: "inter" } });
    expect(css).toContain("font-family:Fraunces;");
    expect(css).toContain("/fonts/theme/");
    expect(css).not.toContain("Manrope");
    expect(css).toContain(`--f-display:"Fraunces","Fraunces Fallback"`);
  });
});

describe("shop and pay strings (D-022)", () => {
  const keysIn = (prefix: string) => STRING_KEYS.filter((k) => k.startsWith(prefix));
  const holes = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

  it("registers every shop and pay text under its own group", () => {
    const groups = (prefix: string) => [...new Set(keysIn(prefix).map((k) => STRING_DEFS[k].group))].sort();
    expect(groups("shop.")).toEqual(["Shop", "Shop cart", "Shop checkout", "Shop orders", "Shop product"]);
    expect(groups("pay.")).toEqual(["Pay", "Pay proof"]);
    expect(keysIn("shop.").length).toBeGreaterThanOrEqual(169);
    expect(keysIn("pay.").length).toBeGreaterThanOrEqual(109);
  });

  it("keeps today's wording as the defaults", () => {
    const expected: Record<string, string> = {
      "shop.mast.home_aria": "shakilxvs shop, home",
      "shop.mast.track": "Track an order",
      "shop.cart_link.aria_empty": "Cart, empty",
      "shop.cart_link.aria_one": "Cart, {count} item",
      "shop.foot.cod_note": "Cash on delivery across Bangladesh. Digital goods arrive by email.",
      "shop.soon.lead": "The shakilxvs shop isn't open yet. Check back later.",
      "shop.meta.description": "Goods by shakilxvs, released in small Drops. Tees, shoes and digital files. Cash on delivery in Bangladesh.",
      "shop.filter.all": "All",
      "shop.drop_number": "Drop {n}",
      "shop.product.terms_physical": "Cash on delivery. We call or message to confirm before we ship.",
      "shop.buy.add": "Add to cart",
      "shop.buy.view_cart": "View cart",
      "shop.buy.only_left": "Only {count} left",
      "shop.cart.title": "Cart",
      "shop.cart.checking": "Checking prices and stock…",
      "shop.cart.issue.reduced": "Only {stock} of {name} left, so the quantity was lowered.",
      "shop.cart.checkout": "Checkout",
      "shop.checkout.name": "Full name",
      "shop.checkout.phone": "Phone",
      "shop.checkout.email": "Email",
      "shop.checkout.line1": "Street address",
      "shop.checkout.city": "City",
      "shop.checkout.pay_cod_title": "Cash on delivery",
      "shop.checkout.submit": "Place order",
      "shop.checkout.terms_before": "By ordering you agree to our",
      "shop.checkout.terms_after": ". We use your details only for this order.",
      "shop.checkout.err.phone": "Add a phone number we can call, e.g. 01700 000000.",
      "shop.track.err.not_found": "We couldn't find an order with those details. Check the number and the email or phone you used.",
      "shop.order.thanks": "Thanks, {first}. Your order is in.",
      "shop.order.sent_to": "We sent a confirmation to {email}. {status}",
      "pay.meta_title": "Pay an invoice",
      "pay.index.step2": "Pick a method: bank transfer, Wise, Payoneer, bKash or Nagad.",
      "pay.hero": "Pay invoice",
      "pay.unlock.lead": "Type the email this invoice was sent to, so we know it's you.",
      "pay.status.payment_line": "{amount} by {method} on {date} · receipt {receipt}",
      "pay.how.reference": "Use {number} as the reference, whichever you choose.",
      "pay.how.no_methods": "Payment details for {currency} aren't listed yet. Email {email} and we'll send them.",
      "pay.safe.change_title": "Details don't change by email",
      "pay.proof.title": "Already paid? Upload proof",
      "pay.proof.footer": "We check it against our account, then email you. Sending proof doesn't mark the invoice paid.",
      "pay.proof.err.file_large": "That file is over 4 MB. Try a smaller screenshot.",
      "pay.proof.err.queue_full": "We already have proof waiting for review. We'll be in touch soon.",
      "form.common.err.too_long": "Keep it under {max} characters.",
    };
    for (const [k, v] of Object.entries(expected)) expect([k, t({}, k)]).toEqual([k, v]);
  });

  it("mirrors the shared shop and payment words", async () => {
    const { STATUS_LABEL, STATUS_LINE } = await import("@/modules/shop/status");
    const { STOCK_LABEL, TYPE_LABEL, dropNumber, priceLabel, closedMetadata, CLOSED_METADATA } = await import("@/modules/shop/display");
    const { blockedReason } = await import("@/modules/payments/status");
    for (const [st, label] of Object.entries(STATUS_LABEL)) expect(t({}, `shop.order.status.${st}`)).toBe(label);
    for (const [st, line] of Object.entries(STATUS_LINE)) expect(t({}, `shop.order.line.${st}`)).toBe(line);
    for (const [st, label] of Object.entries(STOCK_LABEL)) expect(t({}, `shop.stock.${st}`)).toBe(label);
    for (const [ty, label] of Object.entries(TYPE_LABEL)) expect(t({}, `shop.type.${ty}`)).toBe(label);
    expect(blockedReason("submitProof", { status: "paid", paidMinor: 1 })).toBe(t({}, "pay.proof.err.already_paid"));
    expect(blockedReason("submitProof", { status: "void", paidMinor: 0 })).toBe(t({}, "pay.proof.err.not_open"));
    expect(blockedReason("submitProof", { status: "sent", paidMinor: 0, pendingProofs: 99 })).toBe(t({}, "pay.proof.err.queue_full"));
    expect(dropNumber(3)).toBe("Drop 03");
    expect(dropNumber(3, { "shop.drop_number": "Issue {n}" })).toBe("Issue 03");
    expect(priceLabel({ pricing: "free", price: 0 }, "BDT", { "shop.free": "Gratis" })).toBe("Gratis");
    expect(CLOSED_METADATA).toMatchObject({ title: "Opening soon", description: "The shakilxvs shop is opening soon." });
    expect(closedMetadata({ "shop.meta.closed_title": "Soon" }).title).toBe("Soon");
  });

  /** Every `{placeholder}` the code fills, per key. The default must hold exactly these. */
  const FILLED: Record<string, string[]> = {
    "shop.cart_link.aria_one": ["count"],
    "shop.cart_link.aria_many": ["count"],
    "shop.drop_number": ["n"],
    "shop.media.photo_to_come": ["name"],
    "shop.media.photo_n": ["n", "name"],
    "shop.drop.meta_description": ["name"],
    "shop.drop.pieces_one": ["count"],
    "shop.drop.pieces_many": ["count"],
    "shop.drop.grid_aria": ["name"],
    "shop.product.meta_description": ["name"],
    "shop.buy.colour_fixed": ["colour"],
    "shop.buy.only_left": ["count"],
    "shop.buy.added": ["name"],
    "shop.buy.in_cart": ["count"],
    "shop.qty.limit": ["count"],
    "shop.gallery.aria": ["name"],
    "shop.gallery.show": ["n", "total"],
    "shop.gallery.zoom": ["n"],
    "shop.gallery.count": ["n", "total"],
    "shop.cart.each": ["price"],
    "shop.cart.qty_aria": ["name"],
    "shop.cart.issue.sold_out": ["name"],
    "shop.cart.issue.reduced": ["name", "stock"],
    "shop.checkout.qty": ["qty"],
    "shop.order.number": ["ref"],
    "shop.order.thanks": ["first"],
    "shop.order.sent_to": ["email", "status"],
    "shop.order.download": ["name"],
    "shop.order.download_note": ["product"],
    "shop.order.qty_price": ["price", "qty"],
    "shop.order.delivery_zone": ["zone"],
    "pay.steps.send": ["amount"],
    "pay.invoice.title": ["number"],
    "pay.invoice.tax": ["rate"],
    "pay.status.payment_line": ["amount", "date", "method", "receipt"],
    "pay.status.overdue_title": ["date"],
    "pay.status.partial": ["amount"],
    "pay.how.reference": ["number"],
    "pay.how.no_methods": ["currency", "email"],
    "pay.copy_aria": ["label"],
    "pay.pay_link": ["method"],
    "pay.qr_alt": ["method"],
    "pay.copy_prompt": ["label"],
    "pay.proof.amount": ["currency"],
    "pay.proof.file_selected": ["name"],
    "form.common.err.too_long": ["max"],
  };

  it("has every placeholder the code fills, and no others", () => {
    for (const [k, vars] of Object.entries(FILLED)) {
      expect(STRING_KEYS).toContain(k);
      expect([k, holes(t({}, k))]).toEqual([k, [...vars].sort()]);
    }
    // No other shop or pay default has a placeholder the code would leave unfilled.
    for (const k of [...keysIn("shop."), ...keysIn("pay.")]) if (!(k in FILLED)) expect([k, holes(STRING_DEFS[k].default)]).toEqual([k, []]);
  });

  it("only fills placeholders the defaults have (source scan)", async () => {
    const { readFileSync } = await import("node:fs");
    const files = [
      "src/app/shop/layout.tsx",
      "src/app/shop/[slug]/page.tsx",
      "src/app/shop/drops/[slug]/page.tsx",
      "src/app/shop/orders/[ref]/page.tsx",
      "src/app/shop/_components/buy-box.tsx",
      "src/app/shop/_components/product-media.tsx",
      "src/app/shop/cart/cart-view.tsx",
      "src/app/shop/checkout/checkout-form.tsx",
      "src/app/(site)/pay/[ref]/page.tsx",
      "src/app/(site)/pay/[ref]/pay-client.tsx",
      "src/modules/shop/cart.ts",
      "src/modules/shop/display.ts",
      "src/modules/shop/checkout-schema.ts",
      "src/modules/payments/public-schema.ts",
    ];
    const call = /(?:fmt\(\w+\["([\w.]+)"\]|\bt\(\w+, "([\w.]+)"), \{([^}]*)\}/g;
    let seen = 0;
    for (const f of files) {
      const src = readFileSync(join(process.cwd(), f), "utf8");
      for (const m of src.matchAll(call)) {
        const key = m[1] ?? m[2];
        // Top-level property names of the vars object (`{ a: f(x, y), b }` → a, b).
        const vars: string[] = [];
        let depth = 0;
        let part = "";
        for (const ch of `${m[3]},`) {
          if ("([".includes(ch)) depth++;
          if (")]".includes(ch)) depth--;
          if (ch === "," && depth === 0) {
            const name = part.split(":")[0].trim();
            if (name) vars.push(name);
            part = "";
          } else part += ch;
        }
        const have = holes(t({}, key));
        for (const v of vars) expect([f, key, v, have.includes(v)]).toEqual([f, key, v, true]);
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(25);
  });

  it("passes overrides through the shop and pay messages", async () => {
    const { makeCheckoutSchema, checkoutSchema, makeTrackSchema } = await import("@/modules/shop/checkout-schema");
    const { makeProofSchema, sentOnProblem } = await import("@/modules/payments/public-schema");
    const { checkProofFile } = await import("@/modules/payments/proof-file");
    const bad = { name: "", phone: "12", email: "nope", cart: "[]" };
    const issues = (r: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) =>
      Object.fromEntries((r.error?.issues ?? []).map((i) => [String(i.path[0]), i.message]));
    expect(issues(checkoutSchema.safeParse(bad))).toMatchObject({
      name: "Add your name.",
      phone: "Add a phone number we can call, e.g. 01700 000000.",
      email: "Add a valid email: your receipt and any downloads go there.",
      cart: "Your cart is empty.",
    });
    expect(issues(checkoutSchema.safeParse({ ...bad, note: "x".repeat(501) })).note).toBe("Keep it under 500 characters.");
    expect(issues(makeCheckoutSchema({ "shop.checkout.err.name": "Name please." }).safeParse(bad)).name).toBe("Name please.");
    expect(issues(makeTrackSchema({ "shop.track.err.ref": "Bad ref." }).safeParse({ ref: "x", contact: "a@b.co" })).ref).toBe("Bad ref.");
    expect(issues(makeProofSchema().safeParse({ method: "", amount: "1", sentOn: "2026-01-01", transactionId: "abc", note: "x".repeat(1001) }))).toMatchObject({
      method: "Pick how you paid.",
      note: "Keep it under 1,000 characters.",
    });
    expect(sentOnProblem("2026-12-23", "2026-12-20", "2026-12-22", { "pay.proof.err.future": "Not yet." })).toBe("Not yet.");
    expect(await checkProofFile(null)).toMatchObject({ ok: false, message: "Add a screenshot or PDF of the payment." });
    expect(await checkProofFile(null, { "pay.proof.err.file_missing": "File?" })).toMatchObject({ ok: false, message: "File?" });
  });
});
