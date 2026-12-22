import type { MemberPermission } from "./schema";

/**
 * Who may do what in the Work module. Pure, so every rule is unit-tested; the service layer
 * calls these after loading the row's real `business_id` from the database (never trusting
 * an id sent by the browser).
 *
 * - The owner (admin with TOTP) sees and does everything.
 * - A member needs an active `work.members` row. They see businesses they are assigned to
 *   (`read` or `write`) and businesses they created (private to them and the owner).
 * - Archived businesses are read-only for everyone, and hidden from members.
 */

export type Viewer = {
  userId: string;
  name: string;
  email: string;
  isOwner: boolean;
  /** False for a disabled member (and for a team user who was never added to Work). */
  active: boolean;
  /** businessId -> permission (member assignments). */
  permissions: ReadonlyMap<string, MemberPermission>;
};

export type BusinessRef = { id: string; createdBy: string | null; archivedAt: Date | string | null };

const isArchived = (b: BusinessRef) => b.archivedAt !== null && b.archivedAt !== undefined;

export function canSeeBusiness(v: Viewer, b: BusinessRef): boolean {
  if (v.isOwner) return true;
  if (!v.active || isArchived(b)) return false;
  return v.permissions.has(b.id) || b.createdBy === v.userId;
}

/** Write = add/edit tasks, categories, comments and attachments inside the business. */
export function canWriteBusiness(v: Viewer, b: BusinessRef): boolean {
  if (isArchived(b)) return false;
  if (v.isOwner) return true;
  if (!v.active) return false;
  return v.permissions.get(b.id) === "write" || b.createdBy === v.userId;
}

/** Rename, website, notification list: the creator or the owner. */
export function canEditBusiness(v: Viewer, b: BusinessRef): boolean {
  if (isArchived(b)) return v.isOwner;
  return v.isOwner || (v.active && b.createdBy !== null && b.createdBy === v.userId);
}

/** As in XVSTask: a member with at least one write assignment may create a business. */
export function canCreateBusiness(v: Viewer): boolean {
  if (v.isOwner) return true;
  return v.active && [...v.permissions.values()].includes("write");
}

/** Owner-only areas: reorder, archive/delete businesses, team access, activity, settings. */
export function canManageWorkspace(v: Viewer): boolean {
  return v.isOwner;
}

/** A comment can be removed by its author or the owner. */
export function canRemoveComment(v: Viewer, authorId: string | null): boolean {
  return v.isOwner || (v.active && authorId !== null && authorId === v.userId);
}

export function permissionFor(v: Viewer, b: BusinessRef): "owner" | "write" | "read" | null {
  if (!canSeeBusiness(v, b)) return null;
  if (v.isOwner) return "owner";
  return canWriteBusiness(v, b) ? "write" : "read";
}
