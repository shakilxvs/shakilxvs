import fs from "node:fs";
import { env } from "@/env";
import { createNeonDb, createPgliteDb, type Db } from "./client";

export type { Db } from "./client";
export * as schema from "./schema";

// One instance per process, shared through globalThis: Next loads route handlers and pages as
// separate module copies, and two PGlite instances on one folder would not see each other's writes.
const holder = globalThis as typeof globalThis & { __shakilxvsDb?: Db };

/**
 * The app database. Deployed: Neon (DATABASE_URL). Local: PGlite on disk (PGLITE_DIR),
 * prepared with `npm run db:local`. Created lazily so builds need no database.
 */
export function getDb(): Db {
  if (holder.__shakilxvsDb) return holder.__shakilxvsDb;
  const e = env();
  if (e.DATABASE_URL) {
    holder.__shakilxvsDb = createNeonDb(e.DATABASE_URL);
  } else if (e.strict) {
    // parseEnv already enforces this; kept as a guard against silent PGlite use when deployed.
    throw new Error("DATABASE_URL is not set");
  } else {
    fs.mkdirSync(e.PGLITE_DIR, { recursive: true });
    holder.__shakilxvsDb = createPgliteDb(e.PGLITE_DIR).db;
  }
  return holder.__shakilxvsDb;
}

/** Test helper: inject a database (e.g. in-memory PGlite). */
export function setDb(db: Db | undefined) {
  holder.__shakilxvsDb = db;
}
