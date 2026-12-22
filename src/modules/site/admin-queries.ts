import "server-only";
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { auditLog } from "@/lib/db/schema";

/** The latest audit rows for one entity (shown beside the editors). */
export function recentAudit(db: Db, entity: string, entityId?: string, limit = 8) {
  return db
    .select({ id: auditLog.id, action: auditLog.action, entityId: auditLog.entityId, createdAt: auditLog.createdAt })
    .from(auditLog)
    .where(entityId ? and(eq(auditLog.entity, entity), eq(auditLog.entityId, entityId)) : eq(auditLog.entity, entity))
    .orderBy(desc(auditLog.createdAt))
    .limit(limit);
}

const VERBS: Record<string, string> = {
  "page.draft": "Draft saved",
  "page.publish": "Published",
  "page.discard": "Changes discarded",
  "page.unpublish": "Unpublished",
  "page.restore": "Revision restored",
  "page.create": "Created",
  "page.delete": "Deleted",
  "site.strings": "Texts saved",
  "site.theme": "Theme saved",
};

export function describeCmsAction(action: string): string {
  if (VERBS[action]) return VERBS[action];
  if (action.endsWith(".reset")) return "Reset to default";
  if (action.startsWith("site.")) return "Saved";
  return action;
}
