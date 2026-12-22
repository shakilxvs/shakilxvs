import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/lib/db";
import { settings } from "@/lib/db/schema";
import { DEFAULT_OWNER_ZONE } from "./constants";
import { isValidZone } from "./dates";

/** Owner notification preferences, in `public.settings` (XVSTask `workspace_settings.owner_notification_preferences`). */
export const OWNER_PREFS_KEY = "work.owner_notifications";

export const ownerPrefsSchema = z.object({
  activityEmail: z.string().trim().toLowerCase().max(254).default(""),
  activityEmailEnabled: z.boolean().default(true),
  deadlineRemindersEnabled: z.boolean().default(true),
  timezone: z.string().default(DEFAULT_OWNER_ZONE),
});
export type OwnerPrefs = z.infer<typeof ownerPrefsSchema>;

export const DEFAULT_PREFS: OwnerPrefs = ownerPrefsSchema.parse({});

export function cleanPrefs(value: unknown): OwnerPrefs {
  const p = ownerPrefsSchema.safeParse(value ?? {});
  const prefs = p.success ? p.data : DEFAULT_PREFS;
  return { ...prefs, timezone: isValidZone(prefs.timezone) ? prefs.timezone : DEFAULT_OWNER_ZONE };
}

export async function getOwnerPrefs(db: Db): Promise<OwnerPrefs> {
  const [row] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, OWNER_PREFS_KEY)).limit(1);
  return cleanPrefs(row?.value);
}

export async function saveOwnerPrefs(db: Db, prefs: OwnerPrefs, updatedBy: string | null): Promise<void> {
  const value = cleanPrefs(prefs);
  await db
    .insert(settings)
    .values({ key: OWNER_PREFS_KEY, value, updatedBy })
    .onConflictDoUpdate({ target: settings.key, set: { value, updatedBy, updatedAt: new Date() } });
}

/** IANA zones for the searchable picker. */
export function timeZones(): string[] {
  try {
    return (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf("timeZone");
  } catch {
    return [DEFAULT_OWNER_ZONE, "Asia/Dhaka", "UTC", "Europe/London"];
  }
}
