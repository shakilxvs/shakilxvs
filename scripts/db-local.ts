import "./load-env";
import fs from "node:fs";
import { createPgliteDb } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";

// Creates/updates the local PGlite database used by `npm run dev` when DATABASE_URL is unset.
// Stop the dev server first: PGlite allows one process per data directory.
const dir = process.env.PGLITE_DIR || ".data/pglite";
fs.mkdirSync(dir, { recursive: true });
const { client } = createPgliteDb(dir);
await migratePglite(client);
await client.close();
console.info(`Local database is migrated (${dir}). Next: npm run admin:grant -- <email>`);
