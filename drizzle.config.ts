import { defineConfig } from "drizzle-kit";

// `generate` needs no database. `migrate` is run through scripts/db-migrate.ts instead,
// which refuses to touch a remote database unless explicitly confirmed.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/lib/db/schema/index.ts",
  out: "./drizzle",
  schemaFilter: ["auth", "public", "work"],
  casing: "snake_case",
  strict: true,
  verbose: true,
});
