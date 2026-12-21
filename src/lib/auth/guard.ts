import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { env } from "@/env";
import { getDb } from "@/lib/db";
import { getAuth } from ".";
import { getUserRoles } from "./queries";
import { evaluateAccess, type Role } from "./roles";

export type SessionContext = NonNullable<Awaited<ReturnType<ReturnType<typeof getAuth>["api"]["getSession"]>>> & {
  roles: Role[];
  via: Role;
};

/** Current session or null. Server-only. */
export const getSession = cache(async () => {
  // Read headers first: it marks the route dynamic before any DB or auth setup runs.
  const h = await headers();
  return getAuth().api.getSession({ headers: h });
});

/**
 * Server-side gate for layouts, pages, actions and route handlers.
 * - No session: redirect to sign-in (with a safe `next`).
 * - Admin without TOTP: redirect to 2FA setup.
 * - Wrong role: 404, so protected areas don't reveal themselves.
 */
export async function requireRole(required: Role, returnTo = "/"): Promise<SessionContext> {
  const session = await getSession();
  const signIn = `/sign-in?next=${encodeURIComponent(returnTo)}`;
  if (!session) redirect(signIn);

  const roles = await getUserRoles(getDb(), session.user.id);
  const decision = evaluateAccess({
    required,
    user: session.user,
    session: session.session,
    roles,
    adminEmails: env().ADMIN_EMAILS,
  });

  if (decision.ok) return { ...session, roles, via: decision.via };
  if (decision.reason === "session-too-old") redirect(`${signIn}&reason=expired`);
  if (decision.reason === "two-factor-required") redirect(`/account/two-factor?next=${encodeURIComponent(returnTo)}`);
  notFound();
}
