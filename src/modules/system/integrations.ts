import { providerInfo } from "@/modules/assistant/provider";

/**
 * Which integrations are set up, for Admin → System. Pure: pass the raw environment.
 * It reads only whether a variable is set (and a few on/off switches); a value is never copied
 * into the result, so nothing here can leak a key into the page.
 */

export type IntegrationState = "on" | "partial" | "off";

export type IntegrationStatus = {
  id: string;
  name: string;
  state: IntegrationState;
  /** What that means, in words. Never contains a variable's value. */
  detail: string;
};

type RawEnv = Record<string, string | undefined>;

const set = (e: RawEnv, key: string) => Boolean(e[key]?.trim());

export function integrationStatus(e: RawEnv): IntegrationStatus[] {
  const production = e.VERCEL_ENV === "production";
  const deployed = e.VERCEL === "1";
  return [resend(e, deployed), cloudinary(e), assistant(e), portfolioWorker(e, production), botProtection(e, production), cron(e), google(e)];
}

function resend(e: RawEnv, deployed: boolean): IntegrationStatus {
  const key = set(e, "RESEND_API_KEY");
  const webhook = set(e, "RESEND_WEBHOOK_SECRET");
  const base = { id: "resend", name: "Email (Resend)" };
  if (!key) {
    if (!deployed && e.EMAIL_SINK === "1") return { ...base, state: "partial", detail: "No API key. The local sink accepts mail and nothing leaves this machine." };
    return { ...base, state: "off", detail: "RESEND_API_KEY is missing, so no email is sent." };
  }
  if (!webhook) return { ...base, state: "partial", detail: "Sending works. RESEND_WEBHOOK_SECRET is missing, so delivery, bounce and open events aren't recorded." };
  return { ...base, state: "on", detail: "API key and webhook signing secret are set." };
}

function cloudinary(e: RawEnv): IntegrationStatus {
  const key = set(e, "CLOUDINARY_API_KEY");
  const secret = set(e, "CLOUDINARY_API_SECRET");
  const base = { id: "cloudinary", name: "Media (Cloudinary)" };
  if (key && secret) return { ...base, state: "on", detail: "Signed uploads from the media library are on." };
  if (key || secret) return { ...base, state: "partial", detail: "Only one of CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET is set. Editors can paste Cloudinary links but not upload." };
  return { ...base, state: "off", detail: "No API key and secret. Editors can paste Cloudinary links but not upload." };
}

function assistant(e: RawEnv): IntegrationStatus {
  const info = providerInfo(e);
  const base = { id: "assistant", name: "Assistant model" };
  if (info.id === "none") return { ...base, state: "off", detail: info.reason ?? "No model is configured. The assistant answers from site search." };
  if (!info.configured) return { ...base, state: "partial", detail: `${info.label}: ${info.reason ?? "not fully configured"}` };
  return { ...base, state: "on", detail: `${info.label} is configured.` };
}

function portfolioWorker(e: RawEnv, production: boolean): IntegrationStatus {
  const base = { id: "portfolio-worker", name: "Portfolio subdomains (Cloudflare worker)" };
  const on = e.PORTFOLIO_SUBDOMAINS === "on";
  // Same rule as subdomainsLive() in modules/portfolio/urls.ts.
  if (on && production) return { ...base, state: "on", detail: "PORTFOLIO_SUBDOMAINS is on: portfolio subdomains are served through the Cloudflare worker." };
  if (on) return { ...base, state: "partial", detail: "PORTFOLIO_SUBDOMAINS is on, but subdomains only go live on production. Portfolios use shakilxvs.com/u/<name> here." };
  return { ...base, state: "off", detail: "PORTFOLIO_SUBDOMAINS is off. Portfolios use shakilxvs.com/u/<name>." };
}

function botProtection(e: RawEnv, production: boolean): IntegrationStatus {
  const base = { id: "bot-protection", name: "Bot protection" };
  const turnstile = set(e, "TURNSTILE_SECRET_KEY");
  if (turnstile) {
    return set(e, "NEXT_PUBLIC_TURNSTILE_SITE_KEY")
      ? { ...base, state: "on", detail: "Cloudflare Turnstile checks public forms." }
      : { ...base, state: "partial", detail: "TURNSTILE_SECRET_KEY is set without NEXT_PUBLIC_TURNSTILE_SITE_KEY, so forms can't show the check." };
  }
  if (production) return { ...base, state: "on", detail: "Vercel BotID checks public forms and payments (no key needed)." };
  return { ...base, state: "off", detail: "Vercel BotID runs on production only. Forms here aren't bot-checked." };
}

function cron(e: RawEnv): IntegrationStatus {
  const base = { id: "cron", name: "Daily cron" };
  if (set(e, "CRON_SECRET")) return { ...base, state: "on", detail: "CRON_SECRET is set, so the daily job (overdue invoices, then the email queue) can run." };
  return { ...base, state: "off", detail: "CRON_SECRET is missing: the daily job refuses to run, so queued email and overdue reminders wait." };
}

function google(e: RawEnv): IntegrationStatus {
  const base = { id: "google", name: "Google sign-in" };
  const id = set(e, "GOOGLE_CLIENT_ID");
  const secret = set(e, "GOOGLE_CLIENT_SECRET");
  if (id && secret) return { ...base, state: "on", detail: "Team and clients can sign in with Google. Owner accounts still need password and TOTP." };
  if (id || secret) return { ...base, state: "partial", detail: "Only one of GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET is set, so the Google button stays hidden." };
  return { ...base, state: "off", detail: "Not set up. The Google button is hidden." };
}
