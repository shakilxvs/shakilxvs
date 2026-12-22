import { expect, test, type Browser, type Page } from "@playwright/test";

// The site CMS end to end, as the signed-in admin: edit the home hero and publish, check the
// draft stays private until then, reorder sections, change the accent colour, and build a
// custom page. Runs after every other project (see playwright.config.ts) and puts things back.
test.describe.configure({ mode: "serial" });

const HEADLINE = ["Edited in", "the page builder."];

/** A visitor with no session (the project's storageState would otherwise sign it in as admin). */
const anonymous = (browser: Browser) => browser.newContext({ storageState: { cookies: [], origins: [] } });

async function openPage(page: Page, title: string) {
  await page.goto("/admin/pages");
  await page.getByRole("link", { name: title, exact: true }).first().click();
  await expect(page).toHaveURL(/\/admin\/pages\/[0-9a-f-]{36}$/);
}

async function waitSaved(page: Page) {
  await expect(page.locator('[data-save-state="saved"]')).toBeVisible({ timeout: 15_000 });
}

async function publish(page: Page) {
  await page.getByTestId("publish").click();
  await expect(page.getByText("Published. The page is live.")).toBeVisible({ timeout: 15_000 });
}

test("edit the home hero, preview the draft, publish and see it on /", async ({ page, browser }) => {
  await openPage(page, "Home");
  // Publish once untouched, so a clean revision exists to restore at the end.
  await publish(page);

  await page.locator('li[data-section-type="home.hero"]').getByRole("button", { name: "Hero", exact: true }).click();
  await page.getByLabel("Headline lines").fill(HEADLINE.join("\n"));
  await waitSaved(page);

  // Not published yet: the public page (no session) still shows the old headline...
  const anon = await anonymous(browser);
  const pub = await anon.newPage();
  await pub.goto("/");
  await expect(pub.getByRole("heading", { level: 1 })).not.toContainText("Edited in");
  // ...and the preview link is admin-only.
  await pub.goto("/api/cms/draft?slug=home");
  await expect(pub).toHaveURL(/\/sign-in/);
  await anon.close();

  // The admin's preview shows the draft with the preview bar.
  const preview = await page.context().newPage();
  await preview.goto("/api/cms/draft?slug=home");
  await expect(preview.getByText("Draft preview. Only you can see this.")).toBeVisible();
  await expect(preview.getByRole("heading", { level: 1 })).toContainText("Edited in");
  await preview.getByRole("link", { name: "Leave preview" }).click();
  await expect(preview.getByText("Draft preview. Only you can see this.")).toHaveCount(0);
  await preview.close();

  await publish(page);
  await expect(async () => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("the page builder.", { timeout: 1000 });
  }).toPass({ timeout: 20_000 });
});

test("reorder sections and publish", async ({ page }) => {
  await openPage(page, "Home");
  await page.getByRole("button", { name: "Move Selected work up" }).click();
  await waitSaved(page);
  await publish(page);
  const workFirst = () =>
    page.evaluate(() => {
      const work = document.getElementById("wk-h");
      const practices = document.getElementById("pr-h");
      return Boolean(work && practices && work.compareDocumentPosition(practices) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
  await expect(async () => {
    await page.goto("/");
    expect(await workFirst()).toBe(true);
  }).toPass({ timeout: 20_000 });
});

test("put the home page back from its first revision", async ({ page }) => {
  await openPage(page, "Home");
  await page.getByRole("button", { name: "Restore" }).last().click();
  await expect(page.getByText("Revision restored to the draft.")).toBeVisible();
  await publish(page);
  await expect(async () => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("business runs on.", { timeout: 1000 });
  }).toPass({ timeout: 20_000 });
});

test("change the accent colour and see it on the site, then reset", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/admin/theme");
  await page.locator('[data-theme-key="light.accent"]').fill("#b0124f");
  await page.getByLabel("Heading font").selectOption("fraunces");
  expect(await page.getByTestId("theme-preview").evaluate((el) => getComputedStyle(el).getPropertyValue("--accent").trim())).toBe("#b0124f");
  await page.getByRole("button", { name: "Save theme" }).click();
  await expect(page.getByText("Theme saved. The site is updated.")).toBeVisible();
  const accent = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim());
  await expect(async () => {
    await page.goto("/about");
    expect(await accent()).toBe("#b0124f");
  }).toPass({ timeout: 20_000 });
  // The chosen heading font is loaded on demand and used by the h1.
  expect(await page.getByRole("heading", { level: 1 }).evaluate((h) => getComputedStyle(h).fontFamily)).toContain("Fraunces");

  await page.goto("/admin/theme");
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Reset to default" }).click();
  await expect(page.getByText("Back to the default.")).toBeVisible();
  await expect(async () => {
    await page.goto("/about");
    expect(await accent()).toBe("#4f3fd8");
  }).toPass({ timeout: 20_000 });
});

test("build a custom page from library blocks and publish it", async ({ page, browser }) => {
  const slug = `e2e-landing-${Date.now().toString(36)}`;
  await page.goto("/admin/pages");
  await page.getByLabel("Title").fill("E2E Landing");
  await page.getByLabel("Address").fill(slug);
  await page.getByRole("button", { name: "Create page" }).click();
  await expect(page).toHaveURL(/\/admin\/pages\/[0-9a-f-]{36}$/);

  await page.getByRole("button", { name: "Add section" }).click();
  await page.getByRole("group", { name: "Section library" }).getByRole("button", { name: /^Rich text/ }).click();
  await page.getByLabel("Heading (optional)").fill("Hello from a custom page");
  await page.getByLabel("Text", { exact: true }).fill("This page was **built in the admin**.");
  await waitSaved(page);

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

  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Delete page" }).click();
  await expect(page).toHaveURL(/\/admin\/pages$/);
});
