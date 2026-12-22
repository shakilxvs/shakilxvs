import { readdirSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { clippedText, pageOverflow } from "./support/clip";
import { autoConfirm } from "./support/confirm";

/**
 * Every owner-console and team-hub screen, and a client's portal, at a phone, a tablet and a
 * desktop width: nothing cuts off its own text (the public site's clip check, tests/e2e/clip.spec.ts)
 * and no page scrolls sideways.
 *
 * Static routes come from the app folder, so a new page is crawled without touching this file.
 * A route with an [id] is opened through the first link to one found on the pages already seen.
 */
const WIDTHS = [375, 768, 1280];

function routes(base: string): string[] {
  const out: string[] = [];
  const walk = (dir: string, url: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.isFile() && e.name === "page.tsx") out.push(url || "/");
      if (!e.isDirectory() || e.name.startsWith("_")) continue;
      // Route groups, "(name)", don't appear in the URL.
      walk(path.join(dir, e.name), /^\(.*\)$/.test(e.name) ? url : `${url}/${e.name}`);
    }
  };
  walk(path.join(process.cwd(), "src/app", base), `/${base}`);
  return out.sort();
}

/**
 * Only owner, hub and portal screens render here. A public page that renders while another spec
 * saves its content can be cached with the old content (Next dates a cached render by when it was
 * stored, not when it read), so the crawl never asks for one: link prefetches and the site
 * editor's preview frame are dropped.
 */
async function ownPagesOnly(page: Page, origin: string) {
  await page.route("**/*", (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const render = req.resourceType() === "document" || url.searchParams.has("_rsc") || req.headers()["rsc"] === "1";
    if (url.origin !== origin || !render || /^\/(admin|hub|portal|api|_next)(\/|$)/.test(url.pathname)) return route.continue();
    return route.abort();
  });
}

/** Returns false when a record found through a link was deleted (by a parallel test) before the visit. */
async function check(page: Page, url: string, found: string[], mayBeGone = false): Promise<boolean> {
  // A page's client code can still be navigating when the next goto starts: retry once.
  const res = await page.goto(url, { waitUntil: "load" }).catch(() => page.goto(url, { waitUntil: "load" }));
  if (mayBeGone && res?.status() === 404) return false;
  expect(res?.status(), url).toBeLessThan(400);
  await page.evaluate(() => document.fonts.ready);
  for (const h of await page.evaluate(clippedText)) found.push(`${url}: ${h}`);
  for (const h of await page.evaluate(pageOverflow)) found.push(`${url}: ${h}`);
  return true;
}

/**
 * Long real-world names go through the screens that show them (client record and pickers,
 * invoices, the email log, the portal): a select is as wide as its longest option, and a table
 * cell as wide as its longest word. Returns the single-use portal link.
 */
async function longClient(page: Page): Promise<string> {
  const stamp = Date.now().toString(36);
  await autoConfirm(page);
  await page.goto("/admin/clients/new");
  await page.getByLabel("Name").fill(`Rumana Chowdhury-Rahman ${stamp}`);
  await page.getByLabel("Company").fill(`Rumana Textiles and Garments Manufacturing Limited ${stamp}`);
  await page.getByLabel("Billing email").fill(`screens-${stamp}@example.com`);
  await page.getByRole("button", { name: "Create client" }).click();
  await expect(page).toHaveURL(/\/admin\/clients\/[0-9a-f-]{36}$/);
  const clientUrl = page.url();
  await page.getByRole("link", { name: "New invoice" }).click();
  await page.getByLabel("Title (optional)").fill("Brand identity, design system and marketing website rebuild");
  await page.getByLabel("Line 1 description").fill("Discovery workshops, identity system, design and build of the marketing website");
  await page.getByLabel("Line 1 unit price").fill("12500");
  await page.getByRole("button", { name: "Save and issue" }).click();
  await expect(page).toHaveURL(/\/admin\/invoices\/[0-9a-f-]{36}$/);
  await page.goto(clientUrl);
  const card = page.getByRole("region", { name: "Client portal" });
  await card.getByRole("group", { name: "Projects they see" }).getByRole("checkbox").first().check();
  await card.getByRole("button", { name: "Save projects" }).click();
  await expect(page.getByText("Saved. The client sees these projects in their portal.")).toBeVisible();
  await card.getByRole("button", { name: "Invite to portal" }).click();
  const banner = page.getByText(/Single-use link, valid 72 hours:/);
  await expect(banner).toBeVisible();
  const invite = new URL(/(https?:\/\/\S+\/join\/client\?token=[A-Za-z0-9_-]{43})/.exec((await banner.textContent()) ?? "")?.[1] ?? "");
  return invite.pathname + invite.search;
}

test.describe("owner console and team hub screens", () => {
  test.use({ reducedMotion: "reduce" });

  for (const width of WIDTHS) {
    test(`no clipped text or sideways scroll at ${width}px`, async ({ page, baseURL }) => {
      test.setTimeout(360_000);
      await longClient(page);
      await page.setViewportSize({ width, height: 900 });
      await ownPagesOnly(page, new URL(baseURL!).origin);
      const all = [...routes("admin"), ...routes("hub")];
      const statics = all.filter((r) => !r.includes("["));
      const pending = new Set(all.filter((r) => r.includes("[")));
      // "/admin/jobs/[id]" matches "/admin/jobs/3f2…" but not a static sibling like "/admin/jobs/new".
      const pattern = (r: string) => new RegExp(`^${r.replace(/\[[^\]]+\]/g, "([^/?#]+)")}$`);
      const found: string[] = [];
      const queue = [...statics];
      const seen = new Set<string>();
      // A record URL taken from a link → the [id] route it stands for. Other tests share the
      // database and delete records, so a 404 there puts the route back to find another link.
      const resolved = new Map<string, string>();
      while (queue.length) {
        const url = queue.shift()!;
        if (seen.has(url)) continue;
        seen.add(url);
        if (!(await check(page, url, found, resolved.has(url)))) {
          pending.add(resolved.get(url)!);
          continue;
        }
        const hrefs = await page.$$eval("a[href^='/admin/'], a[href^='/hub/']", (as) => as.map((a) => a.getAttribute("href") ?? ""));
        for (const r of [...pending]) {
          const hit = hrefs.find((h) => pattern(r).test(h) && !statics.includes(h) && !seen.has(h));
          if (hit) {
            pending.delete(r);
            resolved.set(hit, r);
            queue.push(hit);
          }
        }
      }
      // Screens with no record to open yet in this run's data (logged, not a failure).
      if (pending.size) test.info().annotations.push({ type: "not reached", description: [...pending].join(", ") });
      expect(found, `screens with clipped text or sideways scroll at ${width}px`).toEqual([]);
    });
  }
});

test("a client's portal at every width", async ({ page, browser, baseURL }) => {
  test.setTimeout(120_000);
  const invite = await longClient(page);

  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] }, reducedMotion: "reduce" });
  const client = await ctx.newPage();
  await client.goto(invite);
  await client.getByRole("button", { name: "Accept and open the portal" }).click();
  await expect(client).toHaveURL(/\/portal$/);
  await ownPagesOnly(client, new URL(baseURL!).origin);
  const found: string[] = [];
  for (const width of WIDTHS) {
    await client.setViewportSize({ width, height: 900 });
    for (const r of routes("portal")) await check(client, r, found);
  }
  await ctx.close();
  expect(found, "portal screens with clipped text or sideways scroll").toEqual([]);
});
