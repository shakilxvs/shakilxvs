import { and, eq, gt, isNull, like, or } from "drizzle-orm";
import type { Auth } from "@/lib/auth/config";
import { normalizeEmail } from "@/lib/auth/roles";
import type { Db } from "@/lib/db/client";
import { applicationEvents, invites, people, roles, sessions, users } from "@/lib/db/schema";
import { slugify } from "@/lib/markdown";
import { audit } from "@/modules/audit";
import { hashInviteToken, INVITE_TTL_MS, inviteState, looksLikeToken, newInviteToken } from "./invite-token";

/**
 * Team invites and onboarding (Phase 6). Plain functions over a Db (and the Better Auth instance
 * when an account is made), so they run the same in server actions and in PGlite tests.
 */

export type NewInvite = {
  email: string;
  name: string;
  role: string;
  applicationId: string | null;
  invitedBy: string | null;
  /** The "Invited" profile made for this invite (lifecycle.ts inviteTeamMember). */
  personId?: string | null;
};

/** Creates an invite, revoking any still-open invite for the same hire or email. Returns the raw token once. */
export async function createInvite(db: Db, v: NewInvite, now = new Date()) {
  const email = normalizeEmail(v.email);
  const { token, hash } = newInviteToken();
  return db.transaction(async (tx) => {
    const open = and(isNull(invites.acceptedAt), isNull(invites.revokedAt));
    await tx
      .update(invites)
      .set({ revokedAt: now })
      .where(and(open, v.applicationId ? or(eq(invites.applicationId, v.applicationId), eq(invites.email, email)) : eq(invites.email, email)));
    const [row] = await tx
      .insert(invites)
      .values({
        tokenHash: hash,
        email,
        name: v.name.trim(),
        role: v.role.trim(),
        applicationId: v.applicationId,
        invitedBy: v.invitedBy,
        personId: v.personId ?? null,
        expiresAt: new Date(now.getTime() + INVITE_TTL_MS),
      })
      .returning();
    if (v.applicationId) {
      await tx.insert(applicationEvents).values({ applicationId: v.applicationId, actorId: v.invitedBy, type: "invite", data: { inviteId: row.id } });
    }
    return { invite: row, token };
  });
}

export async function revokeInvite(db: Db, inviteId: string, actorId: string | null, now = new Date()) {
  const [row] = await db
    .update(invites)
    .set({ revokedAt: now })
    .where(and(eq(invites.id, inviteId), isNull(invites.acceptedAt), isNull(invites.revokedAt)))
    .returning();
  if (row?.applicationId) {
    await db.insert(applicationEvents).values({ applicationId: row.applicationId, actorId, type: "invite_revoked", data: { inviteId: row.id } });
  }
  // The "Invited" profile behind a revoked invite is archived (kept, never deleted).
  if (row?.personId) {
    await db
      .update(people)
      .set({ status: "archived", visibility: "hidden", updatedBy: actorId })
      .where(and(eq(people.id, row.personId), eq(people.status, "invited"), isNull(people.userId)));
  }
  return row ?? null;
}

/** The invite behind a token, with where it stands. Never claims it. */
export async function findInvite(db: Db, token: unknown, now = new Date()) {
  if (!looksLikeToken(token)) return null;
  const [row] = await db.select().from(invites).where(eq(invites.tokenHash, hashInviteToken(token))).limit(1);
  return row ? { invite: row, state: inviteState(row, now) } : null;
}

/**
 * Marks the invite used, in one statement that also checks it is still open, so the same link
 * can't be accepted twice even by two requests at once. Returns null when it wasn't open.
 */
export async function claimInvite(db: Db, token: string, now = new Date()) {
  if (!looksLikeToken(token)) return null;
  const [row] = await db
    .update(invites)
    .set({ acceptedAt: now })
    .where(and(eq(invites.tokenHash, hashInviteToken(token)), isNull(invites.acceptedAt), isNull(invites.revokedAt), gt(invites.expiresAt, now)))
    .returning();
  return row ?? null;
}

/** A free /team/<handle> based on `base` (name-2, name-3...). */
export async function freeHandle(db: Db, base: string) {
  const root = slugify(base).slice(0, 40) || "member";
  const taken = new Set((await db.select({ h: people.handle }).from(people).where(like(people.handle, `${root}%`))).map((r) => r.h));
  if (!taken.has(root)) return root;
  for (let i = 2; ; i++) if (!taken.has(`${root}-${i}`)) return `${root}-${i}`;
}

export class InviteError extends Error {
  constructor(
    message: string,
    readonly code: "invalid" | "account-exists" | "password",
  ) {
    super(message);
  }
}

