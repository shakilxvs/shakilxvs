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
  "/team",
  "/team/shakil",
  "/careers",
  "/insights",
  "/insights/cms-vs-custom-vibe-coding",
  "/log",
  "/log/tKnWNOllPlSGBzUab6IE",
  "/contact",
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
  await expect(page.getByRole("tabpanel")).toContainText("Support inbox");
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

test("home publishes Organization JSON-LD", async ({ page }) => {
  await page.goto("/");
  const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
  const types = blocks.flatMap((b) => [JSON.parse(b)].flat().map((n: { "@type": string }) => n["@type"]));
  expect(types).toEqual(expect.arrayContaining(["Organization", "WebSite"]));
});

// Accessibility: no serious or critical axe violations, in light and dark.
for (const route of ["/", "/services", "/work", "/contact", "/careers", "/log", "/insights"]) {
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
