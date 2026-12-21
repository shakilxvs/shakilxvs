import "./load-env";
import { seedContent } from "@/modules/content/seed";

// Loads today's seed content into the CMS tables. Idempotent: existing rows are kept.
//   npm run db:seed                 local PGlite (.data/pglite), or DATABASE_URL if set
//   npm run db:seed -- --force      overwrite seeded rows with the seed values
// A remote DATABASE_URL needs --confirm, like db:migrate. Never run from CI.
const force = process.argv.includes("--force");
const remote = Boolean(process.env.DATABASE_URL);
if (remote && !process.argv.includes("--confirm")) {
  console.error("DATABASE_URL is set: refusing to seed a remote database without --confirm. See docs/DEPLOYMENT.md.");
  process.exit(1);
}

let close: (() => Promise<void>) | undefined;
let db;
if (remote) {
  const { getDb } = await import("@/lib/db");
  db = getDb();
} else {
  const fs = await import("node:fs");
  const { createPgliteDb } = await import("@/lib/db/client");
  const dir = process.env.PGLITE_DIR || ".data/pglite";
  fs.mkdirSync(dir, { recursive: true });
  const local = createPgliteDb(dir);
  db = local.db;
  close = () => local.client.close();
}

const report = await seedContent(db, { force });
for (const [table, r] of Object.entries(report)) console.info(`${table.padEnd(14)} ${r.inserted} new of ${r.total}`);
await close?.();
process.exit(0);
