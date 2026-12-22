"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { people, roles } from "@/lib/db/schema";
import { slugify } from "@/lib/markdown";
import { CONTENT_TAGS } from "@/modules/content/source";
import { requireAdmin } from "@/modules/admin/context";
import { formObject } from "@/modules/admin/form-data";
import { revalidateContent } from "@/modules/admin/revalidate";
import { fail, isUniqueViolation, ok, zodFail, type ActionState } from "@/modules/admin/state";
import { auditAdmin, changes, isTaken, moveRow, nextSortOrder } from "@/modules/admin/write";
import { personSchema } from "./admin-schema";
import { revokeTeamAccess } from "./invites";
import { ACCESS_STATUSES, STATUS_LABEL, type MemberStatus } from "./lifecycle";

/** Same rule as the public reads (dbListPeople). */
const isVisible = (r: { status: string; visibility: string; alumni: boolean; suspendedAt?: Date | null }) =>
  (r.visibility === "public" || r.visibility === "unlisted") &&
  !r.suspendedAt &&
  (r.status === "active" || r.status === "on_leave" || (r.status === "former" && r.alumni));

/** Create or update a team member. Audited; revalidated when the person is or was on the site. */
export async function savePerson(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/people");
  const parsed = personSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const { id, ...v } = parsed.data;

  if (v.joinedOn && v.leftOn && v.leftOn < v.joinedOn) {
    return fail("Some fields need a look.", { leftOn: "The leaving date is before the joining date." });
  }

  const before = id ? (await ctx.db.select().from(people).where(eq(people.id, id)).limit(1))[0] : undefined;
  if (id && !before) return fail("This person no longer exists.");
  // Invited and pending come only from the invite flow: the form can keep them but not set them.
  if ((v.status === "invited" || v.status === "pending") && before?.status !== v.status) {
    return fail("Some fields need a look.", { status: `${STATUS_LABEL[v.status]} is set by the invite flow. Use Invite member instead.` });
  }
  if (before?.status === "invited" && v.status !== "invited") {
    return fail("Some fields need a look.", { status: "This person hasn't joined yet. Use Revoke invite or Archive below." });
  }

  const handle = v.handle || slugify(v.name);
  if (!handle) return fail("Some fields need a look.", { handle: "Add a handle." });
  if (await isTaken(ctx.db, people, people.handle, people.id, handle, id)) {
    return fail("Some fields need a look.", { handle: `“${handle}” is already used by another person.` });
  }

  // Moving someone to "former" records the day they left, unless a date is already set.
  const leftOn = v.status === "former" && !v.leftOn ? new Date().toISOString().slice(0, 10) : v.leftOn;
  const values = { ...v, handle, leftOn, updatedBy: ctx.actorId };

  try {
    let rowId = id;
    if (before && id) {
      await ctx.db.update(people).set(values).where(eq(people.id, id));
    } else {
      const sortOrder = await nextSortOrder(ctx.db, people, people.sortOrder);
      const [row] = await ctx.db.insert(people).values({ ...values, sortOrder }).returning({ id: people.id });
      rowId = row.id;
    }
    await auditAdmin(ctx, before ? "person.update" : "person.create", "person", rowId!, changes(before ?? null, values));
    // Access follows the status: a member who becomes former or archived loses the team role and
    // is signed out everywhere; one who comes back to active or on leave gets the role again.
    const hadAccess = before ? ACCESS_STATUSES.includes(before.status as MemberStatus) : false;
    const hasAccess = ACCESS_STATUSES.includes(v.status as MemberStatus);
    if (before?.userId && hadAccess && !hasAccess) {
      const { sessionsEnded } = await revokeTeamAccess(ctx.db, before.userId);
      await auditAdmin(ctx, "person.offboard", "person", rowId!, { userId: before.userId, sessionsEnded, to: v.status });
    } else if (before?.userId && !hadAccess && hasAccess) {
      await ctx.db.insert(roles).values({ userId: before.userId, role: "team", grantedBy: ctx.actorId }).onConflictDoNothing();
      await auditAdmin(ctx, "person.reinstate", "person", rowId!, { userId: before.userId, to: v.status });
    }
    const live = isVisible({ ...values, suspendedAt: before?.suspendedAt }) || (before ? isVisible(before) : false);
    if (live) revalidateContent(CONTENT_TAGS.people);
    const message = live ? "Saved. The public pages refresh on their next visit." : "Saved.";
    return ok(message, before ? { id: rowId } : { id: rowId, redirectTo: `/admin/people/${rowId}` });
  } catch (err) {
    if (isUniqueViolation(err)) return fail("Some fields need a look.", { handle: `“${handle}” is already used.` });
    throw err;
  }
}

/** Move a person up or down in the public order. */
export async function movePerson(id: string, dir: "up" | "down"): Promise<void> {
  const ctx = await requireAdmin("/admin/people");
  const parsed = z.object({ id: z.uuid(), dir: z.enum(["up", "down"]) }).safeParse({ id, dir });
  if (!parsed.success) return;
  if (await moveRow(ctx.db, people, { id: people.id, order: people.sortOrder }, parsed.data.id, parsed.data.dir)) {
    await auditAdmin(ctx, "person.reorder", "person", parsed.data.id, { dir: parsed.data.dir });
    revalidateContent(CONTENT_TAGS.people);
  }
}
