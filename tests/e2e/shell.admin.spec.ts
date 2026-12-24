import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// The owner console chrome: sidebar with a pinned account block, the sign-out icon, the top-bar
// appearance menu and the phone drawer. Never presses Sign out: the saved session is shared.

test("only the nav list scrolls; the account block stays pinned at the bottom", async ({ page }) => {
  await page.goto("/admin");
  const side = page.locator("aside.a-side-desk");
  const list = side.locator(".a-nav-scroll");
  const account = side.locator("[data-account]");
  await expect(account).toBeVisible();
  await expect(account).toContainText("e2e-admin@example.com");
  await expect(account).toContainText("Admin, 2FA on");

  const vh = page.viewportSize()!.height;
  const before = (await account.boundingBox())!;
  expect(before.y + before.height).toBeGreaterThan(vh - 24);
  expect(before.y + before.height).toBeLessThanOrEqual(vh);

  // The nav list is taller than the space it has, and it scrolls on its own.
  const { scrollHeight, clientHeight } = await list.evaluate((el) => ({ scrollHeight: el.scrollHeight, clientHeight: el.clientHeight }));
  expect(scrollHeight).toBeGreaterThan(clientHeight);
  await list.evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await expect(side.getByRole("link", { name: "Settings" })).toBeInViewport();
  expect((await account.boundingBox())!.y).toBeCloseTo(before.y, 0);

  // Scrolling a long page moves neither the sidebar nor the account block.
  await page.goto("/admin/settings");
  await page.mouse.move(900, 500);
  await page.mouse.wheel(0, 2000);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  expect((await account.boundingBox())!.y).toBeCloseTo(before.y, 0);
});

test("sign out is an icon button with a name and a tooltip, beside the account", async ({ page }) => {
  await page.goto("/admin");
  const account = page.locator("aside.a-side-desk [data-account]");
  const signOut = account.getByRole("button", { name: "Sign out" });
  await expect(signOut).toBeVisible();
  await expect(signOut).toHaveAttribute("data-tip", "Sign out");
  expect(((await signOut.textContent()) ?? "").trim()).toBe("");
  const box = (await signOut.boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(44);
  // The tooltip shows on keyboard focus as well as hover.
  await signOut.focus();
  await expect
    .poll(() => signOut.evaluate((el) => Number(getComputedStyle(el, "::after").opacity)))
    .toBe(1);
  await expect(account.getByRole("link", { name: /e2e-admin@example\.com/ })).toHaveAttribute("href", /\/account\/two-factor/);
});

test("the appearance menu sits in the top bar, left of search, and switches the theme", async ({ page }) => {
  await page.goto("/admin");
  const top = page.getByRole("banner");
  const theme = top.getByRole("button", { name: /^Appearance:/ });
  const search = top.getByRole("button", { name: "Search" });
  await expect(theme).toBeVisible();
  await expect(page.locator("aside.a-side-desk").getByRole("button", { name: /^Appearance:/ })).toHaveCount(0);
  const [t, s] = [(await theme.boundingBox())!, (await search.boundingBox())!];
  expect(t.x + t.width).toBeLessThanOrEqual(s.x);
  expect(Math.abs(t.y + t.height / 2 - (s.y + s.height / 2))).toBeLessThan(3);

  await theme.click();
  await page.getByRole("menuitemradio", { name: "Dark appearance" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await top.getByRole("button", { name: /^Appearance:/ }).click();
  await page.getByRole("menuitemradio", { name: "Light appearance" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("Ctrl K opens search; it finds an area and the renamed case studies", async ({ page }) => {
  await page.goto("/admin");
  const box = page.getByRole("combobox", { name: "Search" });
  // The shortcut listener attaches on hydration, so under load a press right after goto can
  // land first. Pressing again is safe: the handler only opens the dialog when it is closed.
  await expect(async () => {
    await page.keyboard.press("Control+k");
    await expect(box).toBeFocused({ timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  await box.fill("case stud");
  await expect(page.getByRole("option", { name: /Case studies/ })).toBeVisible();
  await expect(page.getByRole("option", { name: /New case study/ })).toBeVisible();
  await box.press("Enter");
  await expect(page).toHaveURL(/\/admin\/projects$/);
  await expect(page.getByRole("heading", { level: 1, name: "Case studies" })).toBeVisible();
});

test.describe("phone", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("the menu opens a drawer with the nav and the same pinned account block", async ({ page }) => {
    await page.goto("/admin/clients");
    await expect(page.locator("aside.a-side-desk")).toBeHidden();
    await page.getByRole("button", { name: "Open menu" }).click();
    const drawer = page.getByRole("dialog", { name: "Menu" });
    await expect(drawer).toBeVisible();
    await expect(drawer.getByRole("navigation", { name: "Owner console" })).toBeVisible();
    const signOut = drawer.getByRole("button", { name: "Sign out" });
    await expect(signOut).toBeInViewport();
    const box = (await drawer.locator("[data-account]").boundingBox())!;
    expect(box.y + box.height).toBeGreaterThan(812 - 24);

    expect(
      (await new AxeBuilder({ page }).include(".a-drawer").withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations,
    ).toEqual([]);

    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await page.getByRole("button", { name: "Open menu" }).click();
    await drawer.getByRole("link", { name: "Payments" }).click();
    await expect(page).toHaveURL(/\/admin\/payments$/);
    await expect(drawer).toBeHidden();
  });
});

// Admin screens this shell owns (email, pages, site, texts and theme have their own specs), light and dark.
const SCREENS = [
  "/admin",
  "/admin/inquiries",
  "/admin/payments",
  "/admin/payments/methods",
  "/admin/invoices/new",
  "/admin/clients",
  "/admin/clients/new",
  "/admin/contacts",
  "/admin/services",
  "/admin/projects",
  "/admin/posts",
  "/admin/log",
  "/admin/testimonials",
  "/admin/logos",
  "/admin/people",
  "/admin/jobs",
  "/admin/jobs/new",
  "/admin/jobs/templates",
  "/admin/shop",
  "/admin/shop/products",
  "/admin/shop/orders",
  "/admin/applications",
  "/admin/forms",
  "/admin/announcements",
  "/admin/assistant",
  "/admin/media",
  "/admin/audit",
  "/admin/settings",
];

for (const theme of ["light", "dark"] as const) {
  test(`admin screens have no axe violations (${theme})`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
    for (const path of SCREENS) {
      await page.goto(path);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(violations.map((v) => `${path}: ${v.id} ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
    }
  });
}
