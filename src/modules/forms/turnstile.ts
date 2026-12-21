import "server-only";

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export type TurnstileResult = { ok: true; skipped?: boolean } | { ok: false; reason: string };

/**
 * Verifies a Cloudflare Turnstile token.
 * - Keys missing in dev or preview: the check is skipped (logged once per call).
 * - Keys missing in production: fails closed, so a forgotten key never opens the form to bots.
 */
export async function verifyTurnstile(token: string | null | undefined, ip?: string | null): Promise<TurnstileResult> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    if (process.env.VERCEL_ENV === "production") return { ok: false, reason: "turnstile-not-configured" };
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
