import { expect as base, test } from "@playwright/test";
import { autoConfirm } from "./support/confirm";
import { openEditor, publish } from "./support/editor";

// The Studio build tag is edited per project, the /payment drawing is a choice under Texts, and the
// logo wall shows only marks the owner adds. Runs in the "cms" project (after the public specs):
// it changes site-wide settings, then puts them back.
const expect = base.configure({ timeout: 20_000 });
test.describe.configure({ timeout: 120_000 });

test("a project without a client: the tag is reworded, hidden, and never shown once a client is set", async ({ page, browser }) => {
  await autoConfirm(page);
  const stamp = Date.now().toString(36);
  const slug = `tag-check-${stamp}`;
  await page.goto("/admin/projects/new");
  await page.getByRole("textbox", { name: "Title", exact: true }).fill(`Tag check ${stamp}`);
  await page.getByRole("textbox", { name: "Slug", exact: true }).fill(slug);
  await page.getByRole("button", { name: "Publish" }).click();
  // A new item moves to its own edit page; start from a fresh load of it so no edit races the remount.
  await expect(page).toHaveURL(/\/admin\/projects\/[0-9a-f-]{36}$/);
  const editor = new URL(page.url()).pathname;
  await page.waitForLoadState("networkidle");
  await page.goto(editor);
  await expect(page.getByRole("textbox", { name: "Title", exact: true })).toHaveValue(`Tag check ${stamp}`);

  const visitor = await (await browser.newContext()).newPage();
  const tagOnPage = async (want: string | null) => {
    await expect(async () => {
      await visitor.goto(`/work/${slug}`);
      if (want) await expect(visitor.locator(".tag.tq")).toHaveText(want, { timeout: 1000 });
      else await expect(visitor.locator(".tag.tq")).toHaveCount(0, { timeout: 1000 });
    }).toPass({ timeout: 20_000 });
  };
  await tagOnPage("Studio build");

  // Waits for the save itself, then reloads: the form remounts after a save (and can wipe an edit
  // typed during that), so each step starts from a fresh load of what was saved.
  const save = async ({ reload = true } = {}) => {
    const done = page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === editor);
    await page.getByRole("button", { name: "Save and update site" }).click();
    expect((await done).ok()).toBe(true);
    if (reload) {
      await page.waitForLoadState("networkidle");
      await page.goto(editor);
    }
  };

  // Reworded.
  await page.getByRole("textbox", { name: "Tag when there is no client" }).fill("Own product");
  await save();
  await tagOnPage("Own product");

  // Sample or concept wording is refused.
  await page.getByRole("textbox", { name: "Tag when there is no client" }).fill("Concept");
  await save({ reload: false });
  await expect(page.getByText(/never shows sample or concept marks/)).toBeVisible();
  await page.goto(editor);

  await expect(page.getByRole("textbox", { name: "Tag when there is no client" })).toHaveValue("Own product");

  // Hidden.
  await page.getByRole("switch", { name: "Show the tag" }).uncheck();
  await save();
  await tagOnPage(null);

  // Shown again, but a client is set: client work never carries it.
  await page.goto(editor);
  await expect(page.getByRole("switch", { name: "Show the tag" })).not.toBeChecked();
  await page.getByRole("switch", { name: "Show the tag" }).check();
  await page.getByRole("textbox", { name: "Client", exact: true }).fill("Acme Dental");
  await save();
  await page.goto(editor);
  await expect(page.getByRole("textbox", { name: "Client", exact: true })).toHaveValue("Acme Dental");
  await expect(page.getByRole("switch", { name: "Show the tag" })).toBeChecked();
  await tagOnPage(null);

  await visitor.context().close();
  // A published item is archived before it can be deleted.
  await page.goto(editor);
  await page.getByRole("button", { name: "Archive" }).click();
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

test("the logo wall stays off until switched on, then shows only the marks the owner adds", async ({ page, browser }) => {
  await autoConfirm(page);
  const name = `Honest Client ${Date.now().toString(36)}`;
  await page.goto("/admin/logos/new");
  await page.getByLabel("Client name").fill(name);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/logos$/);
  await expect(page.locator("body")).toContainText("The whole strip is off");

  // Saves the "Worked with" switch (a role="switch" toggle); waits for the save itself, then
  // reloads to check it stuck. Each step has its own timeout, so a changed control fails here
  // with its own message instead of running into the test timeout.
  const wallSwitch = () => page.getByRole("switch", { name: "Show the “Worked with” strip" });
  const setWall = async (on: boolean) => {
    await page.goto("/admin/settings");
    await wallSwitch().setChecked(on, { timeout: 20_000 });
    const done = page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/admin/settings", { timeout: 20_000 });
    await page.getByRole("button", { name: "Save settings" }).click({ timeout: 20_000 });
    expect((await done).ok()).toBe(true);
    await page.waitForLoadState("networkidle");
    await page.goto("/admin/settings");
    await expect(wallSwitch()).toBeChecked({ checked: on });
  };

  const visitor = await (await browser.newContext({ storageState: { cookies: [], origins: [] } })).newPage();
  const wall = visitor.locator("section", { has: visitor.locator("#cl-h") });
  await visitor.goto("/");
  await expect(visitor.locator("#cl-h")).toHaveCount(0);

  try {
    await setWall(true);
    await expect(async () => {
      await visitor.goto("/");
      await expect(wall.getByText(name, { exact: true })).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 20_000 });
    await expect(wall.locator("img[src*='samples']")).toHaveCount(0);
  } finally {
    // Put the wall back off. Skipped if the test already ended, so this never hides the real error.
    if (!page.isClosed()) await setWall(false);
  }
  await expect(async () => {
    await visitor.goto("/");
    await expect(visitor.locator("#cl-h")).toHaveCount(0, { timeout: 2000 });
  }).toPass({ timeout: 20_000 });
  await visitor.context().close();

  // Clean up: a shown mark is hidden before it can be deleted.
  await page.goto("/admin/logos");
  const row = page.getByRole("row").filter({ hasText: name });
  await row.getByRole("button", { name: /^Hide/ }).click({ timeout: 20_000 });
  await expect(row).toContainText("Hidden");
  await page.getByRole("link", { name, exact: true }).click({ timeout: 20_000 });
  await page.getByRole("button", { name: "Delete permanently" }).click({ timeout: 20_000 });
  await expect(page).toHaveURL(/\/admin\/logos\?deleted=1$/);
});
