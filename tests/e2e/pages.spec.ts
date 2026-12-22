import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** Every public route renders its heading with no CSP violations or page errors. */
const ROUTES = [
  "/",
  "/services",
  "/services/product-engineering",
  "/work",
  "/work/waypoint-dentistry-website",
  "/about",
  "/identity",
  "/team",
  "/team/shakil",
  "/careers",
  "/insights",
  "/insights/cms-vs-custom-vibe-coding",
  "/log",
  "/log/tKnWNOllPlSGBzUab6IE",
  "/contact",
  "/contact/partnership",
  "/privacy",
  "/terms",
];

function watch(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error" && /Content.Security.Policy|Refused to|Hydration/i.test(m.text())) errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

for (const route of ROUTES) {
  test(`${route} renders`, async ({ page }) => {
    const errors = watch(page);
    const res = await page.goto(route);
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator("main#main")).toBeVisible();
    const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
    expect(canonical).toMatch(new RegExp(`${route === "/" ? "/?" : route}$`));
    // On a phone, content wider than the screen widens the layout viewport (innerWidth) with
    // it, so compare against the device width as well.
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > Math.min(window.innerWidth, window.screen.width) + 1);
    expect(overflow, "no sideways scroll").toBe(false);
    // Every page carries a social card image, not only the home page.
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /\/(og\.png|[\w/-]*opengraph-image)/);
    expect(errors).toEqual([]);
  });
}

