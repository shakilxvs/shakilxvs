import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";

export const MIGRATIONS_DIR = path.join(process.cwd(), "drizzle");

/** Apply the generated SQL migrations to a PGlite instance (local dev and tests). */
export async function migratePglite(client: PGlite) {
  await migrate(drizzle({ client }), { migrationsFolder: MIGRATIONS_DIR });
}
