import "server-only";
import { env } from "@/env";

/**
 * Where owner alerts go (new application, inquiry, order, payment proof, review, profile).
 * One address, not every ADMIN_EMAILS entry: the owner's addresses forward into one inbox, so
 * sending to each landed every alert twice. Picks the ADMIN_EMAILS address that matches the
 * site's contact email (Settings), else the first one on the list.
 */
export async function ownerAlertRecipients(): Promise<string[]> {
  const admins = env().ADMIN_EMAILS;
  if (admins.length <= 1) return [...admins];
  let contact = "";
  try {
    const { getSiteSettings } = await import("@/modules/settings");
    contact = (await getSiteSettings()).contactEmail?.trim().toLowerCase() ?? "";
  } catch {
    // Settings unreadable: fall back to the first owner address.
  }
  const match = admins.find((a) => a.trim().toLowerCase() === contact);
  return [match ?? admins[0]];
}
