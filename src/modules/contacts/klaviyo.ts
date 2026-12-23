import { after } from "next/server";
import { env } from "@/env";
import { sourceLabel, splitName, TYPE_LABEL } from "./rules";
import type { ContactType } from "./types";

/**
 * Contacts → the owner's Klaviyo account, as profiles (no subscription, no consent), so they can
 * email segments from Klaviyo. Uses Klaviyo's client API, which takes only the public site id.
 * Segments there filter on properties["Contact Type"] = "General" | "Applicant" | "Client".
 *
 * Every call is fire-and-forget with a short timeout: a sync never blocks or fails the form,
 * import or admin action that caused it. Failures are logged as {event:"klaviyo.sync_failed"}
 * with the HTTP status or error code only, never an address.
 *
 * On by default in production only, so local runs, e2e and previews never write test addresses
 * to the real account. KLAVIYO_SYNC=on|off overrides.
 *
 * Held contacts (`hold`, the contacts.klaviyo_hold column) stay in Admin only: queueKlaviyoSync
 * and pushKlaviyoProfiles drop them before anything is sent, whatever the caller passed.
 */

export type KlaviyoContact = { email: string; name: string; phone: string; type: ContactType; source: string; hold?: boolean };

/** The contacts Klaviyo may see: held ones (kept in Admin only) are dropped. */
export const syncable = <T extends { hold?: boolean }>(list: readonly T[]): T[] => list.filter((c) => !c.hold);

export const KLAVIYO_URL = "https://a.klaviyo.com/client/profiles/";
export const KLAVIYO_REVISION = "2025-01-15";
export const KLAVIYO_TIMEOUT_MS = 3000;
/** Pace for "Sync all" (the owner's whole list). */
export const KLAVIYO_SYNC_ALL_PER_SECOND = 3;
/** Pace for background syncs after a bulk change or an import part. */
const BACKGROUND_PER_SECOND = 8;

/** A phone in E.164 (+ and 8–15 digits) or undefined: Klaviyo rejects anything else. */
export function e164(phone: string | null | undefined): string | undefined {
  const raw = (phone ?? "").trim();
  if (!raw.startsWith("+")) return undefined;
  const digits = raw.slice(1).replace(/[\s().-]/g, "");
  return /^[1-9]\d{7,14}$/.test(digits) ? `+${digits}` : undefined;
}

/** The JSON:API body for POST /client/profiles/. */
export function klaviyoProfileBody(c: KlaviyoContact) {
  const { first, last } = splitName(c.name);
  const phone = e164(c.phone);
  return {
    data: {
      type: "profile" as const,
      attributes: {
        email: c.email,
        ...(first ? { first_name: first } : {}),
        ...(last ? { last_name: last } : {}),
        ...(phone ? { phone_number: phone } : {}),
        properties: { "Contact Type": TYPE_LABEL[c.type], Source: sourceLabel(c.source) },
      },
    },
  };
}

export type KlaviyoConfig = { enabled: boolean; siteId: string };

export function klaviyoConfig(): KlaviyoConfig {
  try {
    const e = env();
    const enabled = e.KLAVIYO_SYNC === "on" || (e.KLAVIYO_SYNC !== "off" && e.VERCEL_ENV === "production");
    return { enabled, siteId: e.KLAVIYO_SITE_ID };
  } catch {
    return { enabled: false, siteId: "" };
  }
}

function logFailure(extra: Record<string, unknown>) {
  console.error(JSON.stringify({ event: "klaviyo.sync_failed", ...extra, at: new Date().toISOString() }));
}

type PushOpts = { siteId: string; fetchImpl?: typeof fetch; timeoutMs?: number };

/** Creates or updates one profile. Never throws; true when Klaviyo accepted it. A held contact is never sent. */
export async function pushKlaviyoProfile(c: KlaviyoContact, opts: PushOpts): Promise<boolean> {
  if (c.hold) return false;
  try {
    const res = await (opts.fetchImpl ?? fetch)(`${KLAVIYO_URL}?company_id=${encodeURIComponent(opts.siteId)}`, {
      method: "POST",
      headers: { revision: KLAVIYO_REVISION, "content-type": "application/vnd.api+json", accept: "application/vnd.api+json" },
      body: JSON.stringify(klaviyoProfileBody(c)),
      signal: AbortSignal.timeout(opts.timeoutMs ?? KLAVIYO_TIMEOUT_MS),
    });
    if (res.ok) return true;
    logFailure({ status: res.status });
    return false;
  } catch (err) {
    // A string code (ECONNRESET…) or the error's name (TimeoutError): never its message.
    const e = err as { name?: string; code?: unknown; cause?: { code?: unknown } };
    const str = (v: unknown) => (typeof v === "string" ? v : undefined);
    logFailure({ code: str(e?.cause?.code) ?? str(e?.code) ?? str(e?.name) ?? null });
    return false;
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Pushes contacts one at a time, at most `perSecond` a second. Held contacts are skipped. Never throws. */
export async function pushKlaviyoProfiles(
  all: KlaviyoContact[],
  opts: PushOpts & { perSecond?: number; sleep?: (ms: number) => Promise<void> },
): Promise<{ ok: number; failed: number }> {
  const list = syncable(all);
  const gap = 1000 / (opts.perSecond ?? KLAVIYO_SYNC_ALL_PER_SECOND);
  const sleep = opts.sleep ?? wait;
  let ok = 0;
  let failed = 0;
  for (const [i, c] of list.entries()) {
    const started = Date.now();
    if (await pushKlaviyoProfile(c, opts)) ok++;
    else failed++;
    const left = gap - (Date.now() - started);
    if (i < list.length - 1 && left > 0) await sleep(left);
  }
  return { ok, failed };
}

/**
 * Syncs in the background, after the response is sent (next/server `after`), or detached when
 * there is no request (scripts). Returns at once; a no-op when sync is off or every contact is held.
 */
export function queueKlaviyoSync(all: KlaviyoContact[], config: KlaviyoConfig = klaviyoConfig()): void {
  const list = syncable(all);
  if (!config.enabled || !config.siteId || !list.length) return;
  const run = () => pushKlaviyoProfiles(list, { siteId: config.siteId, perSecond: list.length > 1 ? BACKGROUND_PER_SECOND : undefined }).then(() => undefined);
  try {
    after(run);
  } catch {
    void run();
  }
}
