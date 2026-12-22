import { expect, test, type Page } from "@playwright/test";

function collectCspErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error" && /Content.Security.Policy|Refused to/i.test(m.text())) errors.push(m.text());
  });
  return errors;
}

test("home renders the brand, nav and footer", async ({ page }) => {
  const cspErrors = collectCspErrors(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("software your");
  await expect(page.getByRole("link", { name: "shakilxvs home" }).first()).toBeVisible();
  await expect(page.getByText("Six practices")).toBeVisible();
  await expect(page.locator("footer")).toContainText("hey@shakilxvs.com");
  expect(cspErrors).toEqual([]);
});

test("desktop nav lists every section and the start button", async ({ page, isMobile }) => {
  test.skip(isMobile, "desktop only");
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  for (const label of ["Services", "Work", "About", "Insights", "Log"]) {
    await expect(nav.getByRole("link", { name: label })).toBeVisible();
  }
  // Team left the header; it stays in the footer and on About.
  await expect(nav.getByRole("link", { name: "Team" })).toHaveCount(0);
  await expect(page.locator("footer").getByRole("link", { name: "Team" })).toHaveAttribute("href", "/team");
  await expect(page.getByRole("banner").getByRole("link", { name: "Start a project" })).toBeVisible();
  // Careers moved from the header to the footer.
  await expect(nav.getByRole("link", { name: "Careers" })).toHaveCount(0);
  await expect(page.locator("footer").getByRole("link", { name: "Careers" })).toHaveAttribute("href", "/careers");
});

test("phone menu opens and closes", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phone only");
  await page.goto("/");
  await page.getByRole("button", { name: "Open menu" }).click();
  const menu = page.locator("#site-menu");
  await expect(menu.getByRole("link", { name: "Insights" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Careers" })).toHaveCount(0);
  await expect(menu.getByRole("link", { name: "Team" })).toHaveCount(0);
  // While open: focus moves into the menu, the page behind neither scrolls nor takes focus,
  // and the assistant launcher steps aside.
  await expect(menu.getByRole("link").first()).toBeFocused();
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe("hidden");
  expect(await page.evaluate(() => (document.getElementById("main") as HTMLElement & { inert: boolean }).inert)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Open menu" })).toBeFocused();
  expect(await page.evaluate(() => (document.getElementById("main") as HTMLElement & { inert: boolean }).inert)).toBe(false);
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("button", { name: "Close menu" }).click();
  await expect(menu).toHaveCount(0);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
});

test("theme menu switches, persists and applies before paint", async ({ page }) => {
  await page.goto("/");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-mode", "system");
  const header = page.getByRole("banner");
  const button = header.getByRole("button", { name: "Appearance: Match system appearance" });
  await expect(button).toHaveAttribute("aria-haspopup", "menu");
  await expect(button).toHaveAttribute("aria-expanded", "false");

  await button.click();
  const menu = header.getByRole("menu", { name: "Appearance" });
  await expect(menu.getByRole("menuitemradio")).toHaveCount(3);
  await expect(menu.getByRole("menuitemradio", { name: "Match system appearance" })).toHaveAttribute("aria-checked", "true");
  await menu.getByRole("menuitemradio", { name: "Dark appearance" }).click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(menu).toHaveCount(0);
  const dark = header.getByRole("button", { name: "Appearance: Dark appearance" });
  await expect(dark).toBeFocused();
  const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);

  // Reload: the inline script must set the theme before hydration (no flash).
  await page.reload();
  const before = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
  expect(before).toBe("dark");
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(darkBg);

  // Keyboard: arrows open the menu on the checked item and move; Enter picks; Escape closes.
  await dark.focus();
  await page.keyboard.press("ArrowDown");
  await expect(header.getByRole("menuitemradio", { name: "Dark appearance" })).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(header.getByRole("menuitemradio", { name: "Light appearance" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(html).toHaveAttribute("data-theme", "light");
  await page.keyboard.press("ArrowDown");
  await expect(header.getByRole("menuitemradio", { name: "Light appearance" })).toBeFocused();
  await page.keyboard.press("Home");
  await expect(header.getByRole("menuitemradio", { name: "Match system appearance" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(header.getByRole("menu")).toHaveCount(0);
  await expect(header.getByRole("button", { name: "Appearance: Light appearance" })).toBeFocused();
  await page.keyboard.press("Enter");
  await header.getByRole("menuitemradio", { name: "Match system appearance" }).click();
  await expect(html).toHaveAttribute("data-mode", "system");
});

test("system mode follows the OS dark preference", async ({ browser }) => {
  const ctx = await browser.newContext({ colorScheme: "dark", baseURL: test.info().project.use.baseURL });
  const page = await ctx.newPage();
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await ctx.close();
});

for (const area of ["/admin", "/hub", "/portal"]) {
  test(`${area} redirects a visitor to sign-in`, async ({ page }) => {
    const cspErrors = collectCspErrors(page);
    await page.goto(area);
    await expect(page).toHaveURL(new RegExp(`/sign-in\\?next=${encodeURIComponent(area)}`));
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await expect(page.getByLabel("Email")).toBeVisible();
    expect(cspErrors).toEqual([]);
  });
}

test("the removed Tasks screens 301 to the dashboards", async ({ request }) => {
  for (const [from, to] of [
    ["/admin/work", "/admin"],
    ["/admin/work?new=1", "/admin?new=1"],
    ["/hub/work?task=x", "/hub?task=x"],
  ]) {
    const res = await request.get(from, { maxRedirects: 0 });
    expect(res.status(), from).toBe(301);
    expect(new URL(res.headers()["location"], "http://x").pathname + new URL(res.headers()["location"], "http://x").search, from).toBe(to);
  }
});

test("protected pages get a nonce CSP, public pages the static one", async ({ request }) => {
  const signIn = await request.get("/sign-in");
  const strict = signIn.headers()["content-security-policy"];
  expect(strict).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
  expect(strict).not.toMatch(/script-src[^;]*unsafe-inline/);

  const home = await request.get("/");
  expect(home.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(home.headers()["x-frame-options"]).toBe("DENY");
  expect(home.headers()["strict-transport-security"]).toContain("max-age=");
});
