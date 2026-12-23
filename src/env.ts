import { z } from "zod";
import { normalizeDbUrl } from "@/lib/db/url";

/**
 * Server environment, validated with Zod on first use (never at import, so `next build`
 * works with no secrets). Values are never printed: errors name the variable only.
 *
 * Strict mode (a deployed Vercel runtime) requires the database, auth secret and admin
 * allow-list. Locally they fall back to PGlite and a dev-only secret.
 */

const csvEmails = z
  .string()
  .default("")
  .transform((s) =>
    s
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  )
  .pipe(z.array(z.email({ error: "ADMIN_EMAILS must be a comma-separated list of emails" })));

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  VERCEL: z.string().optional(),
  VERCEL_ENV: z.enum(["development", "preview", "production"]).optional(),
  NEXT_PHASE: z.string().optional(),
  DATABASE_URL: z
    .string()
    .regex(/^postgres(ql)?:\/\//, { error: "DATABASE_URL must be a postgres:// connection string" })
    .optional(),
  BETTER_AUTH_SECRET: z.string().min(32, { error: "BETTER_AUTH_SECRET must be at least 32 characters" }).optional(),
  BETTER_AUTH_URL: z.url().optional(),
  ADMIN_EMAILS: csvEmails,
  RESEND_API_KEY: z.string().min(1).optional(),
  RESEND_WEBHOOK_SECRET: z
    .string()
    .regex(/^whsec_[A-Za-z0-9+/=]+$/, { error: "RESEND_WEBHOOK_SECRET must be the whsec_... signing secret from Resend" })
    .optional(),
  EMAIL_FROM: z.string().min(3).default("shakilxvs <hey@shakilxvs.com>"),
  /** Bearer secret Vercel Cron sends to /api/cron/* (16+ random characters). */
  CRON_SECRET: z.string().min(16, { error: "CRON_SECRET must be at least 16 characters" }).optional(),
  /** Preview only: print email action links (e.g. the first-password link) to the function logs when Resend is unset. */
  EMAIL_PREVIEW_LINKS: z.enum(["0", "1"]).optional(),
  /**
   * Local and e2e only: "1" accepts every email in-process (fake ids, nothing leaves the
   * machine) so queues and broadcasts can be tested end to end. Ignored on Vercel.
   */
  EMAIL_SINK: z.enum(["0", "1"]).optional(),
  PGLITE_DIR: z.string().default(".data/pglite"),
  /** CMS content source: unset = DB when DATABASE_URL is set; "db" forces it (local PGlite); "seed" forces the seed files. */
  CONTENT_SOURCE: z.enum(["db", "seed"]).optional(),
  /** Cloudinary signed uploads (admin media). Without the key and secret, editors accept pasted Cloudinary URLs. */
  CLOUDINARY_CLOUD_NAME: z.string().regex(/^[a-z0-9_-]+$/i).default("shakilxvs"),
  CLOUDINARY_API_KEY: z.string().min(1).optional(),
  CLOUDINARY_API_SECRET: z.string().min(1).optional(),
  CLOUDINARY_UPLOAD_FOLDER: z.string().regex(/^[a-z0-9_\-/]+$/i).default("site"),
  /** Klaviyo public site id (company_id) for the client profiles API: public, not a secret. */
  KLAVIYO_SITE_ID: z.string().regex(/^[A-Za-z0-9]{4,12}$/, { error: "KLAVIYO_SITE_ID must be the 6-character public site id" }).default("UqbF6Z"),
  /** Contacts → Klaviyo profile sync. Unset: on in production only. "on" / "off" override. */
  KLAVIYO_SYNC: z.enum(["on", "off"]).optional(),
  /** Google sign-in (optional; both or neither). Without them the Google button is hidden. */
  GOOGLE_CLIENT_ID: z.string().min(1).optional(),
  GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
  /**
   * Site assistant model (src/modules/assistant/provider.ts). Unset: Cloudflare Workers AI when
   * its two variables are set, else none (site search only). Every option runs on a free tier.
   * Kept loose on purpose: a bad value only switches the assistant to site search (shown in
   * /admin/assistant), it never stops the site from booting.
   */
  ASSISTANT_PROVIDER: z.string().min(1).optional(),
  ASSISTANT_MODEL: z.string().min(1).optional(),
  CLOUDFLARE_AI_ACCOUNT_ID: z.string().min(1).optional(),
  CLOUDFLARE_AI_API_TOKEN: z.string().min(1).optional(),
  AI_GATEWAY_API_KEY: z.string().min(1).optional(),
  ASSISTANT_BASE_URL: z.string().min(1).optional(),
  ASSISTANT_API_KEY: z.string().min(1).optional(),
});

export type Env = z.infer<typeof schema> & { strict: boolean; authSecret: string };

const DEV_SECRET = "dev-only-insecure-secret-do-not-use-in-production";

export class EnvError extends Error {
  constructor(public readonly problems: string[]) {
    super(`Invalid environment variables:\n${problems.map((p) => `  - ${p}`).join("\n")}\nSee .env.example and docs/DEPLOYMENT.md.`);
    this.name = "EnvError";
  }
}

/** Pure parser (used by tests). Pass a plain object of env strings. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  // Treat empty strings as unset so blank Vercel/CI vars don't fail format checks.
  const cleaned = Object.fromEntries(
    Object.entries({ ...source, DATABASE_URL: normalizeDbUrl(source.DATABASE_URL) }).filter(([, v]) => v !== undefined && v !== ""),
  );
  const result = schema.safeParse(cleaned);
  if (!result.success) {
    throw new EnvError(result.error.issues.map((i) => `${i.path.join(".") || "env"}: ${i.message}`));
  }
  const env = result.data;
  const building = env.NEXT_PHASE === "phase-production-build";
  const strict = env.NODE_ENV === "production" && env.VERCEL === "1" && !building;

  if (strict) {
    const problems: string[] = [];
    if (!env.DATABASE_URL) problems.push("DATABASE_URL: required when deployed (Neon pooled connection string)");
    if (!env.BETTER_AUTH_SECRET) problems.push("BETTER_AUTH_SECRET: required when deployed (32+ random characters)");
    if (env.ADMIN_EMAILS.length === 0) problems.push("ADMIN_EMAILS: required when deployed (comma-separated allow-list)");
    if (env.VERCEL_ENV === "production" && !env.RESEND_API_KEY) problems.push("RESEND_API_KEY: required in production");
    if (problems.length) throw new EnvError(problems);
  }

  return { ...env, strict, authSecret: env.BETTER_AUTH_SECRET ?? DEV_SECRET };
}

let cached: Env | undefined;

/** Validated server env, parsed once per process. */
export function env(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}

/** Test helper: forget the cached env. */
export function resetEnvCache() {
  cached = undefined;
}
