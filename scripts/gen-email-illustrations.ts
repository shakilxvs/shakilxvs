/**
 * Renders the email illustrations (emails/illustrations/*.svg, original line art) to PNG at 2x
 * into public/email/illus/, because email clients don't show SVG. Run after changing a drawing:
 *   npx tsx scripts/gen-email-illustrations.ts
 */
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const SRC = join(process.cwd(), "emails/illustrations");
const OUT = join(process.cwd(), "public/email/illus");

async function main() {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 200, height: 140 }, deviceScaleFactor: 2 });
  for (const file of readdirSync(SRC).filter((f) => f.endsWith(".svg"))) {
    const svg = readFileSync(join(SRC, file), "utf8");
    await page.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`);
    await page.locator("svg").screenshot({ path: join(OUT, file.replace(/\.svg$/, ".png")), omitBackground: true });
  }
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
