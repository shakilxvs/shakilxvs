import "server-only";
import { headers } from "next/headers";
import { rateLimit } from "./rate-limit";
import { verifyTurnstile } from "./turnstile";

export const HONEYPOT_FIELD = "website";
export const TURNSTILE_FIELD = "cf-turnstile-response";

/** Per-IP budget for each public form: 5 submissions per 10 minutes. */
const LIMIT = 5;
const WINDOW_MS = 10 * 60 * 1000;

export type GuardResult = { ok: true; bot?: boolean } | { ok: false; message: string };

async function clientIp() {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

/**
 * Abuse checks shared by every public form, in order: honeypot, rate limit, Turnstile.
 * A filled honeypot returns ok with `bot: true` so the caller can fake success silently.
 */
export async function guardSubmission(form: string, formData: FormData): Promise<GuardResult> {
  if (String(formData.get(HONEYPOT_FIELD) ?? "") !== "") return { ok: true, bot: true };

  const ip = await clientIp();
  const rl = rateLimit(`form:${form}:${ip}`, LIMIT, WINDOW_MS);
  if (!rl.ok) {
    const minutes = Math.max(1, Math.ceil(rl.retryAfterSec / 60));
    return { ok: false, message: `Too many attempts. Please try again in ${minutes} minute${minutes === 1 ? "" : "s"}.` };
  }

  const ts = await verifyTurnstile(formData.get(TURNSTILE_FIELD) as string | null, ip);
  if (!ts.ok) return { ok: false, message: "We could not confirm you are human. Please reload the page and try again." };
  return { ok: true };
}
