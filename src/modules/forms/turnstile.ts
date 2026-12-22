import "server-only";
import { checkBotId } from "botid/server";

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export type TurnstileResult = { ok: true; skipped?: boolean } | { ok: false; reason: string };

/**
 * Verifies a Cloudflare Turnstile token.
 * - Keys missing in dev or preview: the check is skipped (logged once per call).
 * - Keys missing in production: Vercel BotID (basic, free, keyless) decides instead (D-023).
 *   If BotID itself errors, it fails closed, so the form is never left open to bots.
 */
export async function verifyTurnstile(token: string | null | undefined, ip?: string | null): Promise<TurnstileResult> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    if (process.env.VERCEL_ENV === "production") return verifyBotId();
    return { ok: true, skipped: true };
  }
  if (!token) return { ok: false, reason: "missing-token" };
  try {
    const body = new URLSearchParams({ secret, response: token });
    if (ip) body.set("remoteip", ip);
    const res = await fetch(VERIFY_URL, { method: "POST", body, signal: AbortSignal.timeout(5000) });
    const data = (await res.json()) as { success?: boolean };
    return data.success ? { ok: true } : { ok: false, reason: "challenge-failed" };
  } catch {
    return { ok: false, reason: "verify-unavailable" };
  }
}

/** Keyless production check through Vercel BotID. Verified bots are refused too: forms are for people. */
export async function verifyBotId(check: typeof checkBotId = checkBotId): Promise<TurnstileResult> {
  try {
    const verdict = await check();
    return verdict.isBot ? { ok: false, reason: "bot-detected" } : { ok: true };
  } catch {
    return { ok: false, reason: "botid-unavailable" };
  }
}
