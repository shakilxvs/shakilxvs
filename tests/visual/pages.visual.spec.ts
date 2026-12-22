import { expect, test } from "@playwright/test";

/** Every built-in public page the CMS now drives, plus the 404. */
const PAGES = [
  ["home", "/"],
  ["services", "/services"],
  ["work", "/work"],
  ["about", "/about"],
  ["team", "/team"],
  ["careers", "/careers"],
  ["insights", "/insights"],
  ["log", "/log"],
  ["contact", "/contact"],
  ["privacy", "/privacy"],
  ["terms", "/terms"],
  ["shop", "/shop"],
  ["not-found", "/this-page-does-not-exist"],
] as const;

for (const [name, path] of PAGES) {
  test(`${name} looks the same`, async ({ page }) => {
    await page.goto(path, { waitUntil: "networkidle" });
    // Reveal-on-scroll and line reveals: show everything, so the shot does not depend on scroll timing.
    await page.addStyleTag({ content: ".rv,.ln,.lnw{opacity:1!important;transform:none!important;transition:none!important;animation:none!important}" });
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: true });
  });
}
