import { and, asc, desc, eq, gt, inArray, isNull, ne } from "drizzle-orm";
import type { Auth } from "@/lib/auth/config";
import { normalizeEmail } from "@/lib/auth/roles";
import type { Db } from "@/lib/db/client";
import { clientInvites, clientProjects, clients, invoices, projects, roles, sessions, users } from "@/lib/db/schema";
import { audit } from "@/modules/audit";
import { hashInviteToken, INVITE_TTL_MS, inviteState, looksLikeToken, newInviteToken } from "@/modules/people/invite-token";

/**
 * Client portal (docs/QA-ADMIN.md): the owner invites a client from their record; the invite
 * makes or links a passwordless account with the `client` role, tied to that client. Clients
 * then sign in by magic link and see only their own invoices, pay links and projects.
 * Plain functions over a Db (and the Better Auth instance), so they run the same in actions and tests.
 */

export class PortalInviteError extends Error {
  constructor(
    message: string,
    readonly code: "invalid" | "archived",
  ) {
    super(message);
  }
}

/** Creates an invite for the client's billing email, revoking any open one. Returns the raw token once. */
export async function createClientInvite(db: Db, v: { clientId: string; invitedBy: string | null }, now = new Date()) {
  const [client] = await db.select().from(clients).where(eq(clients.id, v.clientId)).limit(1);
  if (!client) throw new PortalInviteError("This client no longer exists.", "invalid");
  if (client.archivedAt) throw new PortalInviteError("Restore the client before inviting them.", "archived");
  const { token, hash } = newInviteToken();
  const invite = await db.transaction(async (tx) => {
    await tx
      .update(clientInvites)
      .set({ revokedAt: now })
      .where(and(eq(clientInvites.clientId, client.id), isNull(clientInvites.acceptedAt), isNull(clientInvites.revokedAt)));
    const [row] = await tx
      .insert(clientInvites)
      .values({ clientId: client.id, email: normalizeEmail(client.email), tokenHash: hash, invitedBy: v.invitedBy, expiresAt: new Date(now.getTime() + INVITE_TTL_MS) })
      .returning();
    return row;
  });
  return { invite, token, client };
}

export async function revokeClientInvite(db: Db, inviteId: string, now = new Date()) {
  const [row] = await db
    .update(clientInvites)
    .set({ revokedAt: now })
    .where(and(eq(clientInvites.id, inviteId), isNull(clientInvites.acceptedAt), isNull(clientInvites.revokedAt)))
    .returning();
  return row ?? null;
}

/** The invite behind a token, its client's name and where it stands. Never claims it. */
export async function findClientInvite(db: Db, token: unknown, now = new Date()) {
  if (!looksLikeToken(token)) return null;
  const [row] = await db
    .select({ invite: clientInvites, clientName: clients.name, company: clients.company })
    .from(clientInvites)
    .innerJoin(clients, eq(clients.id, clientInvites.clientId))
    .where(eq(clientInvites.tokenHash, hashInviteToken(token)))
    .limit(1);
  return row ? { ...row, state: inviteState(row.invite, now) } : null;
}

/** Marks the invite used in one statement that also checks it is still open (no double accept). */
async function claim(db: Db, token: string, now: Date) {
  const [row] = await db
    .update(clientInvites)
    .set({ acceptedAt: now })
    .where(
      and(
        eq(clientInvites.tokenHash, hashInviteToken(token)),
        isNull(clientInvites.acceptedAt),
        isNull(clientInvites.revokedAt),
        gt(clientInvites.expiresAt, now),
      ),
    )
    .returning();
  return row ?? null;
}

/**
 * Accepts a portal invite: claims it, then makes a passwordless account for the invited email
 * (or links the existing one), grants the `client` role and ties the account to the client.
 * If a step fails, what was written is undone and the invite reopens.
 */
export async function acceptClientInvite(opts: { auth: Auth; db: Db; token: string; now?: Date }) {
  const now = opts.now ?? new Date();
  const found = await findClientInvite(opts.db, opts.token, now);
  if (!found || found.state !== "open") throw new PortalInviteError("This invite link is no longer valid.", "invalid");

  const ctx = await opts.auth.$context;
  const existing = (await ctx.internalAdapter.findUserByEmail(found.invite.email))?.user ?? null;
  const invite = await claim(opts.db, opts.token, now);
  if (!invite) throw new PortalInviteError("This invite link is no longer valid.", "invalid");

  const [before] = await opts.db.select({ userId: clients.userId }).from(clients).where(eq(clients.id, invite.clientId)).limit(1);
  let createdUserId: string | null = null;
  let grantedRole = false;
  let userId: string | null = existing?.id ?? null;
  try {
    if (!userId) {
      // No password: clients sign in with a magic link (legacy clients never get one either).
      const user = await ctx.internalAdapter.createUser({ email: invite.email, name: found.clientName, emailVerified: true }, { method: "invite" });
      createdUserId = user.id;
      userId = user.id;
    }
    const granted = await opts.db
      .insert(roles)
      .values({ userId, role: "client", grantedBy: invite.invitedBy })
      .onConflictDoNothing()
      .returning({ userId: roles.userId });
    grantedRole = granted.length > 0;
    await opts.db.update(clients).set({ userId }).where(eq(clients.id, invite.clientId));
    await opts.db.update(clientInvites).set({ userId }).where(eq(clientInvites.id, invite.id));
    await audit(opts.db, { actorId: userId, action: "portal.invite_accept", entity: "client", entityId: invite.clientId, diff: { inviteId: invite.id, newAccount: Boolean(createdUserId) } });
    return { userId, email: invite.email, clientId: invite.clientId, newAccount: Boolean(createdUserId) };
  } catch (err) {
    // Each undo step runs on its own, so one failing doesn't skip the rest.
    const undo = async (step: () => Promise<unknown>) => {
      try {
        await step();
      } catch {
        /* best effort */
      }
    };
    await undo(() => opts.db.update(clients).set({ userId: before?.userId ?? null }).where(eq(clients.id, invite.clientId)));
    // Deleting a new user also removes its role and sessions (cascade).
    if (createdUserId) await undo(() => opts.db.delete(users).where(eq(users.id, createdUserId!)));
    else if (grantedRole && userId) await undo(() => opts.db.delete(roles).where(and(eq(roles.userId, userId!), eq(roles.role, "client"))));
    await undo(() => opts.db.update(clientInvites).set({ acceptedAt: null, userId: null }).where(eq(clientInvites.id, invite.id)));
    throw err;
  }
}

