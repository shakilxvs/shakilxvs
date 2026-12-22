import "server-only";
import { asc, eq } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { clients } from "@/lib/db/schema";

/** The clients a signed-in portal user belongs to (usually one), oldest name first. */
export function portalClients(db: Db, userId: string) {
  return db
    .select({ id: clients.id, name: clients.name, company: clients.company, email: clients.email })
    .from(clients)
    .where(eq(clients.userId, userId))
    .orderBy(asc(clients.name));
}

/** The portal user's client: the one asked for when it is theirs, else their first. */
export async function portalClient(db: Db, userId: string, wanted?: string | null) {
  const mine = await portalClients(db, userId);
  return mine.find((c) => c.id === wanted) ?? mine[0] ?? null;
}
