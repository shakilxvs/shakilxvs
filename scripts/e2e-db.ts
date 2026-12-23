import fs from "node:fs";
import path from "node:path";
import { grantAdmin } from "@/lib/auth/admin";
import { createAuth } from "@/lib/auth/config";
import { createPgliteDb } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { inquiries } from "@/lib/db/schema";
import { seedContent } from "@/modules/content/seed";
import { hashRecipient } from "@/modules/email/privacy";
import { subscribers } from "@/modules/email/schema";
import { E2E_ADMIN } from "../tests/e2e/support/admin";

// Fresh local database for Playwright: wipes PGLITE_DIR (must be under .data/e2e), migrates,
// loads the seed content and creates the test admin (without two-factor; the test enrols it).
// Deliberately does not load .env files and refuses DATABASE_URL: it only ever touches PGlite.
if (process.env.DATABASE_URL) {
  console.error("e2e-db: DATABASE_URL is set. This script only prepares a local PGlite folder.");
  process.exit(1);
}
const dir = path.resolve(process.env.PGLITE_DIR ?? ".data/e2e");
if (!dir.startsWith(path.resolve(".data/e2e"))) {
  console.error(`e2e-db: refusing to wipe ${dir}; PGLITE_DIR must be inside .data/e2e`);
  process.exit(1);
}
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir, { recursive: true });
// Cached content reads (unstable_cache) live on disk in .next/cache/fetch-cache under the scope
// "local", so a server started earlier on another database would hand its rows to this fresh one.
fs.rmSync(path.resolve(".next/cache/fetch-cache"), { recursive: true, force: true });

const { db, client } = createPgliteDb(dir);
await migratePglite(client);
await seedContent(db);
const auth = createAuth({
  db,
  secret: process.env.BETTER_AUTH_SECRET ?? "e2e".repeat(12),
  baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:3100",
  adminEmails: [E2E_ADMIN.email],
  sendEmail: async () => {},
  production: false,
});
await grantAdmin({ auth, db, adminEmails: [E2E_ADMIN.email], email: E2E_ADMIN.email, password: E2E_ADMIN.password });
// Two confirmed newsletter subscribers (example.com) and one still pending, for the broadcast flow.
// The e2e server sends through the EMAIL_SINK transport, so nothing leaves the machine.
const secret = process.env.BETTER_AUTH_SECRET ?? "e2e".repeat(12);
const now = new Date();
await db.insert(subscribers).values(
  [
    { email: "reader-one@example.com", name: "Reader One", status: "confirmed" as const },
    { email: "reader-two@example.com", name: "Reader Two", status: "confirmed" as const },
    { email: "not-yet@example.com", name: "Not Yet", status: "pending" as const },
  ].map((s) => ({
    ...s,
    emailHash: hashRecipient(s.email, secret),
    source: "footer" as const,
    consentAt: now,
    confirmedAt: s.status === "confirmed" ? now : null,
  })),
);
if (process.env.E2E_SAMPLE_INQUIRIES === "1") {
  // Made-up sample inbox for screenshots (example.com addresses only).
  await db.insert(inquiries).values([
    { ref: "CO-7K2P9QXA", name: "Nadia Rahman", email: "nadia@example.com", company: "Lumen Clinics", message: "We need a booking site for four clinics, with online payments.", details: { projectType: "new", budget: "$8k–15k", timeline: "2–3 months" } },
    { ref: "CO-3M8R1VTB", name: "Tom Becker", email: "tom@example.com", company: "Northwind Ops", status: "contacted", message: "Our internal dashboard is slow and hard to change. Can you take it over?", details: { projectType: "ops", budget: "$15k+" } },
    { ref: "CO-9D4W6HZC", name: "Aiko Tanaka", email: "aiko@example.com", company: "", status: "proposal", message: "Shopify store redesign before the spring launch.", details: { projectType: "store", timeline: "6 weeks" } },
  ]);
}
await client.close();
console.info(`e2e database ready at ${path.relative(process.cwd(), dir)}`);
process.exit(0);
