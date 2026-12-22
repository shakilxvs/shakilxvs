import { expect as base, test, type Page } from "@playwright/test";
import { openEditor, publish } from "./support/editor";

// The Studio build tag is edited per project, and the /payment drawing is a choice under Texts.
// Runs in the "cms" project (after the public specs): it publishes a site-wide text, then puts it back.
const expect = base.configure({ timeout: 20_000 });
test.describe.configure({ timeout: 120_000 });

const banner = (page: Page) => page.locator(".a-banner");

test("a project without a client: the tag is reworded, hidden, and never shown once a client is set", async ({ page, browser }) => {
  page.on("dialog", (d) => d.accept());
  const stamp = Date.now().toString(36);
  const slug = `tag-check-${stamp}`;
  await page.goto("/admin/projects/new");
  await page.getByRole("textbox", { name: "Title", exact: true }).fill(`Tag check ${stamp}`);
  await page.getByRole("textbox", { name: "Slug", exact: true }).fill(slug);
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(banner(page).filter({ hasText: /Published/ })).toBeVisible();
  const editor = new URL(page.url()).pathname;

  const visitor = await (await browser.newContext()).newPage();
  const tagOnPage = async (want: string | null) => {
    await expect(async () => {
      await visitor.goto(`/work/${slug}`);
      if (want) await expect(visitor.locator(".tag.tq")).toHaveText(want, { timeout: 1000 });
      else await expect(visitor.locator(".tag.tq")).toHaveCount(0, { timeout: 1000 });
    }).toPass({ timeout: 20_000 });
  };
  await tagOnPage("Studio build");

  // Reworded.
  await page.getByRole("textbox", { name: "Tag when there is no client" }).fill("Own product");
  await page.getByRole("button", { name: "Save and update site" }).click();
  await expect(banner(page).filter({ hasText: /Saved|updated/ })).toBeVisible();
  await tagOnPage("Own product");

  // Sample or concept wording is refused.
  await page.getByRole("textbox", { name: "Tag when there is no client" }).fill("Concept");
  await page.getByRole("button", { name: "Save and update site" }).click();
  await expect(page.getByText(/never shows sample or concept marks/)).toBeVisible();
  await page.goto(editor);

  // Hidden.
  await page.getByRole("checkbox", { name: "Show the tag" }).uncheck();
  await page.getByRole("button", { name: "Save and update site" }).click();
  await expect(banner(page).filter({ hasText: /Saved|updated/ })).toBeVisible();
  await tagOnPage(null);

  // Shown again, but a client is set: client work never carries it.
  await page.getByRole("checkbox", { name: "Show the tag" }).check();
  await page.getByRole("textbox", { name: "Client", exact: true }).fill("Acme Dental");
  await page.getByRole("button", { name: "Save and update site" }).click();
  await expect(banner(page).filter({ hasText: /Saved|updated/ })).toBeVisible();
  await tagOnPage(null);

  await visitor.context().close();
  await page.goto(editor);
  await page.getByRole("button", { name: "Delete permanently" }).click();
  await expect(page).toHaveURL(/\/admin\/projects\?deleted=1$/);
});

test("the /payment drawing is shown or hidden under Texts", async ({ page, browser }) => {
  const setArt = async (value: "show" | "hide") => {
    await openEditor(page, "careers", "texts");
    await page.getByRole("textbox", { name: "Find a text anywhere" }).fill("payment.art");
    await page.locator('select[data-string-key="payment.art"]').selectOption(value);
    await publish(page);
  };
  const visitor = await (await browser.newContext()).newPage();
  const drawings = async (n: number) => {
    await expect(async () => {
      await visitor.goto("/payment");
      await expect(visitor.locator(".hart svg[data-art='payment']")).toHaveCount(n, { timeout: 1000 });
    }).toPass({ timeout: 20_000 });
  };

  await setArt("hide");
  await drawings(0);
  await setArt("show");
  await drawings(1);
  await visitor.context().close();
});
