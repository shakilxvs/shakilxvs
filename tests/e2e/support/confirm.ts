import type { Page } from "@playwright/test";

/**
 * Accepts every "are you sure?" on the page: the console's own confirm dialog (`dialog.a-confirm`)
 * and any native `window.confirm` (the site editor still uses one). Call it where a test used to
 * write `page.on("dialog", d => d.accept())`. Safe to call more than once.
 */
export async function autoConfirm(page: Page) {
  if (!(page as Page & { __autoConfirm?: boolean }).__autoConfirm) {
    (page as Page & { __autoConfirm?: boolean }).__autoConfirm = true;
    page.on("dialog", (d) => void d.accept().catch(() => {}));
    await page.addInitScript(watch);
  }
  // The page that is open now (an init script only reaches the next navigation).
  await page.evaluate(watch).catch(() => {});
}

function watch() {
  const w = window as Window & { __autoConfirm?: boolean };
  if (w.__autoConfirm) return;
  w.__autoConfirm = true;
  const press = () => {
    for (const d of document.querySelectorAll<HTMLDialogElement>("dialog.a-confirm[open]")) {
      if (d.dataset.autoConfirmed) continue;
      d.dataset.autoConfirmed = "1";
      d.querySelector<HTMLButtonElement>("[data-confirm-ok]")?.click();
    }
  };
  const start = () => new MutationObserver(press).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["open"] });
  if (document.documentElement) start();
  else document.addEventListener("DOMContentLoaded", start, { once: true });
}
