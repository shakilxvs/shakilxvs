import { expect, type Page } from "@playwright/test";

/** Opens the site editor on a page (and panel) and waits for the live preview to be ready. */
export async function openEditor(page: Page, slug: string, panel?: "page" | "theme" | "texts" | "site" | "testimonials") {
  await page.goto(`/admin/editor?page=${encodeURIComponent(slug)}${panel ? `&panel=${panel}` : ""}`);
  await expect(page.getByTestId("preview")).toBeVisible();
  await expect(page.locator('.se-frame-note[data-busy="false"]')).toBeVisible({ timeout: 20_000 });
}

/** Every edit has reached the server as a draft (and the preview has been told to redraw). */
export async function waitSaved(page: Page) {
  // "idle": the edit matched what was already saved (e.g. a retried test), so there was nothing to send.
  await expect(page.locator('.se[data-unsaved="false"]').locator('[data-save-state="saved"], [data-save-state="idle"]')).toBeVisible({ timeout: 15_000 });
}

/**
 * Publishes whatever the editor has pending: this page and every site-wide draft. The cms project
 * runs one spec at a time for that reason. A retry may find its change already live.
 */
export async function publish(page: Page) {
  await waitSaved(page);
  await page.getByTestId("publish").click();
  await page.getByTestId("publish-confirm").click();
  await expect(page.getByText(/^(Published\. Your changes are live\.|Nothing new to publish\.)/)).toBeVisible({ timeout: 15_000 });
}

/** Sets (or, with "", clears) one site-wide text in the editor's Texts panel and publishes it. */
export async function setText(page: Page, key: string, value: string) {
  // Opened on a page no other spec edits: Publish also publishes the open page's draft.
  await openEditor(page, "careers", "texts");
  await page.getByRole("textbox", { name: "Find a text anywhere" }).fill(key);
  await page.locator(`[data-string-key="${key}"]`).fill(value);
  await publish(page);
}