/**
 * Ends a client's portal access: unlinks the account from this client. When it is linked to no
 * other client, the `client` role goes, and if that was its only role, every session ends.
 */
export async function removePortalAccess(db: Db, clientId: string) {
  const [c] = await db.select({ userId: clients.userId }).from(clients).where(eq(clients.id, clientId)).limit(1);
  if (!c?.userId) return null;
  const userId = c.userId;
  await db.update(clients).set({ userId: null }).where(eq(clients.id, clientId));
  const others = await db.select({ id: clients.id }).from(clients).where(and(eq(clients.userId, userId), ne(clients.id, clientId))).limit(1);
  let roleRemoved = false;
  let sessionsEnded = 0;
  if (!others.length) {
    roleRemoved = (await db.delete(roles).where(and(eq(roles.userId, userId), eq(roles.role, "client"))).returning({ u: roles.userId })).length > 0;
    const left = await db.select({ r: roles.role }).from(roles).where(eq(roles.userId, userId)).limit(1);
    if (!left.length) sessionsEnded = (await db.delete(sessions).where(eq(sessions.userId, userId)).returning({ id: sessions.id })).length;
  }
  return { userId, roleRemoved, sessionsEnded };
}

/** What the client record shows about portal access: the linked account and any open invite. */
export async function portalStatus(db: Db, clientId: string, now = new Date()) {
  const [c] = await db
    .select({ userId: clients.userId, email: users.email })
    .from(clients)
    .leftJoin(users, eq(users.id, clients.userId))
    .where(eq(clients.id, clientId))
    .limit(1);
  const [open] = await db
    .select()
    .from(clientInvites)
    .where(and(eq(clientInvites.clientId, clientId), isNull(clientInvites.acceptedAt), isNull(clientInvites.revokedAt), gt(clientInvites.expiresAt, now)))
    .orderBy(desc(clientInvites.createdAt))
    .limit(1);
  return { account: c?.userId ? { userId: c.userId, email: c.email ?? "" } : null, invite: open ?? null };
}

/** Projects linked to a client (for the admin picker and the portal). */
export async function linkedProjectIds(db: Db, clientId: string) {
  return (await db.select({ id: clientProjects.projectId }).from(clientProjects).where(eq(clientProjects.clientId, clientId))).map((r) => r.id);
}

/** Replaces the client's linked projects. */
export async function setClientProjects(db: Db, clientId: string, projectIds: string[]) {
  const ids = [...new Set(projectIds)];
  await db.transaction(async (tx) => {
    await tx.delete(clientProjects).where(eq(clientProjects.clientId, clientId));
    if (ids.length) {
      const real = await tx.select({ id: projects.id }).from(projects).where(inArray(projects.id, ids));
      if (real.length) await tx.insert(clientProjects).values(real.map((p) => ({ clientId, projectId: p.id })));
    }
  });
}

/**
 * Everything a signed-in client may see: only rows of clients linked to their own account.
 * Drafts are left out (an invoice is theirs once it is issued).
 */
export async function portalView(db: Db, userId: string) {
  const mine = await db
    .select({ id: clients.id, name: clients.name, company: clients.company })
    .from(clients)
    .where(eq(clients.userId, userId))
    .orderBy(asc(clients.name));
  const ids = mine.map((c) => c.id);
  if (!ids.length) return { clients: mine, invoices: [], projects: [] };
  const [invoiceRows, projectRows] = await Promise.all([
    db
      .select({
        id: invoices.id,
        number: invoices.number,
        title: invoices.title,
        ref: invoices.ref,
        status: invoices.status,
        currency: invoices.currency,
        totalMinor: invoices.totalMinor,
        paidMinor: invoices.paidMinor,
        issueDate: invoices.issueDate,
        dueDate: invoices.dueDate,
      })
      .from(invoices)
      .where(and(inArray(invoices.clientId, ids), ne(invoices.status, "draft")))
      .orderBy(desc(invoices.issueDate), desc(invoices.createdAt)),
    db
      .selectDistinct({ id: projects.id, title: projects.title, slug: projects.slug, summary: projects.summary, status: projects.status })
      .from(clientProjects)
      .innerJoin(projects, eq(projects.id, clientProjects.projectId))
      .where(inArray(clientProjects.clientId, ids))
      .orderBy(asc(projects.title)),
  ]);
  return { clients: mine, invoices: invoiceRows, projects: projectRows };
}
