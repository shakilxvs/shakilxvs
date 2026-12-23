import "server-only";
import { headers } from "next/headers";
import { getDb } from "@/lib/db";
import { contentFromDb } from "@/modules/content/source";
import { getStrings } from "@/modules/site/site-queries";
import { t } from "@/modules/site/strings";
import { rateLimit, rateLimitDb, type RateLimitResult } from "./rate-limit";
import { verifyTurnstile } from "./turnstile";

export const HONEYPOT_FIELD = "website";
export const TURNSTILE_FIELD = "cf-turnstile-response";

/** Per-IP budget for each public form: 5 submissions per 10 minutes. */
const LIMIT = 5;
const WINDOW_MS = 10 * 60 * 1000;

export type GuardResult = { ok: true; bot?: boolean } | { ok: false; message: string };

export async function clientIp() {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

/**
 * The shared Postgres limiter when the database is the source, else (or on any database error)
 * the in-memory one, so a database hiccup never blocks a form.
 */
export async function limit(key: string, max = LIMIT, windowMs = WINDOW_MS): Promise<RateLimitResult> {
  if (contentFromDb()) {
    try {
      return await rateLimitDb(getDb(), key, max, windowMs);
    } catch (err) {
      // No error message: driver errors echo the query params, which include the IP.
      const code = (err as { code?: string; cause?: { code?: string } })?.cause?.code ?? (err as { code?: string })?.code;
      console.error(
        JSON.stringify({
          event: "rate_limit.db_failed",
          code: code ?? null,
          at: new Date().toISOString(),
        }),
      );
    }
  }
  return rateLimit(key, max, windowMs);
}

/**
 * Abuse checks shared by every public form, in order: honeypot, rate limit, Turnstile
 * (unless `turnstile: false`).
 * A filled honeypot returns ok with `bot: true` so the caller can fake success silently.
 */
export async function guardSubmission(
  form: string,
  formData: FormData,
  opts: { turnstile?: boolean } = {},
): Promise<GuardResult> {
  if (String(formData.get(HONEYPOT_FIELD) ?? "") !== "") return { ok: true, bot: true };

  const ip = await clientIp();
  const rl = await limit(`form:${form}:${ip}`);
  if (!rl.ok) {
    const minutes = Math.max(1, Math.ceil(rl.retryAfterSec / 60));
    const s = await guardCopy();
    const span = t(s, minutes === 1 ? "form.common.minutes_one" : "form.common.minutes_many", { n: minutes });
    return { ok: false, message: t(s, "form.common.err.rate_limit", { minutes: span }) };
  }

  // One-field forms on every page (newsletter) skip Turnstile: double opt-in and the limit cover them.
  if (opts.turnstile === false) return { ok: true };
  // The human check never turns a person away: a failed or unavailable verdict (an extension that
  // blocks the challenge script, a page opened before a deploy) is logged and the form goes
  // through. The honeypot and the rate limit above still stop bulk abuse.
  const ts = await verifyTurnstile(formData.get(TURNSTILE_FIELD) as string | null, ip);
  if (!ts.ok) humanCheckMissed(form, ts.reason);
  return { ok: true };
}

/** A failed human check, logged without the visitor's details (form and reason only). */
export function humanCheckMissed(form: string, reason: string) {
  console.warn(JSON.stringify({ event: "form.human_check_missed", form, reason, at: new Date().toISOString() }));
}

/** Admin → Texts (Forms). Read only when a check fails; the defaults stand in if it can't be read. */
async function guardCopy(): Promise<Partial<Record<string, string>>> {
  try {
    return await getStrings();
  } catch {
    return {};
  }
}
