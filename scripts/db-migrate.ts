import "./load-env";
import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { migrate } from "drizzle-orm/neon-serverless/migrator";
import { MIGRATIONS_DIR } from "@/lib/db/migrate";

// Applies migrations to the Neon database in DATABASE_URL. Owner-run only, never in CI or builds.
// Refuses to run without --confirm so it can't hit a remote database by accident.
if (!process.argv.includes("--confirm")) {
  console.error("Refusing to migrate a remote database without --confirm. See docs/DEPLOYMENT.md.");
  process.exit(1);
}
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}
const pool = new Pool({ connectionString: url });
await migrate(drizzle({ client: pool }), { migrationsFolder: MIGRATIONS_DIR });
await pool.end();
console.info("Migrations applied.");
