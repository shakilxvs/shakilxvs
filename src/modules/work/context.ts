import "server-only";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { env } from "@/env";
import { requireRole } from "@/lib/auth/guard";
import { evaluateAccess } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { mediaConfig } from "@/modules/media/config";
import type { CloudinaryCfg } from "./attachments";
import { loadViewer, type WorkActor } from "./service";

/**
 * Every Work page, action and route starts here. Signed-in `team` members and the owner may
 * enter. The owner is a full admin (admin role + allow-listed email + TOTP), whichever area they
 * came in through. A member whose Work access was disabled is shown a 404, like any stranger.
 */
export async function workContext(returnTo = "/hub/work"): Promise<WorkActor> {
  const session = await requireRole("team", returnTo);
  const db = getDb();
  const isOwner = evaluateAccess({ required: "admin", user: session.user, session: session.session, roles: session.roles, adminEmails: env().ADMIN_EMAILS }).ok;
  const viewer = await loadViewer(db, session.user, isOwner);
  if (!viewer.isOwner && !viewer.active) notFound();
  const h = await headers();
  return {
    db,
    viewer,
    ip: h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
    userAgent: h.get("user-agent")?.slice(0, 300) ?? null,
  };
}

/** The owner view: same as above, but members get a 404. */
export async function ownerContext(returnTo = "/admin/work"): Promise<WorkActor> {
  await requireRole("admin", returnTo);
  return workContext(returnTo);
}

/** Cloudinary settings for task attachments, or null when signed uploads aren't configured. */
export function attachmentConfig(): CloudinaryCfg | null {
  const m = mediaConfig();
  if (!m.apiKey || !m.apiSecret) return null;
  return { cloud: m.cloud, apiKey: m.apiKey, apiSecret: m.apiSecret, folder: m.folder };
}
