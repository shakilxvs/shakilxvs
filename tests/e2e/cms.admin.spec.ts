import { expect, test, type Browser, type Page } from "@playwright/test";
import { openEditor, publish, waitSaved } from "./support/editor";

// The site editor end to end, as the signed-in admin: pick the home hero in the live preview,
// edit its headline and see the preview follow, keep it off the public site until Publish,
// reorder sections, restore a version, change the theme, and build a custom page. Runs after
// every other project (see playwright.config.ts) and puts things back.
test.describe.configure({ mode: "serial" });

const HEADLINE = ["Edited in", "the site editor."];
/** The seeded home headline (home.defs.ts), put back at the end. */
const ORIGINAL = ["We build the", "software your", "business runs on."];

/** A visitor with no session (the project's storageState would otherwise sign it in as admin). */
const anonymous = (browser: Browser) => browser.newContext({ storageState: { cookies: [], origins: [] } });

const frame = (page: Page) => page.frameLocator('iframe[data-testid="preview"]');

/** True when "Selected work" comes before "Practices" on the page. */
const workFirst = (p: Page | import("@playwright/test").Frame) =>
  p.evaluate(() => {
    const work = document.getElementById("wk-h");
    const practices = document.getElementById("pr-h");
    return Boolean(work && practices && work.compareDocumentPosition(practices) & Node.DOCUMENT_POSITION_FOLLOWING);
  });

