import { and, eq, inArray, isNull } from "drizzle-orm";
import { isAllowListedAdmin, normalizeEmail } from "@/lib/auth/roles";
import type { Db } from "@/lib/db/client";
import { invites, people, roles, sessions, users, type PEOPLE_STATUSES } from "@/lib/db/schema";
import { createInvite, freeHandle } from "./invites";

/**
 * Team lifecycle (directive 9.2): the owner invites someone, they verify by opening the emailed
 * link, set a password, fill in their profile, wait as pending, and the owner approves them.
 * After that the owner can suspend, reactivate, archive or revoke. Plain functions over a Db so
 * server actions, the careers "Hire" step and the PGlite tests share one set of rules.
 *
 * Members only ever get the `team` role here. Admin access needs the admin role, the
 * ADMIN_EMAILS allow-list and TOTP (lib/auth/roles), and nothing in this file grants it.
 */

export type MemberStatus = (typeof PEOPLE_STATUSES)[number];
export type LifecycleAction = "reject" | "suspend" | "reactivate" | "archive" | "revoke";

/** Statuses in the order the team list shows them. */
export const STATUS_ORDER: readonly MemberStatus[] = ["invited", "pending", "active", "on_leave", "former", "archived"];

/** Statuses that keep the `team` role (and so the team hub). */
export const ACCESS_STATUSES: readonly MemberStatus[] = ["pending", "active", "on_leave"];

export const STATUS_LABEL: Record<MemberStatus, string> = {
  invited: "Invited",
  pending: "Pending",
  active: "Active",
  on_leave: "On leave",
  former: "Former",
  archived: "Archived",
};

export class LifecycleError extends Error {}

type MemberState = { status: MemberStatus; suspended: boolean; isFounder: boolean };

/**
 * Which owner actions apply to a member right now. The server checks the same rule, so a
 * stale button can't push a member into a state that makes no sense.
 */
export function allowedActions(m: MemberState): LifecycleAction[] {
  if (m.isFounder) return [];
  if (m.suspended) return ["reactivate", "archive", "revoke"];
  switch (m.status) {
    case "invited":
      return ["revoke", "archive"];
    case "pending":
      return ["reject", "suspend", "archive"];
    case "active":
    case "on_leave":
      return ["suspend", "revoke", "archive"];
    case "former":
      return ["reactivate", "archive"];
    case "archived":
      return ["reactivate"];
  }
}

/** Every session of the user ends at once (signed out everywhere). */
async function endSessions(db: Db, userId: string) {
  const ended = await db.delete(sessions).where(eq(sessions.userId, userId)).returning({ id: sessions.id });
  return ended.length;
}

async function dropTeamRole(db: Db, userId: string) {
  await db.delete(roles).where(and(eq(roles.userId, userId), eq(roles.role, "team")));
}

async function revokeOpenInvites(db: Db, personId: string, now: Date) {
  await db
    .update(invites)
    .set({ revokedAt: now })
    .where(and(eq(invites.personId, personId), isNull(invites.acceptedAt), isNull(invites.revokedAt)));
}

/**
 * Applies an owner action. Returns what happened, for the audit log.
 * - reject: a pending member is turned away: archived, hidden, no access.
 * - suspend: keeps the profile and status, ends every session and blocks sign-in (see
 *   the session hook in lib/auth/config.ts), takes the member off the public site until reactivated.
 * - reactivate: lifts a suspension, or brings a former/archived member back as active.
 * - archive: archived and hidden, no access, any open invite revoked. Nothing is deleted.
 * - revoke: an invited person's link stops working (archived); a member loses the team role,
 *   every session ends and they become former.
 */
