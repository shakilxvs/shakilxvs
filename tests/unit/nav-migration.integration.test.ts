import { readFileSync } from "node:fs";
import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { siteSettings } from "@/lib/db/schema";
import { DEFAULT_NAV } from "@/modules/site/globals";

// drizzle/0014_nav_drop_team.sql drops Team from a header menu saved in the CMS. Run it again by hand
// on a saved menu (the migrator ran it once on an empty table) to check what it does to real data.
const SQL = readFileSync(new URL("../../drizzle/0014_nav_drop_team.sql", import.meta.url), "utf8");

let db: Db;
let run: () => Promise<unknown>;

const item = (label: string, href: string) => ({ label, href, children: [] });
const navOf = async () => (await db.select({ nav: siteSettings.nav }).from(siteSettings))[0]?.nav as { items: { href: string }[] } | null;
const save = (nav: Record<string, unknown> | null) =>
  db.insert(siteSettings).values({ id: 1, nav }).onConflictDoUpdate({ target: siteSettings.id, set: { nav } });

beforeAll(async () => {
  const pg = createPgliteDb();
  await migratePglite(pg.client);
  db = pg.db;
  run = () => db.execute(sql.raw(SQL));
});

describe("0014 nav: drop Team", () => {
  it("the built-in menu has no Team", () => {
    expect(DEFAULT_NAV.items.map((i) => i.href)).not.toContain("/team");
  });

  it("removes Team from a saved menu and keeps the rest in order", async () => {
    await save({
      items: [item("Services", "/services"), item("Work", "/work"), item("Team", "/team/"), item("Insights", "/insights")],
      cta: { label: "Start a project", href: "/contact" },
    });
    await run();
    const nav = await navOf();
    expect(nav?.items.map((i) => i.href)).toEqual(["/services", "/work", "/insights"]);
    expect(nav).toMatchObject({ cta: { label: "Start a project" } });
  });

  it("leaves a default (null) menu and a menu without Team alone", async () => {
    await save(null);
    await run();
    expect(await navOf()).toBeNull();
    const own = { items: [item("Work", "/work")], cta: { label: "Go", href: "/contact" } };
    await save(own);
    await run();
    expect(await navOf()).toEqual(own);
  });
});