test("home shows the hero, practices and product preview tabs", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("software your");
  await expect(page.getByRole("heading", { name: "Six practices. One team." })).toBeVisible();
  const tabs = page.getByRole("tablist", { name: "What we build" });
  await tabs.getByRole("tab", { name: "Commerce" }).click();
  await expect(tabs.getByRole("tab", { name: "Commerce" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel")).toContainText("Your bag");
  // Arrow keys move between tabs.
  await page.keyboard.press("ArrowRight");
  await expect(tabs.getByRole("tab", { name: "AI & automation" })).toBeFocused();
  await expect(tabs.getByRole("tab", { name: "AI & automation" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel")).toContainText("Support inbox");
});

test("home showcase pins and steps through every slide on scroll", async ({ page }) => {
  await page.goto("/");
  const show = page.locator(".hs");
  await expect(show).toHaveAttribute("data-mode", "scroll");
  const tabs = page.getByRole("tablist", { name: "What we build" });
  const tile = page.locator(".hs-pin");
  const start = await show.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  const run = await show.evaluate((el: HTMLElement) => el.offsetHeight - (el.querySelector(".hs-pin") as HTMLElement).offsetHeight);
  const top = await tile.evaluate((el) => parseFloat(getComputedStyle(el).getPropertyValue("--hs-top")));
  const names = ["Platforms", "Commerce", "AI & automation", "Apps"];
  for (const [i, name] of names.entries()) {
    await page.evaluate((y) => window.scrollTo(0, y), start - top + (i / (names.length - 1)) * run);
    await expect(tabs.getByRole("tab", { name })).toHaveAttribute("aria-selected", "true");
    // Pinned: the tile holds its place in the viewport while the page scrolls.
    expect(Math.abs((await tile.evaluate((el) => el.getBoundingClientRect().top)) - top)).toBeLessThan(2);
  }
  await expect(page.getByRole("tabpanel")).toContainText("Parcel");
  // Past the last slide the tile scrolls away with the page.
  await page.evaluate((y) => window.scrollTo(0, y), start - top + run + 400);
  expect(await tile.evaluate((el) => el.getBoundingClientRect().top)).toBeLessThan(top - 200);
  // A tab click scrolls back to its slide.
  await tabs.getByRole("tab", { name: "Platforms" }).click();
  await expect(tabs.getByRole("tab", { name: "Platforms" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel")).toContainText("Ops console");
});

test("with reduced motion the showcase is plain tabs", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator(".hs")).toHaveAttribute("data-mode", "tabs");
  expect(await page.locator(".hs-pin").evaluate((el) => getComputedStyle(el).position)).not.toBe("sticky");
  // The showcase sits below the hero: bring the tabs on screen first, then measure.
  await page.getByRole("tab", { name: "Apps" }).scrollIntoViewIfNeeded();
  const y = await page.evaluate(() => window.scrollY);
  await page.getByRole("tab", { name: "Apps" }).click();
  await expect(page.getByRole("tab", { name: "Apps" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel")).toContainText("Parcel");
  // No jump to a slide position: at most the click's own scroll into view.
  expect(Math.abs((await page.evaluate(() => window.scrollY)) - y)).toBeLessThan(60);
});

test("sections blur-fade in once as they enter", async ({ page, isMobile }) => {
  test.skip(isMobile, "desktop is enough");
  await page.goto("/");
  const head = page.locator(".shd.rv").last();
  // Below the fold it waits hidden, with its server markup untouched (no hydration mismatch).
  await expect(head).toHaveCSS("opacity", "0");
  expect(await head.getAttribute("class")).toBe(await head.evaluate((el) => el.className));
  await head.scrollIntoViewIfNeeded();
  await expect(head).toHaveCSS("opacity", "1");
  await expect.poll(() => head.evaluate((el) => el.getAnimations().length)).toBe(0);
  // Played once: scrolling away and back does not hide it again.
  await page.evaluate(() => window.scrollTo(0, 0));
  await head.scrollIntoViewIfNeeded();
  await expect(head).toHaveCSS("opacity", "1");
});

test("the home headline is readable within a second on a phone", async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
  await page.addInitScript(() => {
    (window as unknown as { __lnEnd: number[] }).__lnEnd = [];
    document.addEventListener(
      "animationend",
      (e) => {
        if (e.animationName === "ln-up") (window as unknown as { __lnEnd: number[] }).__lnEnd.push(performance.now());
      },
      true,
    );
  });
  await page.goto("/");
  const lines = page.locator("h1 .ln");
  await expect(lines.first()).toBeVisible();
  // Settled: every line sits fully inside its mask.
  await expect
    .poll(() =>
      lines.evaluateAll((els) =>
        els.every((el) => {
          const a = el.getBoundingClientRect(),
            w = el.parentElement!.getBoundingClientRect();
          return a.top >= w.top - 1 && a.bottom <= w.bottom + 1;
        }),
      ),
    )
    .toBe(true);
  // And it got there within 1s of first paint.
  const { fcp, end } = await page.evaluate(() => ({
    fcp: performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0,
    end: Math.max(0, ...(window as unknown as { __lnEnd: number[] }).__lnEnd),
  }));
  expect(end - fcp).toBeLessThan(1000);
  await page.close();
});

test("nav links reach their pages", async ({ page, isMobile }) => {
  test.skip(isMobile, "desktop nav");
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  for (const [label, path] of [
    ["Work", "/work"],
    ["Insights", "/insights"],
    ["Services", "/services"],
  ] as const) {
    await nav.getByRole("link", { name: label }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  }
  await page.getByRole("banner").getByRole("link", { name: "Start a project" }).click();
  await expect(page).toHaveURL(/\/contact$/);
});

test("unknown pages return 404 with a way back", async ({ page }) => {
  const res = await page.goto("/no-such-page");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("is not here");
  await expect(page.getByRole("link", { name: "Back home" })).toBeVisible();
  await expect(page).toHaveTitle(/^Page not found/);
});

test("the default social image is served", async ({ request }) => {
  const res = await request.get("/og.png");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("image/png");
});

test("newsletter keeps the email after a consent error", async ({ page }) => {
  await page.goto("/about");
  const form = page.locator("footer form").first();
  await form.getByRole("textbox").fill("keep-me@example.com");
  await form.getByRole("button", { name: /Subscribe/ }).click();
  await expect(form.getByText("Tick the box to agree to updates.")).toBeVisible();
  await expect(form.getByRole("textbox")).toHaveValue("keep-me@example.com");
});

test("contact brief validates each step before moving on", async ({ page }) => {
  await page.goto("/contact");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Pick the closest option, or Not sure yet.")).toBeVisible();
});

test("footer and the contact page link the social profiles", async ({ page }) => {
  await page.goto("/contact");
  const footer = page.getByRole("contentinfo").getByRole("list", { name: "Social profiles" });
  await expect(footer.getByRole("link", { name: /GitHub/ })).toHaveAttribute("href", "https://github.com/shakilxvs");
  await expect(footer.getByRole("link").first()).toHaveAttribute("rel", "me noopener");
  const section = page.getByRole("region", { name: "Find us elsewhere" });
  await expect(section.getByRole("link")).toHaveCount(await footer.getByRole("link").count());
  await expect(section.getByRole("link", { name: /LinkedIn/ })).toHaveAttribute("rel", "me noopener");
});

test("SEO files are served", async ({ request }) => {
  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.ok()).toBe(true);
  const xml = await sitemap.text();
  for (const path of ["/services/product-engineering", "/work/waypoint-dentistry-website", "/insights/cms-vs-custom-vibe-coding", "/team/shakil"]) {
    expect(xml).toContain(path);
  }
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toMatch(/Disallow: \/admin/);
  const llms = await request.get("/llms.txt");
  expect(llms.ok()).toBe(true);
  expect(await llms.text()).toContain("# shakilxvs");
  // The route-group OG image gets a hashed path; follow the home page's og:image tag.
  const html = await (await request.get("/")).text();
  const ogUrl = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
  expect(ogUrl).toBeTruthy();
  const og = await request.get(new URL(ogUrl!).pathname + new URL(ogUrl!).search);
  expect(og.headers()["content-type"]).toContain("image/png");
});

test("home publishes Organization (ProfessionalService) JSON-LD", async ({ page }) => {
  await page.goto("/");
  const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
  const nodes = blocks.flatMap((b) => [JSON.parse(b)].flat() as { "@type": string | string[]; hasOfferCatalog?: { itemListElement: unknown[] } }[]);
  const types = nodes.flatMap((n) => [n["@type"]].flat());
  expect(types).toEqual(expect.arrayContaining(["Organization", "ProfessionalService", "WebSite"]));
  const org = nodes.find((n) => [n["@type"]].flat().includes("ProfessionalService"));
  expect(org?.hasOfferCatalog?.itemListElement.length).toBeGreaterThan(0);
});

test("the assistant index links team profiles", async ({ request }) => {
  const index = (await (await request.get("/api/assistant/index")).json()) as { urls: string[] };
  expect(index.urls).toContain("/team/shakil");
});

// Accessibility: no serious or critical axe violations, in light and dark.
for (const route of ["/", "/services", "/work", "/contact", "/contact/partnership", "/contact/project-support", "/careers", "/log", "/insights", "/shop", "/shop/orders"]) {
  for (const scheme of ["light", "dark"] as const) {
    test(`${route} passes axe in ${scheme}`, async ({ page, isMobile }) => {
      test.skip(isMobile, "desktop is enough for axe");
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await page.goto(route);
      await expect(page.locator("html")).toHaveAttribute("data-theme", scheme);
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      const serious = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([]);
    });
  }
}
