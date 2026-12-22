import { expect, test, type Browser, type Page } from "@playwright/test";
import { openEditor, publish, waitSaved } from "./support/editor";

// The home page's team section (audit row E2) in the site editor: pick people and their order,
// see it in the preview and on the live home page, hide it and show it again. Runs with the
// other site-editor specs, after the admin project (which adds listed team members), and puts
// the section back as it was.
test.describe.configure({ mode: "serial" });
// Each test publishes and waits for the live page, like the other site-editor specs.
test.describe.configure({ timeout: 90_000 });

const anonymous = (browser: Browser) => browser.newContext({ storageState: { cookies: [], origins: [] } });
const frame = (page: Page) => page.frameLocator('iframe[data-testid="preview"]');

/** A listed member besides the founder, so the section has a team to show. */
async function ensureMember(page: Page) {
  if ((await page.request.get("/team/home-team-e2e")).status() === 200) return;
  await page.goto("/admin/people/new");
  await page.getByRole("textbox", { name: "Name", exact: true }).fill("Tania Ahmed");
  await page.getByRole("textbox", { name: "Handle", exact: true }).fill("home-team-e2e");
  await page.getByRole("textbox", { name: "Role", exact: true }).first().fill("Project manager");
  await page.getByRole("combobox", { name: "Who can see this profile" }).selectOption("public");
  await page.getByRole("combobox", { name: "Status" }).selectOption("active");
  await page.getByRole("button", { name: /^Save/ }).click();
  await expect(page).toHaveURL(/\/admin\/people\/[0-9a-f-]{36}$/);
}

const teamSection = (p: Page | ReturnType<typeof frame>) => p.locator("[data-home-team]");

test("pick people and their order, preview it, publish it", async ({ page, browser }) => {
  await ensureMember(page);
  await openEditor(page, "home");
  await page.locator(".se-sec-main", { has: page.locator(".se-row-label", { hasText: /^Team$/ }) }).click();
  const people = page.getByRole("group", { name: "People" });
  await people.getByRole("button", { name: "Add person" }).click();
  await people.getByRole("button", { name: "Add person" }).click();
  await people.getByRole("combobox", { name: "Person" }).nth(0).selectOption("home-team-e2e");
  await people.getByRole("combobox", { name: "Person" }).nth(1).selectOption("shakil");
  await waitSaved(page);
  // One card per person (the "Meet the team" link sits outside the list).
  await expect(teamSection(frame(page)).getByRole("listitem")).toHaveCount(2);
  await expect(teamSection(frame(page)).getByRole("listitem").first()).toContainText("Tania Ahmed");

  // Swap the order.
  await people.getByRole("button", { name: "Move Person 2 up" }).click();
  await waitSaved(page);
  await expect(teamSection(frame(page)).getByRole("listitem").first()).not.toContainText("Tania Ahmed");

  await publish(page);
  const anon = await anonymous(browser);
  const pub = await anon.newPage();
  await expect(async () => {
    await pub.goto("/");
    await expect(teamSection(pub).getByRole("heading", { level: 2 })).toHaveText("The team", { timeout: 1000 });
    await expect(teamSection(pub).getByRole("link", { name: /Tania Ahmed/ })).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  const names = await teamSection(pub).getByRole("listitem").allTextContents();
  expect(names.findIndex((n) => n.includes("Tania Ahmed"))).toBe(1);
  await anon.close();
});

test("hide the team section, publish, and it's gone; show it again", async ({ page, browser }) => {
  await openEditor(page, "home");
  await page.getByRole("button", { name: "Hide Team", exact: true }).click();
  await waitSaved(page);
  await publish(page);
  const anon = await anonymous(browser);
  const pub = await anon.newPage();
  await expect(async () => {
    await pub.goto("/");
    await expect(teamSection(pub)).toHaveCount(0, { timeout: 1000 });
  }).toPass({ timeout: 20_000 });

  // Put it back: shown, nobody picked (everyone on the Team page, in the Team order).
  await page.getByRole("button", { name: "Show Team", exact: true }).click();
  await page.locator(".se-sec-main", { has: page.locator(".se-row-label", { hasText: /^Team$/ }) }).click();
  const people = page.getByRole("group", { name: "People" });
  await people.getByRole("button", { name: "Remove Person 2" }).click();
  await people.getByRole("button", { name: "Remove Person 1" }).click();
  await waitSaved(page);
  await publish(page);
  // Back on the page with the automatic list: everyone on the Team page, in Team order.
  await expect(async () => {
    await pub.goto("/");
    await expect(teamSection(pub).getByRole("heading", { level: 2 })).toHaveText("The team", { timeout: 1000 });
    expect(await teamSection(pub).getByRole("listitem").count()).toBeGreaterThan(2);
  }).toPass({ timeout: 20_000 });
  await anon.close();
});
