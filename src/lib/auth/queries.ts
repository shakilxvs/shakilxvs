import { eq } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { roles, type Role } from "@/lib/db/schema";

export async function getUserRoles(db: Db, userId: string): Promise<Role[]> {
  const rows = await db.select({ role: roles.role }).from(roles).where(eq(roles.userId, userId));
  return rows.map((r) => r.role);
}
