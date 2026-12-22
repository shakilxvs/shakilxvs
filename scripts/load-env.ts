import fs from "node:fs";

/** Load .env.local (then .env) for CLI scripts, like Next does for the app. Values are never printed. */
for (const file of [".env.local", ".env"]) {
  if (fs.existsSync(file)) process.loadEnvFile(file);
}
