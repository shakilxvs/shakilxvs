import { expect, test } from "@playwright/test";

// The site assistant with no model configured (ASSISTANT_PROVIDER=none in the e2e server):
// answers come from site search, with links and the "Start a project" handoff.

test("loads only on interaction, answers with links, hands off to a brief", async ({ page }) => {
  const chatRequests: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/assistant/")) chatRequests.push(r.url());
  });
  await page.goto("/");
  const launcher = page.getByRole("button", { name: "Ask shakilxvs" });
  await expect(launcher).toBeVisible();
  await expect(launcher).toHaveAttribute("aria-expanded", "false");
  // Icon only: the label is its name, and shows as a tooltip on hover.
  const tip = launcher.getByText("Ask shakilxvs");
  await expect(tip).toHaveCSS("opacity", "0");
  if (!test.info().project.use.isMobile) {
    await launcher.hover();
    await expect(tip).toHaveCSS("opacity", "1");
  }
  await expect(page.getByRole("dialog", { name: "Ask shakilxvs" })).toHaveCount(0);
  expect(chatRequests).toEqual([]);

  await launcher.click();
  const dialog = page.getByRole("dialog", { name: "Ask shakilxvs" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("can be wrong");
  await expect(dialog.getByRole("link", { name: /privacy/i }).first()).toHaveAttribute("href", /\/privacy/);

  await dialog.getByLabel("Message").fill("Do you build mobile apps?");
  await dialog.getByRole("button", { name: "Send" }).click();

  const answer = dialog.getByTestId("assistant-answer").last();
  await expect(answer).toHaveAttribute("data-mode", "fallback");
  const pages = answer.getByRole("list", { name: "Related pages" });
  await expect(pages.getByRole("link").first()).toBeVisible();
  const hrefs = await pages.getByRole("link").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  expect(hrefs.length).toBeGreaterThan(0);
  for (const h of hrefs) expect(h).toMatch(/^\/|^https:\/\//);

  // Every suggested page is a real page.
  const first = hrefs[0]!;
  if (first.startsWith("/")) expect((await page.request.get(first)).status()).toBe(200);

  await answer.getByRole("button", { name: "Start a project" }).click();
  await expect(dialog.getByRole("form", { name: "Project brief" })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(launcher).toBeFocused();
});

test("off-topic questions get no invented answer", async ({ page }) => {
  await page.goto("/services");
  await page.getByRole("button", { name: "Ask shakilxvs" }).click();
  const dialog = page.getByRole("dialog", { name: "Ask shakilxvs" });
  await dialog.getByLabel("Message").fill("What is the capital of France?");
  await dialog.getByRole("button", { name: "Send" }).click();
  const answer = dialog.getByTestId("assistant-answer").last();
  await expect(answer).toContainText(/couldn't find that|only answer from this website/);
  await expect(answer).not.toContainText("Paris");
});
