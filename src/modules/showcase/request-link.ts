import "server-only";
import { timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { siteSettings } from "@/lib/db/schema";
import { LINK_TOKEN_RE } from "./testimonial-fields";

/** Whether `token` is the request link's current secret (constant-time; off = never). */
export async function requestLinkMatches(token: string): Promise<boolean> {
  if (!LINK_TOKEN_RE.test(token)) return false;
  const [s] = await getDb().select({ token: siteSettings.testimonialLink }).from(siteSettings).where(eq(siteSettings.id, 1)).limit(1);
  const want = s?.token ?? "";
  if (!LINK_TOKEN_RE.test(want)) return false;
  return timingSafeEqual(Buffer.from(token), Buffer.from(want));
}