test("click the hero in the preview, edit its headline, see it in the preview, publish and see it live", async ({ page, browser }) => {
  await openEditor(page, "home");
  // Choosing in the preview opens that section's fields.
  await frame(page).getByRole("heading", { level: 1 }).click();
  const lines = page.getByLabel("Headline lines");
  await expect(lines).toBeVisible();
  await lines.fill(HEADLINE.join("\n"));
  await waitSaved(page);
  await expect(frame(page).getByRole("heading", { level: 1 })).toContainText("the site editor.");

  // Not published yet: the public page still shows the old headline, and previews are admin-only.
  const anon = await anonymous(browser);
  const pub = await anon.newPage();
  await pub.goto("/");
  await expect(pub.getByRole("heading", { level: 1 })).not.toContainText("Edited in");
  await pub.goto("/preview/home");
  await expect(pub).toHaveURL(/\/sign-in/);
  await pub.goto("/api/cms/draft?slug=home&view=editor");
  await expect(pub).toHaveURL(/\/sign-in/);

  await publish(page);
  await expect(async () => {
    await pub.goto("/");
    await expect(pub.getByRole("heading", { level: 1 })).toContainText("the site editor.", { timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await anon.close();
});

test("reorder sections, see the new order in the preview and publish it", async ({ page, browser }) => {
  await openEditor(page, "home");
  await page.locator(".se-sec-main", { hasText: "Selected work" }).click();
  await page.getByRole("toolbar", { name: "Selected work actions" }).getByRole("button", { name: "Move up" }).click();
  await waitSaved(page);
  await expect(async () => expect(await workFirst(page.frame({ url: /\/preview\/home/ })!)).toBe(true)).toPass({ timeout: 15_000 });
  // Undo and redo cover the move too.
  await page.getByRole("button", { name: "Undo" }).click();
  await waitSaved(page);
  await page.getByRole("button", { name: "Redo" }).click();
  await waitSaved(page);
  await publish(page);
  const anon = await anonymous(browser);
  const pub = await anon.newPage();
  await expect(async () => {
    await pub.goto("/");
    expect(await workFirst(pub)).toBe(true);
  }).toPass({ timeout: 20_000 });
  await anon.close();
});

test("restore an earlier version from History, then put the home page back", async ({ page, browser }) => {
  await openEditor(page, "home");
  await page.getByRole("button", { name: "History" }).click();
  const dialog = page.getByRole("dialog", { name: "History" });
  await dialog.getByLabel("Show").selectOption("page");
  // The oldest page version here is the first publish above: the edited headline, the old order.
  await dialog.getByRole("button", { name: "Restore" }).last().click();
  await expect(page.getByText("Version restored to the draft.")).toBeVisible();
  await expect(async () => expect(await workFirst(page.frame({ url: /\/preview\/home/ })!)).toBe(false)).toPass({ timeout: 15_000 });

  await frame(page).getByRole("heading", { level: 1 }).click();
  await page.getByLabel("Headline lines").fill(ORIGINAL.join("\n"));
  await waitSaved(page);
  await publish(page);
  const anon = await anonymous(browser);
  const pub = await anon.newPage();
  await expect(async () => {
    await pub.goto("/");
    await expect(pub.getByRole("heading", { level: 1 })).toContainText("business runs on.", { timeout: 1000 });
    expect(await workFirst(pub)).toBe(false);
  }).toPass({ timeout: 20_000 });
  await anon.close();
});

test("change the accent colour: the preview follows at once, Publish puts it live, then reset", async ({ page, browser }) => {
  await openEditor(page, "about", "theme");
  await page.locator('[data-theme-key="light.accent"]').fill("#b0124f");
  const previewAccent = () => page.frame({ url: /\/preview\/about/ })!.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim());
  await expect(async () => expect(await previewAccent()).toBe("#b0124f")).toPass({ timeout: 10_000 });
  await page.getByRole("button", { name: /^Fonts and heading size/ }).click();
  await page.getByLabel("Heading font").selectOption("fraunces");
  await waitSaved(page);

  // Saved as a draft only: visitors still get the default accent.
  const anon = await anonymous(browser);
  const pub = await anon.newPage();
  await pub.emulateMedia({ colorScheme: "light" });
  const accent = () => pub.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim());
  await pub.goto("/about");
  expect(await accent()).toBe("#4f3fd8");

  await publish(page);
  await expect(async () => {
    await pub.goto("/about");
    expect(await accent()).toBe("#b0124f");
  }).toPass({ timeout: 20_000 });
  // The chosen heading font is loaded on demand and used by the h1.
  expect(await pub.getByRole("heading", { level: 1 }).evaluate((h) => getComputedStyle(h).fontFamily)).toContain("Fraunces");

  await page.getByRole("button", { name: "Back to the default" }).click();
  await page.getByRole("button", { name: /^Colours, light/ }).click();
  await page.getByRole("button", { name: "Back to the default" }).click();
  await waitSaved(page);
  await publish(page);
  await expect(async () => {
    await pub.goto("/about");
    expect(await accent()).toBe("#4f3fd8");
  }).toPass({ timeout: 20_000 });
  await anon.close();
});

test("build a custom page from library blocks, publish it, then delete it", async ({ page, browser }) => {
  const slug = `e2e-landing-${Date.now().toString(36)}`;
  await openEditor(page, "home");
  await page.locator(".se-switch-btn").click();
  await page.getByRole("menuitem", { name: "New page" }).click();
  const dialog = page.getByRole("dialog", { name: "New page" });
  await dialog.getByLabel("Title").fill("E2E Landing");
  await dialog.getByLabel("Address").fill(slug);
  await dialog.getByRole("button", { name: "Create page" }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/editor\\?page=${slug}$`));

  await page.getByTestId("add-section").click();
  await page.getByRole("region", { name: "Section library" }).getByRole("button", { name: /^Rich text/ }).click();
  await page.getByLabel("Heading (optional)").fill("Hello from a custom page");
  await page.getByLabel("Text", { exact: true }).fill("This page was **built in the admin**.");
  await waitSaved(page);
  await expect(frame(page).getByRole("heading", { name: "Hello from a custom page" })).toBeVisible({ timeout: 15_000 });

  const anon = await anonymous(browser);
  const pub = await anon.newPage();
  expect((await pub.goto(`/${slug}`))?.status()).toBe(404);

  await publish(page);
  await expect(async () => {
    const res = await pub.goto(`/${slug}`);
    expect(res?.status()).toBe(200);
    await expect(pub.getByRole("heading", { name: "Hello from a custom page" })).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await expect(pub.getByText("built in the admin")).toBeVisible();
  // The block's own styles arrive inline with it (built-in pages carry none).
  expect(await pub.locator(".cms-prose").evaluate((el) => getComputedStyle(el).maxWidth)).not.toBe("none");
  await anon.close();

  await page.getByTestId("page-settings").click();
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Delete page" }).click();
  await expect(page).toHaveURL(/\/admin\/editor$/);
});

test("the old CMS screens open the editor", async ({ page }) => {
  for (const [from, to] of [
    ["/admin/theme", /\/admin\/editor\?panel=theme$/],
    ["/admin/strings", /\/admin\/editor\?panel=texts$/],
    ["/admin/site", /\/admin\/editor\?panel=site$/],
  ] as const) {
    const res = await page.request.get(from, { maxRedirects: 0 });
    expect(res.status()).toBe(301);
    await page.goto(from);
    await expect(page).toHaveURL(to);
  }
  await page.goto("/admin/pages");
  await page.getByRole("link", { name: "About", exact: true }).first().click();
  await expect(page).toHaveURL(/\/admin\/editor\?page=about$/);
});

test("the editor preview is admin-only, framed by this origin only, never indexed or cached publicly", async ({ page }) => {
  const res = await page.request.get("/preview/home", { maxRedirects: 0 });
  expect(res.status()).toBe(200);
  const h = res.headers();
  expect(h["x-robots-tag"]).toContain("noindex");
  expect(h["x-frame-options"]).toBe("SAMEORIGIN");
  expect(h["cache-control"]).toMatch(/no-store|private/);
  expect(h["cache-control"]).not.toMatch(/\bpublic\b|s-maxage/);
  const csp = h["content-security-policy"];
  expect(csp).toContain("frame-ancestors 'self'");
  expect(csp).toMatch(/script-src[^;]*'nonce-/);
  expect(await res.text()).toMatch(/<meta name="robots" content="noindex, nofollow"/);
  const robots = await (await page.request.get("/robots.txt")).text();
  expect(robots).toMatch(/Disallow: \/preview\//);
  expect(await (await page.request.get("/sitemap.xml")).text()).not.toContain("/preview");
});
