import { expect, test, type Browser, type Page } from "@playwright/test";
import { openEditor, publish, waitSaved } from "./support/editor";
import { autoConfirm } from "./support/confirm";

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
  await autoConfirm(page);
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

/** A 1×1 PNG: real magic bytes, so the picker's file check passes. */
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

/**
 * Lets this page upload without real Cloudinary keys (the e2e server has none, so other specs
 * keep uploads off): the media library is told uploads are on, the signing endpoint answers with
 * a dummy signature, and api.cloudinary.com is answered here as Cloudinary would (including the
 * CORS preflight the progress-reporting upload sends). Everything after that is real: the picker's
 * file check, saving the upload and its alt text to the media library, the field, the preview and
 * publishing. Nothing leaves the machine.
 */
async function fakeCloudinary(page: Page, publicId: string) {
  await page.route("**/*", async (route) => {
    const req = route.request();
    if (req.method() !== "POST" || !req.headers()["next-action"]) return route.fallback();
    const res = await route.fetch();
    const body = await res.text();
    if (!body.includes('"uploads":false')) return route.fulfill({ response: res, body });
    return route.fulfill({ response: res, body: body.replace('"uploads":false', '"uploads":true') });
  });
  await page.route("**/api/admin/media/sign", (route) =>
    route.fulfill({ json: { cloudName: "shakilxvs", apiKey: "e2e", folder: "site", allowedFormats: "jpg,png,webp", timestamp: 1700000000, signature: "e2e" } }),
  );
  await page.route("https://api.cloudinary.com/v1_1/*/auto/upload", (route) =>
    route.request().method() === "OPTIONS"
      ? route.fulfill({
          status: 204,
          headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "POST", "access-control-allow-headers": "*" },
        })
      : route.fulfill({
          headers: { "access-control-allow-origin": "*" },
          json: {
            public_id: publicId,
            version: 1700000000,
            format: "png",
            resource_type: "image",
            width: 1200,
            height: 1600,
            bytes: 68,
            secure_url: `https://res.cloudinary.com/shakilxvs/image/upload/v1700000000/${publicId}.png`,
          },
        }),
  );
}

