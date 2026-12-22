import { expect, test } from "@playwright/test";

// The Work module (XVSTask replacement) on the local PGlite database, as the signed-in owner:
// business → member → task → assign → comment → mark done, then the history shows it all.
test("business → task → assign → comment → done", async ({ page }) => {
  test.setTimeout(120_000);
  const stamp = Date.now().toString(36);
  const bizName = `Acme ${stamp}`;
  const member = `Mia ${stamp}`;
  const title = `Set up the theme ${stamp}`;

  // 1. Business (gets the 32 default categories)
  await page.goto("/admin/work?view=businesses");
  const addBiz = page.getByRole("form", { name: "Add a business" });
  await addBiz.getByLabel("Name").fill(bizName);
  await addBiz.getByRole("button", { name: "Add business" }).click();
  await expect(addBiz.getByText("Business added with the default categories.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Businesses" }).getByText(bizName)).toBeVisible();

  // 2. A team member with edit access to it (no email goes out locally: no Resend key)
  await page.goto("/admin/work?view=team");
  const addMember = page.getByRole("form", { name: "Add a member" });
  await addMember.getByLabel("Email").fill(`mia-${stamp}@example.com`);
  await addMember.getByLabel("Name").fill(member);
  await addMember.getByLabel(`Access to ${bizName}`).selectOption("write");
  await addMember.getByRole("button", { name: "Add member" }).click();
  await expect(addMember.getByText(/Member added/)).toBeVisible();

  // 3. Task with a rich-text description
  await page.goto("/admin/work?new=1");
  const form = page.getByRole("form", { name: "New task" });
  await form.getByLabel("Business").selectOption({ label: bizName });
  await form.getByLabel("Title").fill(title);
  const editor = form.getByRole("textbox", { name: "Description" });
  await editor.click();
  await page.keyboard.type("Install the theme and check mobile");
  await page.keyboard.press("Shift+ArrowLeft", { delay: 0 });
  for (let i = 0; i < 5; i++) await page.keyboard.press("Shift+ArrowLeft");
  await form.getByRole("button", { name: "Bold" }).click();
  await expect(editor.locator("b, strong")).toHaveText("mobile");
  await form.getByLabel("Priority").selectOption("high");
  await form.getByLabel("Deadline").fill("2027-01-15");
  await form.getByRole("button", { name: "Add task" }).click();
  await expect(page).toHaveURL(/\/admin\/work\?task=[0-9a-f-]{36}$/);
  const panel = page.getByRole("complementary", { name: "Task details" });
  await expect(panel.getByRole("heading", { name: title })).toBeVisible();
  await expect(panel.locator("b, strong").filter({ hasText: "mobile" })).toBeVisible();
  await expect(panel.getByText("Install the theme and check")).toBeVisible();

  // 4. Assign the member
  const assign = panel.getByRole("form", { name: "Assign people" });
  await assign.getByLabel(member).check();
  await assign.getByRole("button", { name: "Save assignees" }).click();
  await expect(assign.getByText("Assignees saved.")).toBeVisible();

  // 5. Comment
  const comment = panel.getByRole("form", { name: "Add a comment" });
  await comment.getByLabel("Add a comment").fill(`Header first, please ${stamp}`);
  await comment.getByRole("button", { name: "Post comment" }).click();
  await expect(comment.getByText("Comment posted.")).toBeVisible();
  await expect(panel.getByText(`Header first, please ${stamp}`)).toBeVisible();

  // 6. Done: needs the status confirm and the completion confirm
  const status = panel.getByRole("form", { name: "Change status" });
  await status.getByLabel("Status").selectOption("done");
  await status.getByLabel("Yes, change the status").check();
  await status.getByLabel("The work is finished").check();
  await status.getByLabel("Completion note (optional)").fill("Shipped on mobile and desktop.");
  await status.getByRole("button", { name: "Save status" }).click();
  await expect(status.getByText("Status updated.")).toBeVisible();
  await page.reload();
  const after = page.getByRole("complementary", { name: "Task details" });
  await expect(after.getByText("Shipped on mobile and desktop.").first()).toBeVisible();
  await expect(after.getByRole("form", { name: "Change status" }).getByLabel("Status")).toHaveValue("done");

  // 7. History has every step
  await page.goto("/admin/work?view=activity");
  const activity = page.getByRole("region", { name: "Activity" });
  await expect(activity.getByText(`Added task ${title}`)).toBeVisible();
  await expect(activity.getByText(`Commented on ${title}`)).toBeVisible();
  await expect(activity.getByText(`Changed ${title} to Done`)).toBeVisible();
});

test("signed-out visitors can't reach Work", async ({ browser }) => {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await page.goto("/hub/work");
  await expect(page).toHaveURL(/\/sign-in\?next=/);
  await page.goto("/admin/work");
  await expect(page).toHaveURL(/\/sign-in\?next=/);
  const res = await page.request.post("/api/work/cron", { data: {}, maxRedirects: 0 });
  expect([401, 503]).toContain(res.status());
  await context.close();
});
