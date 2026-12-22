import { PGlite } from "@electric-sql/pglite";
import { Pool } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-serverless";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import * as schema from "./schema";

export type Schema = typeof schema;
export type Db = PgDatabase<PgQueryResultHKT, Schema>;

/** Neon serverless driver (WebSocket pool: supports transactions, which Better Auth uses). */
export function createNeonDb(url: string): Db {
  const pool = new Pool({ connectionString: url });
  return drizzleNeon({ client: pool, schema, casing: "snake_case" }) as unknown as Db;
}

/** In-process Postgres for local dev and tests. `dataDir` undefined = in-memory. */
export function createPgliteDb(dataDir?: string): { db: Db; client: PGlite } {
  const client = new PGlite(dataDir);
  return { db: drizzlePglite({ client, schema, casing: "snake_case" }) as unknown as Db, client };
}
