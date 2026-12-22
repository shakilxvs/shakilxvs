import "server-only";
import { eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { roles } from "@/lib/db/schema";
import { CONTENT_TAGS, readContent } from "@/modules/content/source";

/**
 * Whether any account holds the client role. Until one does, the public "Client login" links
 * (footer, contact page) stay hidden: the portal would be a dead end for every visitor.
 * Cached under the people tag; granting or removing a client role must call
 * `revalidateContent(CONTENT_TAGS.people)`.
 */
export function getClientPortalOpen(): Promise<boolean> {
  return readContent({ tag: CONTENT_TAGS.people, key: ["client-portal-open"], db: dbHasClients, seed: () => false });
}

export async function dbHasClients(db: Db): Promise<boolean> {
  const [row] = await db.select({ id: roles.userId }).from(roles).where(eq(roles.role, "client")).limit(1);
  return Boolean(row);
}
