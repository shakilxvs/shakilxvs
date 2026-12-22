import { expect, test, type Browser } from "@playwright/test";
import { autoConfirm } from "./support/confirm";

// Directive 9.2 end to end, on the local PGlite database: the owner invites someone straight
// from Admin → Team (no job application) → they open the link, set a password and send their
// profile → the owner approves → the owner suspends (signed out, can't sign in) → reactivates.

// The suspend step signs in three times (password hashing) and waits for the public page:
// give the group room on a slow runner; each assertion keeps its own timeout.
test.describe.configure({ mode: "serial", timeout: 90_000 });

// A fresh member for every run of the group, so a retry or --repeat-each starts clean instead of
// meeting the person the last run invited ("already on the team").
const MEMBER = { name: "", email: "", ip: "", role: "Content designer", password: "farhana-e2e-password" };
let HANDLE = "";
let inviteUrl = "";
let personUrl = "";

test.beforeAll(() => {
  const id = `${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
  MEMBER.name = `Farhana ${id}`;
  MEMBER.email = `farhana.${id}@example.com`;
  HANDLE = `farhana-${id}`;
  const octet = () => 1 + Math.floor(Math.random() * 250);
  MEMBER.ip = `10.${octet()}.${octet()}.${octet()}`;
  inviteUrl = "";
  personUrl = "";
});

// The member signs in from their own address, like a real person: sign-in is rate limited per
// client IP (5 a minute), and with no forwarded address every sign-in in the suite shares one bucket.
async function memberPage(browser: Browser) {
  const ctx = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": MEMBER.ip } });
  return { ctx, page: await ctx.newPage() };
}

async function signInAsMember(browser: Browser) {
  const { ctx, page } = await memberPage(browser);
  await page.goto("/sign-in?next=%2Fhub");
  await page.getByLabel("Email").fill(MEMBER.email);
  await page.getByLabel("Password").fill(MEMBER.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  return { ctx, page };
}

test("invite a member from Admin → Team", async ({ page }) => {
  await page.goto("/admin/people");
  await page.getByRole("link", { name: "Invite member" }).click();
  await expect(page).toHaveURL(/\/admin\/people\/invite$/);
  const form = page.getByRole("form", { name: "Invite a team member" });
  await form.getByLabel("Name").fill(MEMBER.name);
  await form.getByLabel("Email").fill(MEMBER.email);
  await form.getByLabel("Role on the team").fill(MEMBER.role);
  await form.getByRole("button", { name: "Send invite" }).click();
  const banner = page.getByText(/Single-use link, valid 72 hours:/);
  await expect(banner).toBeVisible();
  inviteUrl = /(https?:\/\/\S+\/join\?token=[A-Za-z0-9_-]{43})/.exec((await banner.textContent()) ?? "")?.[1] ?? "";
  expect(inviteUrl).not.toBe("");

  // Listed as Invited, with no public page.
  await page.goto("/admin/people?status=invited");
  await page.getByRole("link", { name: MEMBER.name }).click();
  await expect(page).toHaveURL(/\/admin\/people\/[0-9a-f-]{36}$/);
  personUrl = page.url();
  await expect(page.getByRole("region", { name: "Access" }).getByText("Invite sent. They haven't joined yet.")).toBeVisible();
});

test("open the link, set a password and send the profile", async ({ browser }) => {
  const { ctx, page } = await memberPage(browser);
  await page.goto(new URL(inviteUrl).pathname + new URL(inviteUrl).search);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Welcome, Farhana");
  await page.getByLabel("Password", { exact: true }).fill(MEMBER.password);
  await page.getByLabel("Type it again").fill(MEMBER.password);
  await page.getByRole("button", { name: "Join the team" }).click();
  await expect(page).toHaveURL(/\/hub\/profile/);

  await page.getByLabel("Handle").fill(HANDLE);
  await page.getByLabel("Short bio").fill("Content designer. I write the words that make products easy to use.");
  await page.getByRole("radio", { name: /^Public/ }).check();
  await page.getByRole("button", { name: "Send for approval" }).click();
  await expect(page.getByText("Sent for approval.")).toBeVisible();
  expect((await page.request.get(`/team/${HANDLE}`)).status()).toBe(404);
  await ctx.close();
});

test("approve: the member is active and public", async ({ page }) => {
  await page.goto(personUrl);
  await expect(page.getByRole("heading", { name: "Profile waiting for approval" })).toBeVisible();
  await page.getByRole("button", { name: "Approve and publish" }).click();
  await expect(page.getByRole("status").getByText(`Approved. Live at /team/${HANDLE}.`)).toBeVisible();
  await expect(page.getByRole("region", { name: "Access" }).getByText("Has the team hub.")).toBeVisible();
  await page.goto(`/team/${HANDLE}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName(MEMBER.name);
});

test("suspend: signed out everywhere and can't sign in; reactivate lets them back", async ({ browser, page }) => {
  // The member is signed in to the hub.
  const member = await signInAsMember(browser);
  await expect(member.page).toHaveURL(/\/hub$/);

  await page.goto(personUrl);
  await autoConfirm(page);
  await page.getByRole("region", { name: "Access" }).getByRole("button", { name: "Suspend" }).click();
  await expect(page.getByText("Suspended. They were signed out everywhere")).toBeVisible();

  // Their open session is gone: the hub sends them to sign in.
  await member.page.goto("/hub");
  await expect(member.page).toHaveURL(/\/sign-in\?next=%2Fhub/);
  await member.ctx.close();

  // And they can't start a new one.
  const again = await signInAsMember(browser);
  await expect(again.page.getByText("Email or password is incorrect.")).toBeVisible();
  await again.ctx.close();

  // Off the public site while suspended.
  await expect(async () => {
    expect((await page.request.get(`/team/${HANDLE}`)).status()).toBe(404);
  }).toPass({ timeout: 15_000 });

  await page.goto(personUrl);
  await page.getByRole("region", { name: "Access" }).getByRole("button", { name: "Reactivate" }).click();
  await expect(page.getByText("Reactivated. They can sign in to the team hub again.")).toBeVisible();
  const back = await signInAsMember(browser);
  await expect(back.page).toHaveURL(/\/hub$/);
  await back.ctx.close();
});
