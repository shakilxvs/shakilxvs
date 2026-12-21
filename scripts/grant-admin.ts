import "./load-env";
import readline from "node:readline";
import { env } from "@/env";
import { AdminGrantError, grantAdmin } from "@/lib/auth/admin";
import { createAuth } from "@/lib/auth/config";
import { getDb } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { siteUrl } from "@/lib/site-url";

// Usage: npm run admin:grant -- you@example.com
// The email must be on ADMIN_EMAILS. Asks for a password (hidden) when the user is new,
// or reads ADMIN_PASSWORD. Uses DATABASE_URL if set, otherwise the local PGlite database.

function askHidden(question: string): Promise<string> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  const out = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
  let prompted = false;
  out._writeToOutput = (s: string) => {
    if (!prompted) {
      out.output.write(s);
      prompted = true;
    }
  };
  return new Promise((resolve) => rl.question(question, (answer) => (rl.close(), process.stdout.write("\n"), resolve(answer))));
}

const email = process.argv[2];
if (!email) {
  console.error("Usage: npm run admin:grant -- <email>");
  process.exit(1);
}

const e = env();
const db = getDb();
const auth = createAuth({
  db,
  secret: e.authSecret,
  baseURL: e.BETTER_AUTH_URL ?? siteUrl(),
  adminEmails: e.ADMIN_EMAILS,
  sendEmail,
  production: false,
});

const ctx = await auth.$context;
const exists = await ctx.internalAdapter.findUserByEmail(email.toLowerCase());
let password = process.env.ADMIN_PASSWORD || undefined;
if (!exists && !password && process.stdin.isTTY) password = await askHidden("New admin password (12+ chars): ");

try {
  const result = await grantAdmin({ auth, db, adminEmails: e.ADMIN_EMAILS, email, password });
  console.info(
    `${result.created ? "Created" : "Updated"} admin ${email}. Sign in at /sign-in, then set up two-factor (required for /admin).`,
  );
  process.exit(0);
} catch (err) {
  console.error(err instanceof AdminGrantError ? err.message : err);
  process.exit(1);
}