/**
 * Accepts an invite: claims it, creates the sign-in account (email + password), grants the
 * `team` role and creates a pending profile the owner approves before anything is public.
 */
export async function acceptInvite(opts: { auth: Auth; db: Db; token: string; name: string; password: string; now?: Date }) {
  const now = opts.now ?? new Date();
  if (opts.password.length < 12 || opts.password.length > 128) throw new InviteError("Use a password of 12 to 128 characters.", "password");
  const found = await findInvite(opts.db, opts.token, now);
  if (!found || found.state !== "open") throw new InviteError("This invite link is no longer valid.", "invalid");

  const ctx = await opts.auth.$context;
  const existing = await ctx.internalAdapter.findUserByEmail(found.invite.email);
  if (existing) throw new InviteError("An account with this email already exists. Ask the owner to add the team role to it.", "account-exists");

  const invite = await claimInvite(opts.db, opts.token, now);
  if (!invite) throw new InviteError("This invite link is no longer valid.", "invalid");

  const name = opts.name.trim().slice(0, 120) || invite.name || invite.email.split("@")[0];
  // The account, role and profile are written in steps (Better Auth's adapter has its own
  // connection). If any step fails, undo what was written and reopen the invite, so the link
  // isn't spent on a half-made account.
  let userId: string | null = null;
  let personId: string | null = null;
  // The "Invited" profile made with the invite, if any: it becomes this member's profile.
  const [invited] = invite.personId
    ? await opts.db
        .select()
        .from(people)
        .where(and(eq(people.id, invite.personId), eq(people.status, "invited"), isNull(people.userId)))
        .limit(1)
    : [];
  try {
    const user = await ctx.internalAdapter.createUser({ email: invite.email, name, emailVerified: true }, { method: "invite" });
    userId = user.id;
    await ctx.internalAdapter.linkAccount({ userId: user.id, providerId: "credential", accountId: user.id, password: await ctx.password.hash(opts.password) });
    await opts.db.insert(roles).values({ userId: user.id, role: "team", grantedBy: invite.invitedBy }).onConflictDoNothing();

    const joined = {
      userId: user.id,
      name,
      role: invite.role,
      status: "pending" as const,
      visibility: "hidden" as const,
      joinedOn: now.toISOString().slice(0, 10),
    };
    if (invited) {
      const [row] = await opts.db
        .update(people)
        .set({ ...joined, handle: invited.name === name ? invited.handle : await freeHandle(opts.db, name) })
        .where(and(eq(people.id, invited.id), eq(people.status, "invited"), isNull(people.userId)))
        .returning({ id: people.id });
      if (!row) throw new InviteError("This invite link is no longer valid.", "invalid");
      personId = row.id;
    } else {
      const [person] = await opts.db
        .insert(people)
        .values({ ...joined, handle: await freeHandle(opts.db, name), bioIsDraft: false, focusIsDraft: false, sortOrder: 1000 })
        .returning();
      personId = person.id;
    }

    await opts.db.update(invites).set({ userId: user.id, personId }).where(eq(invites.id, invite.id));
    if (invite.applicationId) {
      await opts.db.insert(applicationEvents).values({ applicationId: invite.applicationId, actorId: user.id, type: "invite_accepted", data: { personId } });
    }
    await audit(opts.db, { actorId: user.id, action: "invite.accept", entity: "invite", entityId: invite.id, diff: { personId, role: "team" } });
    return { userId: user.id, personId: personId!, email: invite.email };
  } catch (err) {
    if (invited) {
      // Put the invited profile back as it was, so the link can be used again.
      await opts.db
        .update(people)
        .set({ userId: null, status: "invited", visibility: "hidden", name: invited.name, handle: invited.handle, role: invited.role, joinedOn: invited.joinedOn })
        .where(eq(people.id, invited.id))
        .catch(() => undefined);
    } else if (personId) await opts.db.delete(people).where(eq(people.id, personId)).catch(() => undefined);
    // Deleting the user removes its credential, sessions and roles (cascade).
    if (userId) await opts.db.delete(users).where(eq(users.id, userId)).catch(() => undefined);
    await opts.db
      .update(invites)
      .set({ acceptedAt: null, userId: null, personId: invited ? invited.id : null })
      .where(eq(invites.id, invite.id))
      .catch(() => undefined);
    throw err;
  }
}

/**
 * Offboarding: removes the team role and ends every session (the member is signed out
 * everywhere at once). The profile and all history stay.
 */
export async function revokeTeamAccess(db: Db, userId: string) {
  await db.delete(roles).where(and(eq(roles.userId, userId), eq(roles.role, "team")));
  const ended = await db.delete(sessions).where(eq(sessions.userId, userId)).returning({ id: sessions.id });
  return { sessionsEnded: ended.length };
}