test("replace the founder photo with an upload, set its focus, publish, then go back to the Team profile", async ({ page, browser }) => {
  // Several publishes, each waited for on the public page: more than the default 30 s on a busy run.
  test.setTimeout(90_000);
  await fakeCloudinary(page, "site/e2e-founder");
  await openEditor(page, "home");
  await page.locator(".se-sec-main", { hasText: "Founder note" }).click();
  await page.getByRole("checkbox", { name: /Use the Team profile/ }).uncheck();
  await page.getByRole("button", { name: "Choose or upload Photo" }).click();
  // The media library: upload, write the alt text on the new file (it's selected for you), use it.
  const library = page.getByRole("dialog", { name: "Media library" });
  await library.locator('input[type="file"]').setInputFiles({ name: "founder.png", mimeType: "image/png", buffer: PNG });
  const alt = library.getByRole("textbox", { name: "Alt text for founder.png" });
  await alt.fill("The founder at a desk");
  await alt.press("Enter");
  await expect(library.getByText("Saved", { exact: true })).toBeVisible();
  await expect(library.getByRole("option", { name: "The founder at a desk", selected: true })).toBeVisible();
  await library.getByRole("button", { name: "Use selected" }).click();
  await expect(library).toBeHidden();
  await expect(page.getByRole("button", { name: "Replace Photo" })).toBeVisible();
  await page.getByRole("textbox", { name: "Name", exact: true }).fill("E2E Founder");
  await waitSaved(page);
  await expect(frame(page).locator('img[src*="e2e-founder"]')).toBeVisible();
  await expect(frame(page).getByText("E2E Founder")).toBeVisible();

  // Crop and focus: move the focus point with the keyboard; the preview cuts around it.
  await page.getByRole("button", { name: "Crop and focus Photo" }).click();
  const focus = page.getByRole("slider", { name: "Focus point" });
  await focus.focus();
  await focus.press("Shift+ArrowUp");
  await page.getByRole("button", { name: "Done" }).click();
  await waitSaved(page);
  await expect(frame(page).locator('img[src*="c_crop"][src*="e2e-founder"]')).toBeVisible();

  await publish(page);
  const anon = await anonymous(browser);
  const pub = await anon.newPage();
  await expect(async () => {
    await pub.goto("/");
    await expect(pub.locator('img[src*="e2e-founder"]')).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });

  // Back to the Team profile: the override fields stay, unused.
  await page.getByRole("checkbox", { name: /Use the Team profile/ }).check();
  await page.getByRole("button", { name: "Remove Photo" }).click();
  await page.getByRole("textbox", { name: "Name", exact: true }).fill("");
  await publish(page);
  await expect(async () => {
    await pub.goto("/");
    await expect(pub.locator('img[src*="e2e-founder"]')).toHaveCount(0, { timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await anon.close();
});

test("the hero drawing always plays for visitors; the editor turns it off or changes its speed", async ({ page, browser }) => {
  // Several publishes, each waited for on the public page: more than the default 30 s on a busy run.
  test.setTimeout(90_000);
  const anon = await anonymous(browser);
  const pub = await anon.newPage();
  await pub.goto("/");
  await expect(pub.locator("figure[data-flow]")).toBeVisible();
  await expect(pub.locator("figure[data-flow]")).not.toHaveAttribute("data-still", "");
  await expect(pub.getByRole("button", { name: /^(Pause|Play)/ })).toHaveCount(0);

  await openEditor(page, "home");
  await frame(page).getByRole("heading", { level: 1 }).click();
  await page.getByRole("checkbox", { name: /Animate the drawing/ }).uncheck();
  await waitSaved(page);
  await expect(frame(page).locator("figure[data-flow]")).toHaveAttribute("data-still", "");
  await page.getByRole("checkbox", { name: /Animate the drawing/ }).check();
  await page.getByLabel("Animation speed").selectOption("fast");
  await waitSaved(page);
  const fig = frame(page).locator("figure[data-flow]");
  await expect(fig).not.toHaveAttribute("data-still", "");
  await expect(fig).toHaveAttribute("style", /--flow-speed:\s*1\.7/);
  // Back to the designed pace.
  await page.getByLabel("Animation speed").selectOption("normal");
  await publish(page);
  await anon.close();
});

test("testimonials: add, publish, archive and delete one; approve one a client sent through the request link", async ({ page, browser }) => {
  // Several publishes, each waited for on the public page: more than the default 30 s on a busy run.
  test.setTimeout(90_000);
  await autoConfirm(page);
  const anon = await anonymous(browser);
  const pub = await anon.newPage();
  const showsOnHome = (text: string, n: number) =>
    expect(async () => {
      await pub.goto("/");
      await expect(pub.getByText(text)).toHaveCount(n, { timeout: 1000 });
    }).toPass({ timeout: 20_000 });

  // Add one the owner received: it starts hidden.
  await openEditor(page, "home", "testimonials");
  const panel = page.getByRole("complementary", { name: "Testimonials" });
  await panel.getByRole("button", { name: "Add testimonial" }).click();
  const dialog = page.getByRole("dialog", { name: "Add testimonial" });
  await dialog.getByLabel("Their words").fill("They rebuilt our booking flow in four weeks and stayed on after launch.");
  await dialog.getByRole("textbox", { name: "Name", exact: true }).fill("E2E Client");
  await dialog.getByRole("textbox", { name: "Company" }).fill("E2E Co");
  await dialog.getByTestId("testimonial-save").click();
  const row = panel.getByTestId("testimonial-row").filter({ hasText: "E2E Client" });
  await expect(row).toContainText("Hidden");
  await row.getByRole("button", { name: "Publish E2E Client" }).click();
  await expect(row).toContainText("On the site");
  await showsOnHome("They rebuilt our booking flow", 1);

  // Archive takes it off the site; delete removes it for good.
  await row.getByRole("button", { name: "Archive E2E Client" }).click();
  await panel.getByText(/^Archived \(/).click();
  const archived = panel.getByTestId("testimonial-archived").filter({ hasText: "E2E Client" });
  await expect(archived).toBeVisible();
  await showsOnHome("They rebuilt our booking flow", 0);
  await archived.getByRole("button", { name: "Delete E2E Client" }).click();
  await expect(archived).toHaveCount(0);

  // The request link: a client writes, it waits for the owner, approve publishes it.
  await panel.getByRole("button", { name: "Turn on the link" }).click();
  const link = await panel.getByTestId("request-link").inputValue();
  const path = new URL(link).pathname;
  expect(path).toMatch(/^\/testimonial\/[A-Za-z0-9_-]{24}$/);
  await pub.goto(path);
  await expect(pub.getByRole("heading", { level: 1 })).toHaveText("Share a few words");
  await expect(pub.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  const form = pub.getByTestId("testimonial-request");
  await form.getByLabel("Name", { exact: true }).fill("E2E Sender");
  await form.getByRole("textbox", { name: /^Email/ }).fill("e2e-sender@example.com");
  await form.getByLabel("Your words").fill("Clear plans, honest timelines and a site our customers actually use.");
  await form.getByLabel(/may publish these words/).check();
  await form.getByRole("button", { name: "Send", exact: true }).click();
  await expect(pub.getByRole("heading", { name: "Thank you" })).toBeVisible();
  await showsOnHome("Clear plans, honest timelines", 0);
  // A wrong link is a 404.
  expect((await pub.goto("/testimonial/AAAAAAAAAAAAAAAAAAAAAAAA"))?.status()).toBe(404);

  await openEditor(page, "home", "testimonials");
  const waiting = panel.getByTestId("testimonial-pending").filter({ hasText: "E2E Sender" });
  await expect(waiting).toContainText("e2e-sender@example.com");
  await waiting.getByRole("button", { name: "Approve and publish E2E Sender" }).click();
  const approved = panel.getByTestId("testimonial-row").filter({ hasText: "E2E Sender" });
  await expect(approved).toContainText("On the site");
  await showsOnHome("Clear plans, honest timelines", 1);

  // Put things back: archive and delete it, turn the link off (the old link stops working).
  await approved.getByRole("button", { name: "Archive E2E Sender" }).click();
  await panel.getByText(/^Archived \(/).click();
  await panel.getByTestId("testimonial-archived").filter({ hasText: "E2E Sender" }).getByRole("button", { name: "Delete E2E Sender" }).click();
  await expect(panel.getByRole("status").filter({ hasText: "Deleted the testimonial from E2E Sender." })).toBeVisible();
  await expect(panel.locator('[data-testid^="testimonial-"]').filter({ hasText: "E2E Sender" })).toHaveCount(0);
  await panel.getByRole("button", { name: "Turn off" }).click();
  await expect(panel.getByRole("button", { name: "Turn on the link" })).toBeVisible();
  expect((await pub.goto(path))?.status()).toBe(404);
  await anon.close();
});