export async function applyLifecycle(db: Db, opts: { personId: string; action: LifecycleAction; actorId: string | null; now?: Date }) {
  const now = opts.now ?? new Date();
  const [p] = await db.select().from(people).where(eq(people.id, opts.personId)).limit(1);
  if (!p) throw new LifecycleError("This person no longer exists.");
  const state = { status: p.status, suspended: Boolean(p.suspendedAt), isFounder: p.isFounder };
  if (p.isFounder) throw new LifecycleError("The founder's profile can't be changed here.");
  if (!allowedActions(state).includes(opts.action)) {
    throw new LifecycleError(`You can't ${opts.action} a member who is ${p.suspendedAt ? "suspended" : STATUS_LABEL[p.status].toLowerCase()}.`);
  }
  if (p.userId) {
    const owner = await db.select({ r: roles.role }).from(roles).where(and(eq(roles.userId, p.userId), eq(roles.role, "admin"))).limit(1);
    if (owner.length) throw new LifecycleError("This profile belongs to an owner account and can't be changed here.");
  }

  let sessionsEnded = 0;
  const userId = p.userId;
  const set: Partial<typeof people.$inferInsert> = { updatedBy: opts.actorId };

  switch (opts.action) {
    case "reject":
    case "archive":
      set.status = "archived";
      set.visibility = "hidden";
      set.suspendedAt = null;
      await revokeOpenInvites(db, p.id, now);
      if (userId) {
        await dropTeamRole(db, userId);
        sessionsEnded = await endSessions(db, userId);
      }
      break;
    case "suspend":
      set.suspendedAt = now;
      if (userId) sessionsEnded = await endSessions(db, userId);
      break;
    case "reactivate":
      set.suspendedAt = null;
      if (p.status === "former" || p.status === "archived") {
        // Only someone who has an account can come back as active; an archived invite stays archived.
        if (!userId) throw new LifecycleError("This person never joined. Send them a new invite instead.");
        set.status = "active";
        set.leftOn = null;
      }
      if (userId && ACCESS_STATUSES.includes((set.status ?? p.status) as MemberStatus)) {
        await db.insert(roles).values({ userId, role: "team", grantedBy: opts.actorId }).onConflictDoNothing();
      }
      break;
    case "revoke":
      if (p.status === "invited") {
        set.status = "archived";
        set.visibility = "hidden";
        await revokeOpenInvites(db, p.id, now);
      } else {
        set.status = "former";
        set.leftOn = p.leftOn ?? now.toISOString().slice(0, 10);
        set.suspendedAt = null;
        if (userId) {
          await dropTeamRole(db, userId);
          sessionsEnded = await endSessions(db, userId);
        }
      }
      break;
  }

  await db.update(people).set(set).where(eq(people.id, p.id));
  const suspended = set.suspendedAt === undefined ? Boolean(p.suspendedAt) : set.suspendedAt !== null;
  return { from: p.status, to: (set.status ?? p.status) as MemberStatus, suspended, sessionsEnded, userId };
}

export class TeamInviteError extends Error {
  constructor(
    message: string,
    readonly code: "admin-email" | "account-exists" | "already-member",
  ) {
    super(message);
  }
}

export type TeamInviteInput = {
  email: string;
  name: string;
  /** Role title, shown in the email and copied to the profile. */
  role: string;
  invitedBy: string | null;
  /** The careers hire this invite came from, for traceability. */
  applicationId?: string | null;
  /** The ADMIN_EMAILS allow-list: those addresses are owners and are never invited as members. */
  adminEmails: readonly string[];
};

/**
 * Invites someone to the team: an "Invited" profile (hidden) plus a single-use, 72-hour link.
 * Inviting the same address again reuses that profile and revokes the older link. Used by
 * Admin → Team → Invite member and by the careers "Hire" step. Returns the raw token once: the
 * caller builds the /join link and sends the email (see team-invite.ts `deliverTeamInvite`).
 */
export async function inviteTeamMember(db: Db, input: TeamInviteInput, now = new Date()) {
  const email = normalizeEmail(input.email);
  if (isAllowListedAdmin(email, input.adminEmails)) {
    throw new TeamInviteError("This address is an owner account. Owners can't be invited as team members.", "admin-email");
  }
  const [account] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (account) {
    const [member] = await db.select({ id: people.id }).from(people).where(eq(people.userId, account.id)).limit(1);
    if (member) throw new TeamInviteError("This person is already on the team. Reactivate them from their page instead.", "already-member");
    throw new TeamInviteError("An account with this email already exists. Ask them to use a different email, or add the team role to it.", "account-exists");
  }

  const name = input.name.trim().slice(0, 120) || email.split("@")[0];
  const role = input.role.trim().slice(0, 80);

  // An earlier invite to this address that was never accepted: reuse its profile row.
  const earlier = await db
    .select({ personId: invites.personId })
    .from(invites)
    .innerJoin(people, eq(people.id, invites.personId))
    .where(and(eq(invites.email, email), isNull(invites.acceptedAt), inArray(people.status, ["invited", "archived"]), isNull(people.userId)))
    .limit(1);

  let personId = earlier[0]?.personId ?? null;
  if (personId) {
    await db.update(people).set({ status: "invited", visibility: "hidden", name, role, updatedBy: input.invitedBy }).where(eq(people.id, personId));
  } else {
    const [row] = await db
      .insert(people)
      .values({
        handle: await freeHandle(db, name),
        name,
        role,
        status: "invited",
        visibility: "hidden",
        bioIsDraft: false,
        focusIsDraft: false,
        sortOrder: 1000,
        updatedBy: input.invitedBy,
      })
      .returning({ id: people.id });
    personId = row.id;
  }

  const { invite, token } = await createInvite(
    db,
    { email, name, role, applicationId: input.applicationId ?? null, invitedBy: input.invitedBy, personId },
    now,
  );
  return { invite, token, personId };
}
