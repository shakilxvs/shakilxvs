import { expect, test, type Browser, type Page } from "@playwright/test";
import { fakeCloudinary, PNG } from "./support/cloudinary";
import { openEditor, publish, waitSaved } from "./support/editor";

// Site-wide settings that used to live in code: search and sharing defaults (JSON-LD, title
// suffix, share card), a page's own share image with its fallback, system email wording, and
// what the assistant may answer from. They change every public page, so this file runs with the
// other "cms" specs after the public and admin suites, one test at a time, and puts everything back.

test.describe.configure({ mode: "serial" });

const anonymous = (browser: Browser) => browser.newContext({ storageState: { cookies: [], origins: [] } });

type LdNode = { "@type"?: string | string[]; name?: string; description?: string; sameAs?: string[] };
async function saveSettings(page: Page) {
  await page.getByRole("form", { name: "Site settings" }).getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Settings saved.")).toBeVisible();
}

async function orgLd(page: Page): Promise<LdNode | undefined> {
  const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
  const nodes = blocks.flatMap((b) => [JSON.parse(b)].flat() as LdNode[]);
  return nodes.find((n) => [n["@type"]].flat().includes("Organization"));
}

test("search and sharing defaults: studio name and description in JSON-LD, extra profiles, share image", async ({ page, browser }) => {
  test.setTimeout(90_000);
  await fakeCloudinary(page, "site/e2e-share");
  await page.goto("/admin/settings");
  const form = page.getByRole("form", { name: "Site settings" });
  await form.getByLabel("Studio name for search engines").fill("shakilxvs studio");
  await form.getByLabel("Studio description for search engines").fill("An e2e studio description for search engines.");
  await form.getByLabel("Other profiles").fill("https://clutch.co/profile/e2e-studio");
  // The site-wide share image: an upload replaces the generated card.
  const share = form.getByRole("group", { name: "Share image" });
  await share.getByRole("button", { name: /^(Choose|Change) image$/ }).click();
  // The new upload is selected for you; "Use selected" puts it in the field.
  const library = page.getByRole("dialog", { name: "Media library" });
  await library.locator('input[type="file"]').setInputFiles({ name: "share.png", mimeType: "image/png", buffer: PNG });
  await library.getByRole("button", { name: "Use selected" }).click();
  await expect(share.getByRole("img", { name: /e2e-share/ })).toBeVisible();
  await saveSettings(page);

  // Kept after a reload.
  await page.reload();
  await expect(form.getByLabel("Studio name for search engines")).toHaveValue("shakilxvs studio");
  await expect(share.getByRole("img", { name: /e2e-share/ })).toBeVisible();

  const anon = await anonymous(browser);
  const pub = await anon.newPage();
  await expect(async () => {
    await pub.goto("/about");
    const org = await orgLd(pub);
    expect(org?.name).toBe("shakilxvs studio");
    expect(org?.description).toBe("An e2e studio description for search engines.");
    expect(org?.sameAs).toContain("https://clutch.co/profile/e2e-studio");
    // The Social links stay in.
    expect(org?.sameAs?.some((l) => l.includes("github.com"))).toBe(true);
    await expect(pub).toHaveTitle(/· shakilxvs studio$/, { timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  // The share card still answers with an image: here the upload is not on Cloudinary, so the
  // generated card is the fallback.
  const card = await anon.request.get("/og.png");
  expect(card.status()).toBe(200);
  expect(card.headers()["content-type"]).toMatch(/^image\//);

  // Back to the built-in values.
  await form.getByLabel("Studio name for search engines").fill("");
  await form.getByLabel("Studio description for search engines").fill("");
  await form.getByLabel("Other profiles").fill("");
  await share.getByRole("button", { name: "Remove" }).click();
  await saveSettings(page);
  await expect(async () => {
    await pub.goto("/about");
    const org = await orgLd(pub);
    expect(org?.name).toBe("shakilxvs");
    expect(org?.sameAs).not.toContain("https://clutch.co/profile/e2e-studio");
  }).toPass({ timeout: 20_000 });
  await anon.close();
});

test("a page's own share image replaces the site card, and removing it falls back", async ({ page, browser }) => {
  test.setTimeout(90_000);
  await fakeCloudinary(page, "site/e2e-terms-share");
  await openEditor(page, "terms");
  await page.getByTestId("page-settings").click();
  await page.getByRole("button", { name: "Choose or upload Share image" }).click();
  const library = page.getByRole("dialog", { name: "Media library" });
  await library.locator('input[type="file"]').setInputFiles({ name: "terms.png", mimeType: "image/png", buffer: PNG });
  await library.getByRole("button", { name: "Use selected" }).click();
  await expect(page.getByRole("button", { name: "Replace Share image" })).toBeVisible();
  await publish(page);

  const anon = await anonymous(browser);
  const pub = await anon.newPage();
  const og = pub.locator('meta[property="og:image"]');
  await expect(async () => {
    await pub.goto("/terms");
    await expect(og).toHaveAttribute("content", /e2e-terms-share/, { timeout: 1000 });
  }).toPass({ timeout: 20_000 });

  await page.getByRole("button", { name: "Remove Share image" }).click();
  await waitSaved(page);
  await publish(page);
  await expect(async () => {
    await pub.goto("/terms");
    await expect(og).toHaveAttribute("content", /\/og\.png$/, { timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await anon.close();
});

test("system email text: edit with a live preview, save, then back to the built-in text", async ({ page }) => {
  await page.goto("/admin/email/templates?t=password-reset");
  const form = page.getByRole("form", { name: /^Text of/ });
  const subject = page.getByTestId("email-subject");
  // Reset asks first, in the console's own dialog.
  const backToBuiltIn = async () => {
    await page.getByRole("form", { name: /^Text of/ }).getByRole("button", { name: "Use the built-in text" }).click();
    await page.getByRole("alertdialog", { name: "Go back to the built-in text for this email?" }).getByRole("button", { name: "Use the built-in text" }).click();
    await expect(page.getByText("Back to the built-in text.")).toBeVisible();
  };
  // A retry starts from the built-in text.
  if (await form.getByRole("button", { name: "Use the built-in text" }).isEnabled()) await backToBuiltIn();
  await expect(subject).toHaveText("Reset your shakilxvs password");

  await form.getByLabel("Subject").fill("Choose a new password ({minutes} min)");
  // The preview follows without saving: placeholders are filled from sample content.
  await expect(subject).toHaveText(/^Choose a new password \(\d+ min\)$/);
  await form.getByRole("button", { name: "Save text" }).click();
  await expect(page.getByText("Text saved. New emails use it.")).toBeVisible();

  await page.reload();
  await expect(page.getByRole("form", { name: /^Text of/ }).getByLabel("Subject")).toHaveValue("Choose a new password ({minutes} min)");
  await expect(subject).toHaveText(/^Choose a new password/);

  // The shared footer shows in the preview of every email.
  await page.getByRole("navigation", { name: "Templates" }).getByRole("link", { name: "Shared footer" }).click();
  await page.getByRole("form", { name: /^Text of/ }).getByLabel("Extra footer line").fill("Sent from the e2e studio.");
  await expect(page.frameLocator('[data-testid="email-preview"]').locator("body")).toContainText("Sent from the e2e studio.");

  await page.goto("/admin/email/templates?t=password-reset");
  await backToBuiltIn();
  await expect(subject).toHaveText("Reset your shakilxvs password");
});

test("assistant: provider status without secrets, and leaving content types or pages out of its answers", async ({ page, request }) => {
  test.setTimeout(90_000);
  await page.goto("/admin/assistant");
  // Read-only status: variable names and whether they are set, never a value.
  const vars = page.getByTestId("provider-env");
  await expect(vars).toContainText("ASSISTANT_PROVIDER");
  await page.getByRole("button", { name: "Check connection" }).click();
  await expect(page.getByTestId("provider-check")).toContainText("No model is configured");

  const urls = async () => ((await (await request.get("/api/assistant/index")).json()) as { urls: string[] }).urls;
  const form = page.getByRole("form", { name: "What the assistant can use" });
  // A retry starts with everything in.
  if (await page.getByText(/^\d+ left out$/).count()) {
    await form.locator('input[type="checkbox"]').evaluateAll((boxes) => boxes.forEach((b) => ((b as HTMLInputElement).checked = true)));
    await form.getByLabel("Other paths to leave out").fill("");
    await form.getByRole("button", { name: "Save what it can use" }).click();
    await expect(page.getByText("Saved. The assistant can use every public page.")).toBeVisible();
  }
  await expect(async () => expect(await urls()).toContain("/team/shakil")).toPass({ timeout: 20_000 });

  // A whole content type…
  await form.getByRole("checkbox", { name: /^Team profiles/ }).uncheck();
  await form.getByRole("button", { name: "Save what it can use" }).click();
  await expect(page.getByText("Saved. The assistant no longer answers from what you left out.")).toBeVisible();
  await expect(async () => expect(await urls()).not.toContain("/team/shakil")).toPass({ timeout: 20_000 });
  expect(await urls()).toContain("/about");

  // …or a single page.
  await page.reload();
  await form.getByRole("checkbox", { name: /^Team profiles/ }).check();
  await form.getByText(/^Pages in main pages/).click();
  await form.getByRole("checkbox", { name: /\(\/about\)$/ }).uncheck();
  await form.getByRole("button", { name: "Save what it can use" }).click();
  await expect(page.getByText("Saved. The assistant no longer answers from what you left out.")).toBeVisible();
  await expect(async () => {
    const now = await urls();
    expect(now).not.toContain("/about");
    expect(now).toContain("/team/shakil");
  }).toPass({ timeout: 20_000 });

  // Everything back.
  await page.reload();
  await form.getByText(/^Pages in main pages/).click();
  await form.getByRole("checkbox", { name: /\(\/about\)$/ }).check();
  await form.getByRole("button", { name: "Save what it can use" }).click();
  await expect(page.getByText("Saved. The assistant can use every public page.")).toBeVisible();
  await expect(async () => expect(await urls()).toContain("/about")).toPass({ timeout: 20_000 });
});
