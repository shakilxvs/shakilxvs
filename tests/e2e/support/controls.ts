import { expect, type Locator } from "@playwright/test";

/**
 * Picks an option in a console select, whichever form it takes: a short list is a native
 * <select> (selectOption), a long one is the filterable combobox (open, type, click the option).
 */
export async function choose(control: Locator, label: string) {
  const tag = await control.evaluate((el) => el.tagName.toLowerCase());
  if (tag === "select") {
    await control.selectOption({ label }).catch(() => control.selectOption(label));
    return;
  }
  await control.click();
  const page = control.page();
  const pop = page.locator(".a-select-pop");
  const filter = pop.getByRole("searchbox", { name: "Filter options" });
  if (await filter.count()) await filter.fill(label);
  await pop.getByRole("option", { name: label, exact: true }).click();
  await expect(control).toContainText(label);
}
