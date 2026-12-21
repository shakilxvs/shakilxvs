import "server-only";
import { headers } from "next/headers";
import { requireRole } from "@/lib/auth/guard";
import { getDb, type Db } from "@/lib/db";

export type AdminContext = { db: Db; actorId: string; email: string; ip: string | null; userAgent: string | null };

/**
 * Every admin page and server action starts here: admin role + allow-listed email + TOTP,
 * checked on the server (requireRole). Anyone else is redirected to sign-in or gets a 404.
 */
export async function requireAdmin(returnTo = "/admin"): Promise<AdminContext> {
  const session = await requireRole("admin", returnTo);
  const h = await headers();
  return {
    db: getDb(),
    actorId: session.user.id,
    email: session.user.email,
    ip: h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
    userAgent: h.get("user-agent")?.slice(0, 300) ?? null,
  };
}
